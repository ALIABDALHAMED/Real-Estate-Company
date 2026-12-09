import { getDb, type RealEstateCrmDB } from "../db";
import { withStorageErrorHandling } from "../storage";
import type { AppSettings } from "@/domain/types";

export const settingsRepo = {
  async get(db: RealEstateCrmDB = getDb()): Promise<AppSettings | undefined> {
    return db.appSettings.get("default");
  },

  async save(
    settings: AppSettings,
    db: RealEstateCrmDB = getDb()
  ): Promise<void> {
    return withStorageErrorHandling(async () => {
      await db.appSettings.put(settings);
    });
  },
};
