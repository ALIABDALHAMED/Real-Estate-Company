import { dealsRepo } from "@/data/repositories/deals.repo";
import { leadsRepo } from "@/data/repositories/leads.repo";
import { transactionsRepo } from "@/data/repositories/transactions.repo";
import { usersRepo } from "@/data/repositories/users.repo";
import type { RealEstateCrmDB } from "@/data/db";
import {
  AuthorizationError,
  assertAuthenticated,
  getReportScope,
} from "@/domain/permissions";
import { calculateLeadConversionRate } from "@/domain/rules";
import type { PublicUser } from "@/domain/types";

export interface LocalDateRange {
  startMs: number | null;
  endMs: number | null;
}

export function parseLocalDateRange(
  fromDate?: string,
  toDate?: string
): LocalDateRange {
  let startMs: number | null = null;
  let endMs: number | null = null;

  if (fromDate && /^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
    const [y, m, d] = fromDate.split("-").map(Number);
    startMs = new Date(y!, m! - 1, d!, 0, 0, 0, 0).getTime();
  }

  if (toDate && /^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
    const [y, m, d] = toDate.split("-").map(Number);
    endMs = new Date(y!, m! - 1, d!, 23, 59, 59, 999).getTime();
  }

  return { startMs, endMs };
}

export function isIsoInLocalRange(
  iso: string,
  range: LocalDateRange
): boolean {
  if (range.startMs === null && range.endMs === null) return true;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return false;
  if (range.startMs !== null && t < range.startMs) return false;
  if (range.endMs !== null && t > range.endMs) return false;
  return true;
}

export interface ReportSummary {
  scope: "all" | "sales_and_performance" | "own_performance";
  totals: {
    transactionValue: number;
    commissionRevenue: number; // Net of reversals
    avgTimeToCloseDays: number;
    conversionRate: number;
    totalLeads: number;
  };
  sales: {
    dealsCount: number;
    transactionValue: number;
    commissionRevenue: number;
  };
  rentals: {
    dealsCount: number;
    contractValue: number;
    commissionRevenue: number;
  };
  leadsBySource: Array<{
    source: string;
    total: number;
    won: number;
    lost: number;
  }>;
  lostLeads: Array<{
    reason: string;
    count: number;
  }>;
  commissionByAgent: Array<{
    agentId: string;
    agentName: string;
    netDeals: number;
    transactionValue: number;
    commissionRevenue: number;
  }>;
  commissionByMonth: Array<{
    month: string;
    salesCommission: number;
    rentalCommission: number;
    totalCommission: number;
    transactionValue: number;
  }>;
}

function localMonthKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Unknown";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export const reportsService = {
  async generate(
    currentUser: PublicUser | null,
    filters?: { fromDate?: string; toDate?: string },
    db?: RealEstateCrmDB
  ): Promise<ReportSummary> {
    assertAuthenticated(currentUser);
    const scope = getReportScope(currentUser);
    if (scope === "none") {
      throw new AuthorizationError(
        "Support accounts do not have access to reports."
      );
    }

    const range = parseLocalDateRange(filters?.fromDate, filters?.toDate);

    const [allDeals, allTxs, allLeads, allUsers] = await Promise.all([
      dealsRepo.listAll(db),
      transactionsRepo.listAll(db),
      leadsRepo.listAll(db),
      usersRepo.listAll(db),
    ]);

    // Scope enforcement
    const scopedDeals =
      scope === "own_performance"
        ? allDeals.filter((d) => d.agentId === currentUser.id)
        : allDeals;
    const scopedDealMap = new Map(scopedDeals.map((d) => [d.id, d]));

    const scopedTxs = allTxs.filter(
      (tx) => scopedDealMap.has(tx.dealId) && isIsoInLocalRange(tx.date, range)
    );

    const scopedLeads = allLeads.filter((l) => {
      if (!l.active) return false;
      if (scope === "own_performance" && l.assignedAgentId !== currentUser.id) {
        return false;
      }
      return isIsoInLocalRange(l.createdAt, range);
    });

    // Sales vs Rentals totals (net of reversals)
    let salesDealsCount = 0;
    let salesValue = 0;
    let salesCommission = 0;
    let rentalDealsCount = 0;
    let rentalValue = 0;
    let rentalCommission = 0;

    for (const tx of scopedTxs) {
      const deal = scopedDealMap.get(tx.dealId);
      if (!deal) continue;
      const delta = tx.isReversal ? -1 : 1;
      if (deal.type === "sale") {
        salesDealsCount += delta;
        salesValue += tx.value;
        salesCommission += tx.commission;
      } else {
        rentalDealsCount += delta;
        rentalValue += tx.value;
        rentalCommission += tx.commission;
      }
    }

    // Average time to close (days) for completed deals in range
    const completedDeals = scopedDeals.filter(
      (d) =>
        d.status === "completed" &&
        d.actualClose &&
        isIsoInLocalRange(d.actualClose, range)
    );
    const totalCloseDays = completedDeals.reduce((sum, d) => {
      const diffMs =
        new Date(d.actualClose!).getTime() - new Date(d.createdAt).getTime();
      return sum + Math.max(0, diffMs / (1000 * 60 * 60 * 24));
    }, 0);
    const avgTimeToCloseDays =
      completedDeals.length > 0 ? totalCloseDays / completedDeals.length : 0;

    // Leads by source
    const sourceMap = new Map<
      string,
      { source: string; total: number; won: number; lost: number }
    >();
    for (const l of scopedLeads) {
      const entry = sourceMap.get(l.source) ?? {
        source: l.source,
        total: 0,
        won: 0,
        lost: 0,
      };
      entry.total += 1;
      if (l.status === "won") entry.won += 1;
      else if (l.status === "lost") entry.lost += 1;
      sourceMap.set(l.source, entry);
    }

    // Lost leads analysis
    const lostMap = new Map<string, number>();
    for (const l of scopedLeads) {
      if (l.status !== "lost") continue;
      const reason = l.lostReason?.trim() || "Unspecified";
      lostMap.set(reason, (lostMap.get(reason) ?? 0) + 1);
    }
    const lostLeads = Array.from(lostMap.entries())
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count);

    // Commission by agent (net of reversals)
    const userMap = new Map(allUsers.map((u) => [u.id, u.name]));
    const agentMap = new Map<
      string,
      {
        agentId: string;
        agentName: string;
        netDeals: number;
        transactionValue: number;
        commissionRevenue: number;
      }
    >();
    for (const tx of scopedTxs) {
      const deal = scopedDealMap.get(tx.dealId);
      if (!deal) continue;
      const entry = agentMap.get(deal.agentId) ?? {
        agentId: deal.agentId,
        agentName: userMap.get(deal.agentId) ?? "Agent",
        netDeals: 0,
        transactionValue: 0,
        commissionRevenue: 0,
      };
      entry.netDeals += tx.isReversal ? -1 : 1;
      entry.transactionValue += tx.value;
      entry.commissionRevenue += tx.commission;
      agentMap.set(deal.agentId, entry);
    }

    // Commission by month (net of reversals)
    const monthMap = new Map<
      string,
      {
        month: string;
        salesCommission: number;
        rentalCommission: number;
        totalCommission: number;
        transactionValue: number;
      }
    >();
    for (const tx of scopedTxs) {
      const deal = scopedDealMap.get(tx.dealId);
      if (!deal) continue;
      const month = localMonthKey(tx.date);
      const entry = monthMap.get(month) ?? {
        month,
        salesCommission: 0,
        rentalCommission: 0,
        totalCommission: 0,
        transactionValue: 0,
      };
      if (deal.type === "sale") entry.salesCommission += tx.commission;
      else entry.rentalCommission += tx.commission;
      entry.totalCommission += tx.commission;
      entry.transactionValue += tx.value;
      monthMap.set(month, entry);
    }

    return {
      scope,
      totals: {
        transactionValue: salesValue + rentalValue,
        commissionRevenue: salesCommission + rentalCommission,
        avgTimeToCloseDays,
        conversionRate: calculateLeadConversionRate(scopedLeads),
        totalLeads: scopedLeads.length,
      },
      sales: {
        dealsCount: salesDealsCount,
        transactionValue: salesValue,
        commissionRevenue: salesCommission,
      },
      rentals: {
        dealsCount: rentalDealsCount,
        contractValue: rentalValue,
        commissionRevenue: rentalCommission,
      },
      leadsBySource: Array.from(sourceMap.values()).sort(
        (a, b) => b.total - a.total
      ),
      lostLeads,
      commissionByAgent: Array.from(agentMap.values()).sort(
        (a, b) => b.commissionRevenue - a.commissionRevenue
      ),
      commissionByMonth: Array.from(monthMap.values()).sort((a, b) =>
        a.month.localeCompare(b.month)
      ),
    };
  },
};
