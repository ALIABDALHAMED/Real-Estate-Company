import { getDb, type RealEstateCrmDB } from "./db";
import { resetToDemoData } from "./seed";
import { withStorageErrorHandling } from "./storage";
import {
  assertAuthenticated,
  assertCanManageUsersAndSettings,
} from "@/domain/permissions";
import { BusinessRuleError } from "@/domain/rules";
import { backupFileSchema } from "@/domain/schemas";
import type {
  Appointment,
  AppSettings,
  AuditLog,
  Customer,
  Deal,
  Interaction,
  Lead,
  LeadHistory,
  Notification,
  Property,
  PropertyImage,
  PublicUser,
  Task,
  Transaction,
  User,
} from "@/domain/types";
import {
  base64ToBlob,
  blobToBase64,
  validateImageMimeType,
} from "@/features/properties/image-utils";
import { clearDemoSession } from "@/features/auth/session";
import { newId } from "@/lib/crypto";

export interface DecodedBackupPayload {
  users: User[];
  customers: Customer[];
  properties: Property[];
  propertyImages: PropertyImage[];
  leads: Lead[];
  leadHistory: LeadHistory[];
  appointments: Appointment[];
  deals: Deal[];
  transactions: Transaction[];
  interactions: Interaction[];
  tasks: Task[];
  notifications: Notification[];
  auditLogs: AuditLog[];
  appSettings: AppSettings[];
}

export async function exportBackupJson(
  currentUser: PublicUser | null,
  db: RealEstateCrmDB = getDb()
): Promise<string> {
  assertAuthenticated(currentUser);
  assertCanManageUsersAndSettings(currentUser);

  const [
    users,
    customers,
    properties,
    rawImages,
    leads,
    leadHistory,
    appointments,
    deals,
    transactions,
    interactions,
    tasks,
    notifications,
    auditLogs,
    appSettings,
  ] = await Promise.all([
    db.users.toArray(),
    db.customers.toArray(),
    db.properties.toArray(),
    db.propertyImages.toArray(),
    db.leads.toArray(),
    db.leadHistory.toArray(),
    db.appointments.toArray(),
    db.deals.toArray(),
    db.transactions.toArray(),
    db.interactions.toArray(),
    db.tasks.toArray(),
    db.notifications.toArray(),
    db.auditLogs.toArray(),
    db.appSettings.toArray(),
  ]);

  const propertyImages = await Promise.all(
    rawImages.map(async (img) => ({
      id: img.id,
      createdAt: img.createdAt,
      updatedAt: img.updatedAt,
      propertyId: img.propertyId,
      mimeType: img.mimeType,
      fileName: img.fileName,
      size: img.size,
      order: img.order,
      base64: await blobToBase64(img.blob),
    }))
  );

  const now = new Date().toISOString();
  await db.auditLogs.add({
    id: newId(),
    createdAt: now,
    updatedAt: now,
    userId: currentUser.id,
    action: "export",
    entityType: "backup",
    entityId: "full",
    summary: `Exported full JSON backup (${properties.length} properties, ${propertyImages.length} images).`,
  });

  return JSON.stringify(
    {
      version: 1,
      exportedAt: now,
      appName: "Nile Crest Real Estate CRM",
      data: {
        users,
        customers,
        properties,
        propertyImages,
        leads,
        leadHistory,
        appointments,
        deals,
        transactions,
        interactions,
        tasks,
        notifications,
        auditLogs,
        appSettings,
      },
    },
    null,
    2
  );
}

/**
 * Validates JSON syntax, Zod schema, active admin presence, and decodes all
 * Base64 image blobs into memory BEFORE touching IndexedDB.
 */
