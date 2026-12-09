import { afterEach, describe, expect, it } from "vitest";
import { createTestDb, type RealEstateCrmDB } from "@/data/db";
import { DEMO_PASSWORD, seedDatabaseIfEmpty } from "@/data/seed";
import { dealsRepo } from "@/data/repositories/deals.repo";
import { transactionsRepo } from "@/data/repositories/transactions.repo";
import { leadsRepo } from "@/data/repositories/leads.repo";
import { propertiesRepo } from "@/data/repositories/properties.repo";
import { authService } from "@/features/auth/auth.service";
import { hashPassword, verifyPassword } from "@/lib/crypto";

const dbs: RealEstateCrmDB[] = [];

function makeDb(suffix: string): RealEstateCrmDB {
  const db = createTestDb(`test_crm_${suffix}_${Date.now()}_${Math.random()}`);
  dbs.push(db);
  return db;
}

afterEach(async () => {
  while (dbs.length > 0) {
    const db = dbs.pop();
    if (db) await db.delete();
  }
});

describe("PBKDF2 crypto & IndexedDB seed + atomic deal/reversal flows", () => {
  it("hashes and verifies passwords with Web Crypto PBKDF2", async () => {
    const hash = await hashPassword("Secret#2026");
    expect(hash.startsWith("pbkdf2$")).toBe(true);
    expect(await verifyPassword("Secret#2026", hash)).toBe(true);
    expect(await verifyPassword("WrongPassword", hash)).toBe(false);
  });

  it("seeds demo accounts once and authenticates demo login", async () => {
    const db = makeDb("seed");
    const first = await seedDatabaseIfEmpty(db);
    const second = await seedDatabaseIfEmpty(db);

    expect(first).toBe(true);
    expect(second).toBe(false);
    expect(await db.users.count()).toBe(4);

    const user = await authService.login("agent@nilecrest.eg", DEMO_PASSWORD, db);
    expect(user.role).toBe("agent");
    expect("passwordHash" in user).toBe(false);
  });

  it("completes a deal atomically and reverses transaction at most once (Fix #3)", async () => {
    const db = makeDb("tx");
    await seedDatabaseIfEmpty(db);

    // Move seeded deal d2 (Katameya Heights, pending_approval) to contract_signed, then complete
    const d2Id = "50000000-0000-4000-8000-000000000002";
    const managerId = "10000000-0000-4000-8000-000000000002";

    await dealsRepo.transitionStatusWithPropertySync(
      { dealId: d2Id, toStatus: "contract_signed", userId: managerId },
      db
    );
    const tx = await dealsRepo.completeDealAtomic(
      { dealId: d2Id, userId: managerId },
      db
    );

    const dealAfterComplete = await dealsRepo.getById(d2Id, db);
    const propAfterComplete = await propertiesRepo.getById(
      dealAfterComplete!.propertyId,
      db
    );
    const leadAfterComplete = await leadsRepo.getById(
      dealAfterComplete!.leadId!,
      db
    );

    expect(dealAfterComplete?.status).toBe("completed");
    expect(propAfterComplete?.status).toBe("sold");
    expect(leadAfterComplete?.status).toBe("won");
    expect(tx.primaryKey).toBe(`primary:${d2Id}`);

    // Reverse transaction: creates rev:<tx.id>, cancels deal, sets property available, returns lead to negotiation
    const rev = await transactionsRepo.reverseTransaction(
      {
        originalTransactionId: tx.id,
        userId: managerId,
        reason: "Buyer financing withdrawn before transfer",
      },
      db
    );

    expect(rev.primaryKey).toBe(`rev:${tx.id}`);
    expect(rev.value).toBe(-tx.value);
    expect(rev.commission).toBe(-tx.commission);

    const dealAfterRev = await dealsRepo.getById(d2Id, db);
    const propAfterRev = await propertiesRepo.getById(
      dealAfterRev!.propertyId,
      db
    );
    const leadAfterRev = await leadsRepo.getById(dealAfterRev!.leadId!, db);
    const leadHist = await leadsRepo.listHistory(dealAfterRev!.leadId!, db);

    expect(dealAfterRev?.status).toBe("cancelled");
    expect(propAfterRev?.status).toBe("available");
    expect(leadAfterRev?.status).toBe("negotiation");
    expect(leadHist.at(-1)?.toStatus).toBe("negotiation");

    // Attempting to reverse the same transaction a second time must fail
    await expect(
      transactionsRepo.reverseTransaction(
        {
          originalTransactionId: tx.id,
          userId: managerId,
          reason: "Duplicate attempt",
        },
        db
      )
    ).rejects.toThrow(/already been reversed/i);
  });
});
