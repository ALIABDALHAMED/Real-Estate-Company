import { getDb, type RealEstateCrmDB } from "../db";
import { withStorageErrorHandling } from "../storage";
import type { Notification } from "@/domain/types";

export const notificationsRepo = {
  async listByUser(
    userId: string,
    db: RealEstateCrmDB = getDb()
  ): Promise<Notification[]> {
    const items = await db.notifications
      .where("userId")
      .equals(userId)
      .toArray();
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },

  async create(
    notification: Notification,
    db: RealEstateCrmDB = getDb()
  ): Promise<Notification> {
    return withStorageErrorHandling(async () => {
      await db.notifications.add(notification);
      return notification;
    });
  },

  async markRead(id: string, db: RealEstateCrmDB = getDb()): Promise<void> {
    await db.notifications.update(id, {
      read: true,
      updatedAt: new Date().toISOString(),
    });
  },

  async markAllRead(userId: string, db: RealEstateCrmDB = getDb()): Promise<void> {
    const now = new Date().toISOString();
    const items = await db.notifications.where("userId").equals(userId).toArray();
    await db.transaction("rw", db.notifications, async () => {
      for (const item of items) {
        if (!item.read) {
          await db.notifications.update(item.id, { read: true, updatedAt: now });
        }
      }
    });
  },
};
