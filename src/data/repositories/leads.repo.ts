import { getDb, type RealEstateCrmDB } from "../db";
import { withStorageErrorHandling } from "../storage";
import type { Lead, LeadHistory } from "@/domain/types";

export const leadsRepo = {
  async listAll(db: RealEstateCrmDB = getDb()): Promise<Lead[]> {
    return db.leads.toArray();
  },

  async getById(id: string, db: RealEstateCrmDB = getDb()): Promise<Lead | undefined> {
    return db.leads.get(id);
  },

  async listHistory(
    leadId: string,
    db: RealEstateCrmDB = getDb()
  ): Promise<LeadHistory[]> {
    return db.leadHistory.where("leadId").equals(leadId).sortBy("date");
  },

  async create(
    lead: Lead,
    initialHistory: LeadHistory,
    db: RealEstateCrmDB = getDb()
  ): Promise<Lead> {
    return withStorageErrorHandling(async () => {
      await db.transaction("rw", [db.leads, db.leadHistory], async () => {
        await db.leads.add(lead);
        await db.leadHistory.add(initialHistory);
      });
      return lead;
    });
  },

  async update(
    id: string,
    changes: Partial<Lead>,
    historyEntry?: LeadHistory,
    db: RealEstateCrmDB = getDb()
  ): Promise<void> {
    return withStorageErrorHandling(async () => {
      await db.transaction("rw", [db.leads, db.leadHistory], async () => {
        await db.leads.update(id, {
          ...changes,
          updatedAt: new Date().toISOString(),
        });
        if (historyEntry) {
          await db.leadHistory.add(historyEntry);
        }
      });
    });
  },
};
