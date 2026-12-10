import { afterEach, describe, expect, it } from "vitest";
import { createTestDb, type RealEstateCrmDB } from "@/data/db";
import { seedDatabaseIfEmpty } from "@/data/seed";
import { dealsService } from "@/features/deals/deals.service";
import { transactionsService } from "@/features/transactions/transactions.service";
import { leadsService } from "@/features/leads/leads.service";
import { appointmentsService } from "@/features/appointments/appointments.service";
import { tasksService } from "@/features/tasks/tasks.service";
import { isTaskOverdue } from "@/domain/rules";
import type { PublicUser } from "@/domain/types";

const dbs: RealEstateCrmDB[] = [];

function makeDb(suffix: string): RealEstateCrmDB {
  const db = createTestDb(`test_p4_${suffix}_${Date.now()}_${Math.random()}`);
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

describe("Phase 4: Deals & Transactions business rules", () => {
  it("allows only Manager/Admin to approve deals and marks linked lead Won on completion despite Won lock", async () => {
    const db = makeDb("deal_approve_won");
    await seedDatabaseIfEmpty(db);
    const manager = await getRoleUser(db, "sales_manager");
    const agent = await getRoleUser(db, "agent");
    const support = await getRoleUser(db, "support");

    // Pick available property p1 and customer c1
    const prop = (await db.properties.toArray()).find(
      (p) => p.status === "available"
    )!;
    const cust = (await db.customers.toArray()).find(
      (c) => c.assignedAgentId === agent.id
    )!;

    const lead = await leadsService.create(
      agent,
      {
        customerId: cust.id,
        title: "Maadi 3BR Deal Lead",
        source: "website",
        listingType: "sale",
        priority: "high",
        status: "negotiation",
        active: true,
      },
      db
    );

    // Lead cannot be moved to Won manually
    await expect(
      leadsService.changeStage(agent, lead.id, "won", undefined, db)
    ).rejects.toThrow(/deal completion/i);

    // Support cannot list or create deals
    await expect(dealsService.list(support, db)).rejects.toThrow(
      /cannot access deals/i
    );

    const deal = await dealsService.create(
      agent,
      {
        customerId: cust.id,
        leadId: lead.id,
        propertyId: prop.id,
        agentId: agent.id,
        type: "sale",
        value: 7_500_000,
        commissionRate: 2.5,
        expectedClose: "2026-12-28",
        notes: "Offer accepted",
      },
      db
    );

    await dealsService.transitionStatus(
      agent,
      deal.id,
      "pending_approval",
      undefined,
      db
    );

    const reservedProp = await db.properties.get(prop.id);
    expect(reservedProp?.status).toBe("reserved");

    // Agent CANNOT approve
    await expect(
      dealsService.transitionStatus(
        agent,
        deal.id,
        "contract_signed",
        undefined,
        db
      )
    ).rejects.toThrow(/sales manager or admin/i);

    // Manager approves and completes
    await dealsService.transitionStatus(
      manager,
      deal.id,
      "contract_signed",
      undefined,
      db
    );
    const tx = await dealsService.transitionStatus(
      manager,
      deal.id,
      "completed",
      undefined,
      db
    );

    expect(tx).not.toBeNull();
    expect(tx?.commission).toBe(187_500);
    expect((await db.properties.get(prop.id))?.status).toBe("sold");
    expect((await db.leads.get(lead.id))?.status).toBe("won");
  });

  it("enforces that a deal's lead belongs to its customer", async () => {
    const db = makeDb("deal_lead_cust");
    await seedDatabaseIfEmpty(db);
    const admin = await getRoleUser(db, "admin");
    const agent = await getRoleUser(db, "agent");

    const customers = await db.customers.toArray();
    const custA = customers[0]!;
    const custB = customers[1]!;
    const prop = (await db.properties.toArray()).find(
      (p) => p.status === "available"
    )!;

    const leadOfB = await leadsService.create(
      admin,
      {
        customerId: custB.id,
        title: "Customer B Lead",
        source: "phone",
        listingType: "sale",
        priority: "medium",
        status: "new",
        active: true,
      },
      db
    );

    await expect(
      dealsService.create(
        admin,
        {
          customerId: custA.id,
          leadId: leadOfB.id,
          propertyId: prop.id,
          agentId: agent.id,
          type: "sale",
          value: 5_000_000,
          commissionRate: 2.5,
          expectedClose: "2026-12-25",
          notes: "",
        },
        db
      )
    ).rejects.toThrow(/belong to the deal's customer/i);
  });

  it("blocks creating new deals on Sold or Rented properties", async () => {
    const db = makeDb("sold_rented_block");
    await seedDatabaseIfEmpty(db);
    const manager = await getRoleUser(db, "sales_manager");
    const agent = await getRoleUser(db, "agent");
    const cust = (await db.customers.toArray())[0]!;

    const soldProp = (await db.properties.toArray()).find(
      (p) => p.status === "sold"
    )!;
    await expect(
      dealsService.create(
        manager,
        {
          customerId: cust.id,
          propertyId: soldProp.id,
          agentId: agent.id,
          type: "sale",
          value: 14_000_000,
          commissionRate: 2.5,
          expectedClose: "2026-12-30",
          notes: "",
        },
        db
      )
    ).rejects.toThrow(/sold property/i);

    // Complete a rental deal -> property becomes rented -> new deal must be blocked
    const rentProp = (await db.properties.toArray()).find(
      (p) => p.status === "available" && p.listingType === "rent"
    )!;
    const rentalDeal = await dealsService.create(
      manager,
      {
        customerId: cust.id,
        propertyId: rentProp.id,
        agentId: agent.id,
        type: "rent",
        value: 780_000,
        commissionRate: 8.33,
        expectedClose: "2026-12-15",
        leaseStart: "2026-01-01",
        leaseEnd: "2026-06-01", // already ended relative to 2026-12-10
        notes: "",
      },
      db
    );
    await dealsService.transitionStatus(
      manager,
      rentalDeal.id,
      "pending_approval",
      undefined,
      db
    );
    await dealsService.transitionStatus(
      manager,
      rentalDeal.id,
      "contract_signed",
      undefined,
      db
    );
    await dealsService.transitionStatus(
      manager,
      rentalDeal.id,
      "completed",
      undefined,
      db
    );

    expect((await db.properties.get(rentProp.id))?.status).toBe("rented");

    await expect(
      dealsService.create(
        manager,
        {
          customerId: cust.id,
          propertyId: rentProp.id,
          agentId: agent.id,
          type: "rent",
          value: 800_000,
          commissionRate: 8,
          expectedClose: "2026-12-30",
          leaseStart: "2027-01-01",
          leaseEnd: "2028-01-01",
          notes: "",
        },
        db
      )
    ).rejects.toThrow(/rented property/i);

    // Expired lease prompts Manager and supports relisting back to Available
    const prompted = await dealsService.checkExpiredLeases(manager, db);
    expect(prompted).toBe(1);
    await dealsService.relistPropertyFromExpiredLease(
      manager,
      rentalDeal.id,
      db
    );
    expect((await db.properties.get(rentProp.id))?.status).toBe("available");
  });

  it("releases reserved property only when the reserving deal is cancelled and blocks non-Manager reversals", async () => {
    const db = makeDb("reserve_release");
    await seedDatabaseIfEmpty(db);
    const manager = await getRoleUser(db, "sales_manager");
    const agent = await getRoleUser(db, "agent");

    // Seeded deal d2 is pending_approval on property p2 (reserved)
    const d2 = (await db.deals.get("50000000-0000-4000-8000-000000000002"))!;
    const cust = (await db.customers.toArray())[0]!;

    // Another open deal on p2 cannot enter pending_approval while d2 holds it,
    // and cancelling that open deal must NOT release p2's reservation.
    const secondary = await dealsService.create(
      agent,
      {
        customerId: cust.id,
        propertyId: d2.propertyId,
        agentId: agent.id,
        type: "sale",
        value: 27_000_000,
        commissionRate: 2.5,
        expectedClose: "2026-12-29",
        notes: "Backup offer",
      },
      db
    );

    await expect(
      dealsService.transitionStatus(
        agent,
        secondary.id,
        "pending_approval",
        undefined,
        db
      )
    ).rejects.toThrow(/already has an active deal/i);

    await dealsService.transitionStatus(
      agent,
      secondary.id,
      "cancelled",
      "Backup buyer withdrew",
      db
    );
    expect((await db.properties.get(d2.propertyId))?.status).toBe("reserved");

    // Now cancel d2 itself -> releases p2 to available
    await dealsService.transitionStatus(
      manager,
      d2.id,
      "cancelled",
      "Primary buyer withdrew",
      db
    );
    expect((await db.properties.get(d2.propertyId))?.status).toBe("available");

    // Agent cannot reverse a completed transaction
    const d1Tx = (await db.transactions.toArray())[0]!;
    await expect(
      transactionsService.reverse(agent, d1Tx.id, "Unauthorized", db)
    ).rejects.toThrow(/sales managers and admins/i);
  });
});

describe("Phase 4: Appointments & Tasks permissions and rules", () => {
  it("blocks overlapping active appointments for agent or property and scopes Support follow-ups", async () => {
    const db = makeDb("appts");
    await seedDatabaseIfEmpty(db);
    const agent = await getRoleUser(db, "agent");
    const manager = await getRoleUser(db, "sales_manager");
    const support = await getRoleUser(db, "support");
    const cust = (await db.customers.toArray())[0]!;
    const prop = (await db.properties.toArray())[0]!;

    // Support cannot create a property viewing, only Call or Meeting follow-ups
    await expect(
      appointmentsService.create(
        support,
        {
          customerId: cust.id,
          agentId: agent.id,
          propertyId: prop.id,
          type: "viewing",
          start: "2026-12-20T10:00:00Z",
          end: "2026-12-20T11:00:00Z",
          location: "Maadi",
          status: "scheduled",
          notes: "",
        },
        db
      )
    ).rejects.toThrow(/follow-up/i);

    await appointmentsService.create(
      support,
      {
        customerId: cust.id,
        agentId: agent.id,
        propertyId: prop.id,
        type: "call",
        start: "2026-12-20T10:00:00Z",
        end: "2026-12-20T11:00:00Z",
        location: "Phone Follow-Up",
        status: "confirmed",
        notes: "",
      },
      db
    );

    // Overlapping appointment for same property with different agent must fail
    await expect(
      appointmentsService.create(
        manager,
        {
          customerId: cust.id,
          agentId: manager.id,
          propertyId: prop.id,
          type: "viewing",
          start: "2026-12-20T10:30:00Z",
          end: "2026-12-20T11:30:00Z",
          location: "Maadi",
          status: "scheduled",
          notes: "",
        },
        db
      )
    ).rejects.toThrow(/overlapping active appointment/i);
  });

  it("computes overdue tasks dynamically and enforces team/own task scoping", async () => {
    const db = makeDb("tasks");
    await seedDatabaseIfEmpty(db);
    const admin = await getRoleUser(db, "admin");
    const manager = await getRoleUser(db, "sales_manager");
    const agent = await getRoleUser(db, "agent");
    const support = await getRoleUser(db, "support");

    const adminTask = await tasksService.create(
      admin,
      {
        title: "Admin Audit Review",
        description: "Quarterly internal check",
        assigneeId: admin.id,
        dueDate: "2026-12-01T10:00:00Z",
        priority: "high",
        status: "pending",
      },
      db
    );

    expect(isTaskOverdue(adminTask, new Date("2026-12-10T10:00:00Z"))).toBe(
      true
    );

    const mgrTasks = await tasksService.list(manager, db);
    expect(mgrTasks.some((t) => t.id === adminTask.id)).toBe(false);

    const agentTasks = await tasksService.list(agent, db);
    expect(agentTasks.every((t) => t.assigneeId === agent.id)).toBe(true);

    const supportTasks = await tasksService.list(support, db);
    expect(supportTasks.every((t) => t.assigneeId === support.id)).toBe(true);
  });
});
