import { getDb, type RealEstateCrmDB } from "../db";
import { withStorageErrorHandling } from "../storage";
import type { AuditLog } from "@/domain/types";

export const auditRepo = {
  async listRecent(
    limit: number = 25,
    db: RealEstateCrmDB = getDb()
  ): Promise<AuditLog[]> {
    return db.auditLogs.orderBy("createdAt").reverse().limit(limit).toArray();
  },

  async add(log: AuditLog, db: RealEstateCrmDB = getDb()): Promise<void> {
    return withStorageErrorHandling(async () => {
      await db.auditLogs.add(log);
    });
  },
};
