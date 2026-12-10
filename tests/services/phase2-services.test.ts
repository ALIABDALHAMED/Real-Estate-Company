import { afterEach, describe, expect, it } from "vitest";
import { createTestDb, type RealEstateCrmDB } from "@/data/db";
import { seedDatabaseIfEmpty } from "@/data/seed";
import { exportBackupJson, importBackupJson, resetDemoDataAuthorized } from "@/data/backup";
import { usersService } from "@/features/users/users.service";
import { customersService } from "@/features/customers/customers.service";
import { propertiesService } from "@/features/properties/properties.service";
import { authService } from "@/features/auth/auth.service";
import type { PublicUser } from "@/domain/types";

const dbs: RealEstateCrmDB[] = [];

function makeDb(suffix: string): RealEstateCrmDB {
  const db = createTestDb(`test_p2_${suffix}_${Date.now()}_${Math.random()}`);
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

describe("Phase 2: Users & Last-Admin Guard", () => {
  it("blocks deactivating or demoting the last active Admin", async () => {
    const db = makeDb("last_admin");
    await seedDatabaseIfEmpty(db);
    const admin = await getRoleUser(db, "admin");

    // Attempt to deactivate the sole admin
    await expect(
      usersService.setUserActiveStatus(admin, admin.id, false, db)
    ).rejects.toThrow(/last active admin/i);

    // Attempt to demote the sole admin via updateUser
    await expect(
      usersService.updateUser(
        admin,
        admin.id,
        {
          name: admin.name,
          email: admin.email,
          phone: admin.phone,
          role: "sales_manager",
          active: true,
        },
        db
      )
    ).rejects.toThrow(/last active admin/i);

    // Attempt to deactivate via updateUser
    await expect(
      usersService.updateUser(
        admin,
        admin.id,
        {
          name: admin.name,
          email: admin.email,
          phone: admin.phone,
          role: "admin",
          active: false,
        },
        db
      )
    ).rejects.toThrow(/last active admin/i);

    const stillAdmin = await db.users.get(admin.id);
    expect(stillAdmin?.role).toBe("admin");
    expect(stillAdmin?.active).toBe(true);

    // Adding a second active Admin allows demoting the first, then blocks demoting the second
    const secondAdmin = await usersService.createUser(
      admin,
      {
        name: "Heba Admin",
        email: "heba.admin@nilecrest.eg",
        phone: "+201009998877",
        role: "admin",
        active: true,
        password: "Password123",
      },
      db
    );

    await usersService.updateUser(
      admin,
      admin.id,
      {
        name: admin.name,
        email: admin.email,
        phone: admin.phone,
        role: "sales_manager",
        active: true,
      },
      db
    );

    await expect(
      usersService.setUserActiveStatus(secondAdmin, secondAdmin.id, false, db)
    ).rejects.toThrow(/last active admin/i);
  });

  it("blocks non-Admin roles from managing users", async () => {
    const db = makeDb("user_perms");
    await seedDatabaseIfEmpty(db);
    const manager = await getRoleUser(db, "sales_manager");

    await expect(usersService.listUsers(manager, db)).rejects.toThrow(
      /administrators/i
    );
  });
});

describe("Phase 2: Backup Export & Atomic Validated Import", () => {
  it("exports and imports all records including Base64-encoded property images", async () => {
    const db = makeDb("backup_ok");
    await seedDatabaseIfEmpty(db);
    const admin = await getRoleUser(db, "admin");

    const prop = (await db.properties.toArray())[0]!;
    const imageBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const imageBlob = new Blob([imageBytes], { type: "image/png" });
    await propertiesService.addImage(
      admin,
      prop.id,
      {
        blob: imageBlob,
        mimeType: "image/png",
        fileName: "living-room.png",
        size: imageBytes.length,
      },
      db
    );

    const exportedJson = await exportBackupJson(admin, db);

    // Mutate DB after export: create an extra customer
    await customersService.create(
      admin,
      {
        name: "Temporary Client",
        email: "temp@example.eg",
        phone: "+201001119999",
        types: ["buyer"],
        preferredContact: "phone",
        notes: "",
        active: true,
      },
      db
    );
    expect(await db.customers.count()).toBe(7);

    // Import exported backup -> replaces DB in one transaction back to 6 customers + restored image
    const result = await importBackupJson(admin, exportedJson, db);
    expect(result.customers).toBe(6);
    expect(result.images).toBe(1);
    expect(await db.customers.count()).toBe(6);

    const restoredImgs = await db.propertyImages.toArray();
    expect(restoredImgs).toHaveLength(1);
    expect(restoredImgs[0]?.fileName).toBe("living-room.png");
    expect(restoredImgs[0]?.size).toBe(imageBytes.length);

    // Verify demo login still works on imported PBKDF2 hashes
    const logged = await authService.login(
      "admin@nilecrest.eg",
      "Demo@1234",
      db
    );
    expect(logged.role).toBe("admin");
  });

  it("validates and decodes before modifying IndexedDB (leaves DB untouched on invalid backup)", async () => {
    const db = makeDb("backup_fail");
    await seedDatabaseIfEmpty(db);
    const admin = await getRoleUser(db, "admin");
    const initialCustomerCount = await db.customers.count();

    // 1. Corrupt JSON
    await expect(
      importBackupJson(admin, "{not-valid-json", db)
    ).rejects.toThrow(/valid json/i);

    // 2. Schema failure (missing required fields / wrong version)
    const validJson = await exportBackupJson(admin, db);
    const parsed = JSON.parse(validJson);
    parsed.version = 99;
    await expect(
      importBackupJson(admin, JSON.stringify(parsed), db)
    ).rejects.toThrow(/invalid backup/i);

    // 3. No active admin in backup
    const noAdmin = JSON.parse(validJson);
    noAdmin.data.users = noAdmin.data.users.map(
      (u: { role: string; active: boolean }) =>
        u.role === "admin" ? { ...u, active: false } : u
    );
    await expect(
      importBackupJson(admin, JSON.stringify(noAdmin), db)
    ).rejects.toThrow(/active admin/i);

    // 4. Invalid Base64 image payload caught during pre-transaction decode
    const badImg = JSON.parse(validJson);
    badImg.data.propertyImages.push({
      id: "img-bad-1",
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
      propertyId: badImg.data.properties[0].id,
      mimeType: "image/png",
      fileName: "broken.png",
      size: 10,
      order: 0,
      base64: "%%%NOT_BASE64%%%",
    });
    await expect(
      importBackupJson(admin, JSON.stringify(badImg), db)
    ).rejects.toThrow();

    // Existing DB must remain completely intact
    expect(await db.customers.count()).toBe(initialCustomerCount);
    expect(await db.users.count()).toBe(4);
  });
});

describe("Phase 2: Customers & Properties Permissions", () => {
  it("scopes Support customer edits to contact details only and restricts property mutations", async () => {
    const db = makeDb("cust_prop_perms");
    await seedDatabaseIfEmpty(db);
    const support = await getRoleUser(db, "support");
    const agent = await getRoleUser(db, "agent");

    const customers = await customersService.list(support, db);
    const target = customers[0]!;

    // Support cannot create customers
    await expect(
      customersService.create(
        support,
        {
          name: "Blocked",
          email: "blocked@example.eg",
          phone: "+201000000111",
          types: ["buyer"],
          preferredContact: "phone",
          notes: "",
          active: true,
        },
        db
      )
    ).rejects.toThrow(/permission|cannot create/i);

    // Support edit updates contact fields only (does not overwrite name or notes)
    await customersService.update(
      support,
      target.id,
      {
        name: "Tampered Name",
        email: "updated.contact@example.eg",
        phone: "+201009991111",
        altPhone: "+201009992222",
        address: "New Address, Cairo",
        types: ["buyer"],
        preferredContact: "whatsapp",
        notes: "Tampered notes",
        active: true,
      },
      db
    );

    const updated = await db.customers.get(target.id);
    expect(updated?.email).toBe("updated.contact@example.eg");
    expect(updated?.phone).toBe("+201009991111");
    expect(updated?.name).toBe(target.name);
    expect(updated?.notes).toBe(target.notes);

    // Agent cannot deactivate properties
    const prop = (await db.properties.toArray())[0]!;
    await expect(
      propertiesService.deactivate(agent, prop.id, db)
    ).rejects.toThrow(/only admins and sales managers/i);
  });

  it("allows Agents to create customers auto-assigned to themselves even if another agent is passed", async () => {
    const db = makeDb("agent_create_cust");
    await seedDatabaseIfEmpty(db);
    const agent = await getRoleUser(db, "agent");
    const manager = await getRoleUser(db, "sales_manager");

    const created = await customersService.create(
      agent,
      {
        name: "Agent Prospect",
        email: "prospect@example.eg",
        phone: "+201005559988",
        types: ["buyer"],
        preferredContact: "whatsapp",
        notes: "Referred at open house",
        assignedAgentId: manager.id,
        active: true,
      },
      db
    );

    expect(created.assignedAgentId).toBe(agent.id);
    const visibleToAgent = await customersService.list(agent, db);
    expect(visibleToAgent.some((c) => c.id === created.id)).toBe(true);
  });

  it("enforces Admin-only export, import, and reset and logs the user out on import or reset", async () => {
    const db = makeDb("backup_admin_session");
    await seedDatabaseIfEmpty(db);
    const admin = await getRoleUser(db, "admin");
    const manager = await getRoleUser(db, "sales_manager");
    const agent = await getRoleUser(db, "agent");
    const support = await getRoleUser(db, "support");

    const validJson = await exportBackupJson(admin, db);

    for (const nonAdmin of [manager, agent, support]) {
      await expect(exportBackupJson(nonAdmin, db)).rejects.toThrow(/administrators/i);
      await expect(
        importBackupJson(nonAdmin, validJson, db)
      ).rejects.toThrow(/administrators/i);
      await expect(resetDemoDataAuthorized(nonAdmin, db)).rejects.toThrow(
        /administrators/i
      );
    }

    // Sign in as Admin -> importBackupJson must clear session
    await authService.login("admin@nilecrest.eg", "Demo@1234", db);
    expect(await authService.restoreSession(db)).not.toBeNull();
    await importBackupJson(admin, validJson, db);
    expect(await authService.restoreSession(db)).toBeNull();

    // Sign in again -> resetDemoDataAuthorized must clear session
    await authService.login("admin@nilecrest.eg", "Demo@1234", db);
    expect(await authService.restoreSession(db)).not.toBeNull();
    await resetDemoDataAuthorized(admin, db);
    expect(await authService.restoreSession(db)).toBeNull();
  });
});
