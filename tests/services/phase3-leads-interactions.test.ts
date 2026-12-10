import { afterEach, describe, expect, it } from "vitest";
import { createTestDb, type RealEstateCrmDB } from "@/data/db";
import { seedDatabaseIfEmpty } from "@/data/seed";
import { leadsService } from "@/features/leads/leads.service";
import { interactionsService } from "@/features/interactions/interactions.service";
import { leadsRepo } from "@/data/repositories/leads.repo";
import type { PublicUser } from "@/domain/types";

const dbs: RealEstateCrmDB[] = [];

function makeDb(suffix: string): RealEstateCrmDB {
  const db = createTestDb(`test_p3_${suffix}_${Date.now()}_${Math.random()}`);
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

describe("Phase 3: Leads pipeline, Won rule & Assignment", () => {
  it("prevents setting a lead to Won manually or by dragging", async () => {
    const db = makeDb("won_guard");
    await seedDatabaseIfEmpty(db);
    const admin = await getRoleUser(db, "admin");
    const agent = await getRoleUser(db, "agent");
    const cust = (await db.customers.toArray())[0]!;

    // Cannot create directly as Won
    await expect(
      leadsService.create(
        admin,
        {
          customerId: cust.id,
          title: "Direct Won Attempt",
          source: "website",
          listingType: "sale",
          priority: "medium",
          status: "won",
          active: true,
        },
        db
      )
    ).rejects.toThrow(/deal completion/i);

    // Create normally then attempt manual changeStage / update to Won
    const lead = await leadsService.create(
      agent,
      {
        customerId: cust.id,
        title: "New Cairo Penthouse",
        source: "referral",
        listingType: "sale",
        priority: "high",
        status: "new",
        active: true,
      },
      db
    );

    await expect(
      leadsService.changeStage(agent, lead.id, "won", undefined, db)
    ).rejects.toThrow(/deal completion/i);

    await expect(
      leadsService.update(
        admin,
        lead.id,
        {
          customerId: cust.id,
          title: lead.title,
          source: lead.source,
          listingType: lead.listingType,
          priority: lead.priority,
          status: "won",
          active: true,
        },
        db
      )
    ).rejects.toThrow(/deal completion/i);

    const stored = await db.leads.get(lead.id);
    expect(stored?.status).toBe("new");
  });

  it("logs LeadHistory on every stage transition and enforces lostReason on Lost", async () => {
    const db = makeDb("history");
    await seedDatabaseIfEmpty(db);
    const agent = await getRoleUser(db, "agent");
    const cust = (await db.customers.toArray())[0]!;

    const lead = await leadsService.create(
      agent,
      {
        customerId: cust.id,
        title: "Maadi Garden Apartment",
        source: "whatsapp",
        listingType: "rent",
        priority: "medium",
        status: "new",
        active: true,
      },
      db
    );

    await leadsService.changeStage(agent, lead.id, "contacted", undefined, db);
    await leadsService.changeStage(agent, lead.id, "qualified", undefined, db);

    // Missing lostReason fails
    await expect(
      leadsService.changeStage(agent, lead.id, "lost", { lostReason: "" }, db)
    ).rejects.toThrow(/lost reason/i);

    await leadsService.changeStage(
      agent,
      lead.id,
      "lost",
      { lostReason: "Client relocated abroad" },
      db
    );

    const history = await leadsRepo.listHistory(lead.id, db);
    expect(history.map((h) => [h.fromStatus, h.toStatus])).toEqual([
      [null, "new"],
      ["new", "contacted"],
      ["contacted", "qualified"],
      ["qualified", "lost"],
    ]);
    expect(history.at(-1)?.note).toBe("Client relocated abroad");
  });

  it("enforces lead assignment and role permissions", async () => {
    const db = makeDb("lead_perms");
    await seedDatabaseIfEmpty(db);
    const manager = await getRoleUser(db, "sales_manager");
    const agent = await getRoleUser(db, "agent");
    const support = await getRoleUser(db, "support");
    const cust = (await db.customers.toArray())[0]!;

    const createdByManager = await leadsService.create(
      manager,
      {
        customerId: cust.id,
        title: "Zayed Villa Inquiry",
        source: "website",
        listingType: "sale",
        priority: "urgent",
        status: "new",
        active: true,
      },
      db
    );

    // Agent cannot see unassigned lead, and cannot assign leads
    expect(
      (await leadsService.list(agent, db)).some(
        (l) => l.id === createdByManager.id
      )
    ).toBe(false);
    await expect(
      leadsService.assign(agent, createdByManager.id, agent.id, db)
    ).rejects.toThrow(/admins and sales managers/i);

    // Support can view all leads, cannot create or edit
    expect(
      (await leadsService.list(support, db)).some(
        (l) => l.id === createdByManager.id
      )
    ).toBe(true);
    await expect(
      leadsService.changeStage(
        support,
        createdByManager.id,
        "contacted",
        undefined,
        db
      )
    ).rejects.toThrow(/permission/i);

    // Sales Manager assigns lead to Agent -> Agent can now see and move it
    await leadsService.assign(manager, createdByManager.id, agent.id, db);
    expect(
      (await leadsService.list(agent, db)).some(
        (l) => l.id === createdByManager.id
      )
    ).toBe(true);
    await leadsService.changeStage(
      agent,
      createdByManager.id,
      "contacted",
      undefined,
      db
    );
    const updated = await db.leads.get(createdByManager.id);
    expect(updated?.status).toBe("contacted");
  });
});

describe("Phase 3: Interactions & Complaints permissions", () => {
  it("allows Support & owning Agent to create interactions, while Sales Manager is view-only", async () => {
    const db = makeDb("interactions");
    await seedDatabaseIfEmpty(db);
    const manager = await getRoleUser(db, "sales_manager");
    const agent = await getRoleUser(db, "agent");
    const support = await getRoleUser(db, "support");

    const allCustomers = await db.customers.toArray();
    const managersCustomer = allCustomers.find(
      (c) => c.assignedAgentId === manager.id
    )!;
    const agentsCustomer = allCustomers.find(
      (c) => c.assignedAgentId === agent.id
    )!;

    // Support logs complaint on any customer
    const complaint = await interactionsService.create(
      support,
      {
        customerId: managersCustomer.id,
        type: "complaint",
        date: "2026-12-10T10:00:00Z",
        description: "Delayed callback regarding villa brochure",
        outcome: "Escalated to listing manager",
      },
      db
    );
    expect(complaint.type).toBe("complaint");

    // Sales Manager can view all interactions, cannot create
    const mgrView = await interactionsService.listByCustomer(
      manager,
      managersCustomer.id,
      db
    );
    expect(mgrView.some((i) => i.id === complaint.id)).toBe(true);
    await expect(
      interactionsService.create(
        manager,
        {
          customerId: managersCustomer.id,
          type: "call",
          date: "2026-12-10T11:00:00Z",
          description: "Manager call",
          outcome: "Spoke",
        },
        db
      )
    ).rejects.toThrow(/permission/i);

    // Agent can log interaction on own customer, blocked on another agent's customer
    await expect(
      interactionsService.create(
        agent,
        {
          customerId: managersCustomer.id,
          type: "call",
          date: "2026-12-10T11:00:00Z",
          description: "Unauthorized call log",
          outcome: "N/A",
        },
        db
      )
    ).rejects.toThrow(/permission/i);

    const ownLog = await interactionsService.create(
      agent,
      {
        customerId: agentsCustomer.id,
        type: "viewing",
        date: "2026-12-10T12:00:00Z",
        description: "Completed apartment walkthrough",
        outcome: "Client interested",
      },
      db
    );
    expect(ownLog.customerId).toBe(agentsCustomer.id);
  });
});
