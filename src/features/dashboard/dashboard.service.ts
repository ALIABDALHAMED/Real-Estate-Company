import { propertiesRepo } from "@/data/repositories/properties.repo";
import { customersRepo } from "@/data/repositories/customers.repo";
import { leadsRepo } from "@/data/repositories/leads.repo";
import { dealsRepo } from "@/data/repositories/deals.repo";
import { tasksRepo } from "@/data/repositories/tasks.repo";
import { transactionsRepo } from "@/data/repositories/transactions.repo";
import { appointmentsRepo } from "@/data/repositories/appointments.repo";
import { interactionsRepo } from "@/data/repositories/interactions.repo";
import { usersRepo } from "@/data/repositories/users.repo";
import { auditRepo } from "@/data/repositories/audit.repo";
import type { RealEstateCrmDB } from "@/data/db";
import {
  assertAuthenticated,
  canViewAppointment,
  canViewCustomer,
  canViewDeal,
  canViewLead,
  canViewTask,
} from "@/domain/permissions";
import {
  calculateLeadConversionRate,
  isTaskOverdue,
  UNFINISHED_DEAL_STATUSES,
} from "@/domain/rules";
import type { AuditLog, PublicUser } from "@/domain/types";

export interface MonthlyRevenuePoint {
  month: string;
  salesCommission: number;
  rentalCommission: number;
  totalCommission: number;
}

export interface LeadsOverTimePoint {
  month: string;
  leads: number;
}

export interface NamedCountPoint {
  name: string;
  value: number;
}

export interface AgentPerformanceChartPoint {
  name: string;
  commission: number;
  deals: number;
}

export interface UpcomingFollowUpItem {
  id: string;
  kind: "lead" | "appointment" | "interaction";
  title: string;
  date: string;
  href: string;
}

export interface DashboardData {
  kpis: {
    totalProperties: number;
    availableProperties: number;
    soldProperties: number;
    rentedProperties: number;
    customersCount: number;
    newLeadsCount: number;
    activeDealsCount: number;
    commissionRevenue: number; // Net of reversals
    overdueTasksCount: number;
    conversionRate: number;
  };
  monthlyRevenue: MonthlyRevenuePoint[];
  leadsOverTime: LeadsOverTimePoint[];
  wonVsLost: NamedCountPoint[];
  propertyTypes: NamedCountPoint[];
  agentPerformance: AgentPerformanceChartPoint[];
  upcomingFollowUps: UpcomingFollowUpItem[];
  recentActivity: AuditLog[];
}

function monthKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Unknown";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export const dashboardService = {
  async getDashboardData(
    currentUser: PublicUser | null,
    db?: RealEstateCrmDB
  ): Promise<DashboardData> {
    assertAuthenticated(currentUser);

    const [
      properties,
      customers,
      leads,
      deals,
      tasks,
      transactions,
      appointments,
      interactions,
      users,
      recentActivity,
    ] = await Promise.all([
      propertiesRepo.listAll(db),
      customersRepo.listAll(db),
      leadsRepo.listAll(db),
      dealsRepo.listAll(db),
      tasksRepo.listAll(db),
      transactionsRepo.listAll(db),
      appointmentsRepo.listAll(db),
      interactionsRepo.listAll(db),
      usersRepo.listAll(db),
      auditRepo.listRecent(8, db),
    ]);

    const activeProps = properties.filter((p) => p.status !== "inactive");
    const visibleCustomers = customers.filter(
      (c) => c.active && canViewCustomer(currentUser, c)
    );
    const visibleLeads = leads.filter(
      (l) => l.active && canViewLead(currentUser, l)
    );
    const visibleDeals =
      currentUser.role === "support"
        ? []
        : deals.filter((d) => canViewDeal(currentUser, d));
    const visibleDealMap = new Map(visibleDeals.map((d) => [d.id, d]));
    const visibleTransactions =
      currentUser.role === "support"
        ? []
        : transactions.filter((tx) => visibleDealMap.has(tx.dealId));

    const visibleTasks = tasks.filter((t) => canViewTask(currentUser, t));

    // Revenue = commission, net of reversals
    const commissionRevenue = visibleTransactions.reduce(
      (sum, tx) => sum + tx.commission,
      0
    );

    // Monthly Sales vs Rental Commission Revenue (net of reversals)
    const monthlyRevMap = new Map<string, MonthlyRevenuePoint>();
    for (const tx of visibleTransactions) {
      const deal = visibleDealMap.get(tx.dealId);
      if (!deal) continue;
      const key = monthKey(tx.date);
      const entry = monthlyRevMap.get(key) ?? {
        month: key,
        salesCommission: 0,
        rentalCommission: 0,
        totalCommission: 0,
      };
      if (deal.type === "sale") {
        entry.salesCommission += tx.commission;
      } else {
        entry.rentalCommission += tx.commission;
      }
      entry.totalCommission += tx.commission;
      monthlyRevMap.set(key, entry);
    }
    const monthlyRevenue = Array.from(monthlyRevMap.values()).sort((a, b) =>
      a.month.localeCompare(b.month)
    );

    // Leads over time
    const leadsMonthMap = new Map<string, number>();
    for (const l of visibleLeads) {
      const key = monthKey(l.createdAt);
      leadsMonthMap.set(key, (leadsMonthMap.get(key) ?? 0) + 1);
    }
    const leadsOverTime = Array.from(leadsMonthMap.entries())
      .map(([month, count]) => ({ month, leads: count }))
      .sort((a, b) => a.month.localeCompare(b.month));

    // Won vs Lost
    const wonCount = visibleLeads.filter((l) => l.status === "won").length;
    const lostCount = visibleLeads.filter((l) => l.status === "lost").length;
    const openCount = visibleLeads.length - wonCount - lostCount;
    const wonVsLost: NamedCountPoint[] = [
      { name: "Won", value: wonCount },
      { name: "Lost", value: lostCount },
      { name: "Active", value: openCount },
    ];

    // Property Types
    const propTypeMap = new Map<string, number>();
    for (const p of activeProps) {
      const label = p.type.charAt(0).toUpperCase() + p.type.slice(1);
      propTypeMap.set(label, (propTypeMap.get(label) ?? 0) + 1);
    }
    const propertyTypes = Array.from(propTypeMap.entries()).map(
      ([name, value]) => ({ name, value })
    );

    // Agent Performance (commission net of reversals)
    const userMap = new Map(users.map((u) => [u.id, u]));
    const agentPerfMap = new Map<string, AgentPerformanceChartPoint>();
    for (const tx of visibleTransactions) {
      const deal = visibleDealMap.get(tx.dealId);
      if (!deal) continue;
      const agentName = userMap.get(deal.agentId)?.name ?? "Agent";
      const current = agentPerfMap.get(deal.agentId) ?? {
        name: agentName,
        commission: 0,
        deals: 0,
      };
      current.commission += tx.commission;
      current.deals += tx.isReversal ? -1 : 1;
      agentPerfMap.set(deal.agentId, current);
    }
    const agentPerformance = Array.from(agentPerfMap.values());

    // Upcoming follow-ups (next 14 days, or upcoming)
    const nowMs = Date.now() - 24 * 60 * 60 * 1000;
    const upcomingFollowUps: UpcomingFollowUpItem[] = [];

    for (const l of visibleLeads) {
      if (
        l.nextFollowUp &&
        l.status !== "won" &&
        l.status !== "lost" &&
        new Date(l.nextFollowUp).getTime() >= nowMs
      ) {
        upcomingFollowUps.push({
          id: `lead-${l.id}`,
          kind: "lead",
          title: `Lead: ${l.title}`,
          date: l.nextFollowUp,
          href: `/leads/view?id=${l.id}`,
        });
      }
    }

    for (const a of appointments) {
      if (
        (a.status === "scheduled" || a.status === "confirmed") &&
        canViewAppointment(currentUser, a) &&
        new Date(a.start).getTime() >= nowMs
      ) {
        upcomingFollowUps.push({
          id: `appt-${a.id}`,
          kind: "appointment",
          title: `${a.type.toUpperCase()}: ${a.location}`,
          date: a.start,
          href: "/appointments",
        });
      }
    }

    const visibleCustIds = new Set(visibleCustomers.map((c) => c.id));
    for (const i of interactions) {
      if (
        i.nextFollowUp &&
        visibleCustIds.has(i.customerId) &&
        new Date(i.nextFollowUp).getTime() >= nowMs
      ) {
        upcomingFollowUps.push({
          id: `int-${i.id}`,
          kind: "interaction",
          title: `Follow-up: ${i.outcome}`,
          date: i.nextFollowUp,
          href: `/customers/view?id=${i.customerId}`,
        });
      }
    }

    upcomingFollowUps.sort((a, b) => a.date.localeCompare(b.date));

    return {
      kpis: {
        totalProperties: activeProps.length,
        availableProperties: activeProps.filter((p) => p.status === "available")
          .length,
        soldProperties: activeProps.filter((p) => p.status === "sold").length,
        rentedProperties: activeProps.filter((p) => p.status === "rented")
          .length,
        customersCount: visibleCustomers.length,
        newLeadsCount: visibleLeads.filter((l) => l.status === "new").length,
        activeDealsCount: visibleDeals.filter((d) =>
          UNFINISHED_DEAL_STATUSES.has(d.status)
        ).length,
        commissionRevenue,
        overdueTasksCount: visibleTasks.filter((t) => isTaskOverdue(t)).length,
        conversionRate: calculateLeadConversionRate(visibleLeads),
      },
      monthlyRevenue,
      leadsOverTime,
      wonVsLost,
      propertyTypes,
      agentPerformance,
      upcomingFollowUps: upcomingFollowUps.slice(0, 6),
      recentActivity,
    };
  },
};
