import { getDb, type RealEstateCrmDB } from "../db";
import { withStorageErrorHandling } from "../storage";
import type { User } from "@/domain/types";

export const usersRepo = {
  async listAll(db: RealEstateCrmDB = getDb()): Promise<User[]> {
    const users = await db.users.toArray();
    return users.sort((a, b) => a.name.localeCompare(b.name));
  },

  async getById(id: string, db: RealEstateCrmDB = getDb()): Promise<User | undefined> {
    return db.users.get(id);
  },

  async getByEmail(
    email: string,
    db: RealEstateCrmDB = getDb()
  ): Promise<User | undefined> {
    const normalized = email.trim().toLowerCase();
    return db.users.where("email").equals(normalized).first();
  },

  async create(user: User, db: RealEstateCrmDB = getDb()): Promise<User> {
    return withStorageErrorHandling(async () => {
      await db.users.add({ ...user, email: user.email.trim().toLowerCase() });
      return user;
    });
  },

  async update(
    id: string,
    changes: Partial<User>,
    db: RealEstateCrmDB = getDb()
  ): Promise<void> {
    return withStorageErrorHandling(async () => {
      const normalized = changes.email
        ? { ...changes, email: changes.email.trim().toLowerCase() }
        : changes;
      await db.users.update(id, {
        ...normalized,
        updatedAt: new Date().toISOString(),
      });
    });
  },
};
