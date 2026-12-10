import { afterEach, describe, expect, it } from "vitest";
import { createTestDb, type RealEstateCrmDB } from "@/data/db";
import { seedDatabaseIfEmpty } from "@/data/seed";
import { dashboardService } from "@/features/dashboard/dashboard.service";
import {
  isIsoInLocalRange,
  parseLocalDateRange,
  reportsService,
} from "@/features/reports/reports.service";
import { buildCsvWithBom, formatCsvCell } from "@/features/reports/csv";
import { dealsService } from "@/features/deals/deals.service";
import { transactionsService } from "@/features/transactions/transactions.service";
import type { PublicUser } from "@/domain/types";

const dbs: RealEstateCrmDB[] = [];

function makeDb(suffix: string): RealEstateCrmDB {
  const db = createTestDb(`test_p5_${suffix}_${Date.now()}_${Math.random()}`);
  dbs.push(db);
  return db;
}

afterEach(async () => {
  while (dbs.length > 0) {
    const db = dbs.pop();
    if (db) await db.delete();
  }
});

async function getRoleUser(
  db: RealEstateCrmDB,
  role: PublicUser["role"]
): Promise<PublicUser> {
  const u = (await db.users.toArray()).find((item) => item.role === role);
  if (!u) throw new Error(`Missing seeded ${role}`);
  const { passwordHash: _p, ...pub } = u;
  void _p;
  return pub;
}

describe("Phase 5: Dashboard & Reports Revenue, Scope & Local Date Ranges", () => {
  it("computes revenue as commission net of reversals with matching dashboard and report totals", async () => {
    const db = makeDb("rev_match");
    await seedDatabaseIfEmpty(db);
    const admin = await getRoleUser(db, "admin");
    const manager = await getRoleUser(db, "sales_manager");

    // Seed has completed deal d1 (commission 355,000 EGP). Complete d2 (commission 700,000 EGP).
    const d2Id = "50000000-0000-4000-8000-000000000002";
    await dealsService.transitionStatus(
      manager,
      d2Id,
      "contract_signed",
      undefined,
      db
    );
    const tx2 = await dealsService.transitionStatus(
      manager,
      d2Id,
      "completed",
      undefined,
      db
    );
    expect(tx2).not.toBeNull();

    const dashBeforeRev = await dashboardService.getDashboardData(admin, db);
    const repBeforeRev = await reportsService.generate(admin, undefined, db);

    expect(dashBeforeRev.kpis.commissionRevenue).toBe(1_055_000);
    expect(repBeforeRev.totals.commissionRevenue).toBe(1_055_000);
    expect(dashBeforeRev.kpis.commissionRevenue).toBe(
      repBeforeRev.totals.commissionRevenue
    );

    // Reverse tx2 -> net commission revenue must return to 355,000 EGP in both Dashboard & Reports
    await transactionsService.reverse(
      manager,
      tx2!.id,
      "Buyer cancelled prior to deed",
      db
    );

    const dashAfterRev = await dashboardService.getDashboardData(admin, db);
    const repAfterRev = await reportsService.generate(admin, undefined, db);

    expect(dashAfterRev.kpis.commissionRevenue).toBe(355_000);
    expect(repAfterRev.totals.commissionRevenue).toBe(355_000);
    expect(dashAfterRev.kpis.commissionRevenue).toBe(
      repAfterRev.totals.commissionRevenue
    );
  });

  it("enforces report scope in services (Agent: own, Support: none)", async () => {
    const db = makeDb("rep_scope");
    await seedDatabaseIfEmpty(db);
    const manager = await getRoleUser(db, "sales_manager");
    const agent = await getRoleUser(db, "agent");
    const support = await getRoleUser(db, "support");

    // Support has no report access
    await expect(
      reportsService.generate(support, undefined, db)
    ).rejects.toThrow(/do not have access to reports/i);

    // Create and complete a deal owned by Sales Manager (not Agent)
    const prop = (await db.properties.toArray()).find(
      (p) => p.status === "available"
    )!;
    const cust = (await db.customers.toArray())[0]!;
    const mgrDeal = await dealsService.create(
      manager,
      {
        customerId: cust.id,
        propertyId: prop.id,
        agentId: manager.id,
        type: "sale",
        value: 8_000_000,
        commissionRate: 2.5, // 200,000 EGP
        expectedClose: "2026-12-20",
        notes: "Manager direct deal",
      },
      db
    );
    await dealsService.transitionStatus(
      manager,
      mgrDeal.id,
      "pending_approval",
      undefined,
      db
    );
    await dealsService.transitionStatus(
      manager,
      mgrDeal.id,
      "contract_signed",
      undefined,
      db
    );
    await dealsService.transitionStatus(
      manager,
      mgrDeal.id,
      "completed",
      undefined,
      db
    );

    const agentReport = await reportsService.generate(agent, undefined, db);
    const managerReport = await reportsService.generate(manager, undefined, db);

    expect(agentReport.scope).toBe("own_performance");
    expect(agentReport.totals.commissionRevenue).toBe(355_000); // Only agent's own d1
    expect(managerReport.scope).toBe("sales_and_performance");
    expect(managerReport.totals.commissionRevenue).toBe(555_000); // Agent d1 + Manager deal
  });

  it("parses date ranges in local time and includes the end day", () => {
    const range = parseLocalDateRange("2026-12-10", "2026-12-10");
    const startOfLocalDay = new Date(2026, 11, 10, 0, 0, 0, 0).toISOString();
    const endOfLocalDay = new Date(2026, 11, 10, 23, 59, 59, 999).toISOString();
    const nextLocalDay = new Date(2026, 11, 11, 0, 0, 0, 0).toISOString();

    expect(isIsoInLocalRange(startOfLocalDay, range)).toBe(true);
    expect(isIsoInLocalRange(endOfLocalDay, range)).toBe(true);
    expect(isIsoInLocalRange(nextLocalDay, range)).toBe(false);
  });
});

describe("Phase 5: CSV UTF-8 BOM & Formula Injection Neutralization", () => {
  it("prepends UTF-8 BOM for Arabic text and neutralizes = + - @ text cells", () => {
    expect(formatCsvCell("=SUM(A1:A2)")).toBe(`"'=SUM(A1:A2)"`);
    expect(formatCsvCell("+cmd|' /C calc'!A0")).toBe(`"'+cmd|' /C calc'!A0"`);
    expect(formatCsvCell("-10+20")).toBe(`"'-10+20"`);
    expect(formatCsvCell("@evil")).toBe(`"'@evil"`);
    expect(formatCsvCell(-125000)).toBe("-125000");

    const csv = buildCsvWithBom(
      ["Customer", "Notes", "Commission"],
      [["فيلا القاهرة الجديدة", "=HYPERLINK(\"http://x\")", 355000]]
    );

    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("فيلا القاهرة الجديدة");
    expect(csv).toContain(`"'=HYPERLINK(""http://x"")"`);
  });
});