export function validateAndDecodeBackup(rawJson: string): DecodedBackupPayload {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawJson);
  } catch {
    throw new BusinessRuleError("Backup file is not valid JSON.");
  }

  const parsed = backupFileSchema.safeParse(parsedJson);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const path = issue?.path.join(".") || "root";
    throw new BusinessRuleError(
      `Invalid backup structure at "${path}": ${issue?.message ?? "schema mismatch"}`
    );
  }

  const d = parsed.data.data;

  const hasActiveAdmin = d.users.some(
    (u) => u.role === "admin" && u.active === true
  );
  if (!hasActiveAdmin) {
    throw new BusinessRuleError(
      "Backup must include at least one active Admin account."
    );
  }

  const decodedImages: PropertyImage[] = d.propertyImages.map((img) => {
    validateImageMimeType(img.mimeType);
    const blob = base64ToBlob(img.base64, img.mimeType);
    if (blob.size === 0) {
      throw new BusinessRuleError(
        `Decoded image "${img.fileName}" is empty.`
      );
    }
    return {
      id: img.id,
      createdAt: img.createdAt,
      updatedAt: img.updatedAt,
      propertyId: img.propertyId,
      mimeType: img.mimeType,
      fileName: img.fileName,
      size: blob.size,
      order: img.order,
      blob,
    };
  });

  return {
    users: d.users as unknown as User[],
    customers: d.customers as unknown as Customer[],
    properties: d.properties as unknown as Property[],
    propertyImages: decodedImages,
    leads: d.leads as unknown as Lead[],
    leadHistory: d.leadHistory as unknown as LeadHistory[],
    appointments: d.appointments as unknown as Appointment[],
    deals: d.deals as unknown as Deal[],
    transactions: d.transactions as unknown as Transaction[],
    interactions: d.interactions as unknown as Interaction[],
    tasks: d.tasks as unknown as Task[],
    notifications: d.notifications as unknown as Notification[],
    auditLogs: d.auditLogs as unknown as AuditLog[],
    appSettings: d.appSettings as unknown as AppSettings[],
  };
}

export async function importBackupJson(
  currentUser: PublicUser | null,
  rawJson: string,
  db: RealEstateCrmDB = getDb()
): Promise<{ properties: number; customers: number; images: number }> {
  assertAuthenticated(currentUser);
  assertCanManageUsersAndSettings(currentUser);

  // Step 1: Validate & decode everything in memory before any DB writes
  const decoded = validateAndDecodeBackup(rawJson);
  const now = new Date().toISOString();

  // Step 2: Replace all data atomically in one IndexedDB transaction
  await withStorageErrorHandling(async () => {
    await db.transaction(
      "rw",
      [
        db.users,
        db.customers,
        db.properties,
        db.propertyImages,
        db.leads,
        db.leadHistory,
        db.appointments,
        db.deals,
        db.transactions,
        db.interactions,
        db.tasks,
        db.notifications,
        db.auditLogs,
        db.appSettings,
      ],
      async () => {
        await Promise.all([
          db.users.clear(),
          db.customers.clear(),
          db.properties.clear(),
          db.propertyImages.clear(),
          db.leads.clear(),
          db.leadHistory.clear(),
          db.appointments.clear(),
          db.deals.clear(),
          db.transactions.clear(),
          db.interactions.clear(),
          db.tasks.clear(),
          db.notifications.clear(),
          db.auditLogs.clear(),
          db.appSettings.clear(),
        ]);

        if (decoded.users.length) await db.users.bulkAdd(decoded.users);
        if (decoded.customers.length)
          await db.customers.bulkAdd(decoded.customers);
        if (decoded.properties.length)
          await db.properties.bulkAdd(decoded.properties);
        if (decoded.propertyImages.length)
          await db.propertyImages.bulkAdd(decoded.propertyImages);
        if (decoded.leads.length) await db.leads.bulkAdd(decoded.leads);
        if (decoded.leadHistory.length)
          await db.leadHistory.bulkAdd(decoded.leadHistory);
        if (decoded.appointments.length)
          await db.appointments.bulkAdd(decoded.appointments);
        if (decoded.deals.length) await db.deals.bulkAdd(decoded.deals);
        if (decoded.transactions.length)
          await db.transactions.bulkAdd(decoded.transactions);
        if (decoded.interactions.length)
          await db.interactions.bulkAdd(decoded.interactions);
        if (decoded.tasks.length) await db.tasks.bulkAdd(decoded.tasks);
        if (decoded.notifications.length)
          await db.notifications.bulkAdd(decoded.notifications);
        if (decoded.auditLogs.length)
          await db.auditLogs.bulkAdd(decoded.auditLogs);
        if (decoded.appSettings.length)
          await db.appSettings.bulkPut(decoded.appSettings);

        await db.auditLogs.add({
          id: newId(),
          createdAt: now,
          updatedAt: now,
          userId: currentUser.id,
          action: "import",
          entityType: "backup",
          entityId: "full",
          summary: `Imported JSON backup (${decoded.properties.length} properties, ${decoded.propertyImages.length} images).`,
        });
      }
    );
  });

  clearDemoSession();

  return {
    properties: decoded.properties.length,
    customers: decoded.customers.length,
    images: decoded.propertyImages.length,
  };
}

export async function resetDemoDataAuthorized(
  currentUser: PublicUser | null,
  db: RealEstateCrmDB = getDb()
): Promise<void> {
  assertAuthenticated(currentUser);
  assertCanManageUsersAndSettings(currentUser);
  await resetToDemoData(db);
  clearDemoSession();
}
