import Dexie, { type Table } from "dexie";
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
  Task,
  Transaction,
  User,
} from "@/domain/types";

export const DB_NAME = "nile_crest_crm_db";

export class RealEstateCrmDB extends Dexie {
  users!: Table<User, string>;
  customers!: Table<Customer, string>;
  properties!: Table<Property, string>;
  propertyImages!: Table<PropertyImage, string>;
  leads!: Table<Lead, string>;
  leadHistory!: Table<LeadHistory, string>;
  appointments!: Table<Appointment, string>;
  deals!: Table<Deal, string>;
  transactions!: Table<Transaction, string>;
  interactions!: Table<Interaction, string>;
  tasks!: Table<Task, string>;
  notifications!: Table<Notification, string>;
  auditLogs!: Table<AuditLog, string>;
  appSettings!: Table<AppSettings, string>;

  constructor(name: string = DB_NAME) {
    super(name);

    // Note: IndexedDB cannot index boolean fields (`active`, `read`, `isReversal`).
    this.version(1).stores({
      users: "id, &email, role",
      customers: "id, name, phone, email, assignedAgentId, *types",
      properties:
        "id, type, listingType, status, city, district, ownerCustomerId, assignedAgentId, price",
      propertyImages: "id, propertyId, [propertyId+order]",
      leads:
        "id, customerId, assignedAgentId, status, source, priority, nextFollowUp",
      leadHistory: "id, leadId, date, userId",
      appointments: "id, customerId, agentId, propertyId, leadId, start, status",
      deals: "id, propertyId, customerId, agentId, leadId, status, type, leaseEnd",
      transactions: "id, &primaryKey, dealId, reversedTransactionId, date",
      interactions: "id, customerId, userId, type, date, nextFollowUp",
      tasks:
        "id, assigneeId, status, dueDate, priority, customerId, leadId, propertyId, dealId",
      notifications: "id, userId, createdAt",
      auditLogs: "id, userId, entityType, entityId, createdAt",
      appSettings: "id",
    });

    // Future schema migrations can be appended with this.version(2).stores(...).upgrade(...)
  }
}

let dbInstance: RealEstateCrmDB | null = null;

export function getDb(): RealEstateCrmDB {
  if (typeof window === "undefined" && typeof indexedDB === "undefined") {
    throw new Error("IndexedDB is only available in browser environments.");
  }
  if (!dbInstance) {
    dbInstance = new RealEstateCrmDB();
  }
  return dbInstance;
}

export function createTestDb(name: string): RealEstateCrmDB {
  return new RealEstateCrmDB(name);
}
