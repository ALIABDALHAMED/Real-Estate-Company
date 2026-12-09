import { usersRepo } from "@/data/repositories/users.repo";
import { auditRepo } from "@/data/repositories/audit.repo";
import { seedDatabaseIfEmpty } from "@/data/seed";
import { requestPersistentStorage } from "@/data/storage";
import type { PublicUser, User } from "@/domain/types";
import { newId, verifyPassword } from "@/lib/crypto";
import type { RealEstateCrmDB } from "@/data/db";

const SESSION_KEY = "nilecrest_demo_session_uid";

export function toPublicUser(user: User): PublicUser {
  const { passwordHash: _passwordHash, ...rest } = user;
  void _passwordHash;
  return rest;
}

export const authService = {
  async initializeClientStorage(): Promise<void> {
    await seedDatabaseIfEmpty();
    await requestPersistentStorage();
  },

  async login(
    email: string,
    password: string,
    db?: RealEstateCrmDB
  ): Promise<PublicUser> {
    const user = await usersRepo.getByEmail(email, db);
    if (!user) {
      throw new Error("Invalid email or password.");
    }
    if (!user.active) {
      throw new Error("This account has been deactivated.");
    }
    const valid = await verifyPassword(password, user.passwordHash);
    if (!valid) {
      throw new Error("Invalid email or password.");
    }

    if (typeof window !== "undefined") {
      window.localStorage.setItem(SESSION_KEY, user.id);
    }

    const now = new Date().toISOString();
    await auditRepo.add(
      {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        userId: user.id,
        action: "login",
        entityType: "user",
        entityId: user.id,
        summary: `${user.name} (${user.role}) signed in.`,
      },
      db
    );

    return toPublicUser(user);
  },

  async restoreSession(db?: RealEstateCrmDB): Promise<PublicUser | null> {
    if (typeof window === "undefined") return null;
    const uid = window.localStorage.getItem(SESSION_KEY);
    if (!uid) return null;
    const user = await usersRepo.getById(uid, db);
    if (!user || !user.active) {
      window.localStorage.removeItem(SESSION_KEY);
      return null;
    }
    return toPublicUser(user);
  },

  async logout(currentUserId?: string, db?: RealEstateCrmDB): Promise<void> {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(SESSION_KEY);
    }
    if (currentUserId) {
      const now = new Date().toISOString();
      await auditRepo
        .add(
          {
            id: newId(),
            createdAt: now,
            updatedAt: now,
            userId: currentUserId,
            action: "logout",
            entityType: "user",
            entityId: currentUserId,
            summary: "User signed out.",
          },
          db
        )
        .catch(() => undefined);
    }
  },
};
