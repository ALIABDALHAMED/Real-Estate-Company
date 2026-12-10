import { z } from "zod";
import { usersRepo } from "@/data/repositories/users.repo";
import { propertiesRepo } from "@/data/repositories/properties.repo";
import { leadsRepo } from "@/data/repositories/leads.repo";
import { dealsRepo } from "@/data/repositories/deals.repo";
import { transactionsRepo } from "@/data/repositories/transactions.repo";
import { auditRepo } from "@/data/repositories/audit.repo";
import type { RealEstateCrmDB } from "@/data/db";
import {
  AuthorizationError,
  assertAuthenticated,
  assertCanManageUsersAndSettings,
} from "@/domain/permissions";
import {
  BusinessRuleError,
  calculateLeadConversionRate,
} from "@/domain/rules";
import { userInputSchema } from "@/domain/schemas";
import type { Deal, Lead, Property, PublicUser, User } from "@/domain/types";
import { hashPassword, newId } from "@/lib/crypto";
import { toPublicUser } from "@/features/auth/auth.service";

export const createUserSchema = userInputSchema.extend({
  password: z.string().min(6, "Password must be at least 6 characters."),
});

export type CreateUserInput = z.input<typeof createUserSchema>;
export type UpdateUserInput = z.input<typeof userInputSchema>;

export interface AgentPerformanceSummary {
  agent: PublicUser;
  activePropertiesCount: number;
  activeLeadsCount: number;
  conversionRate: number;
  completedDealsCount: number;
  transactionVolume: number;
  monthlyVolume: number;
  commissionRevenue: number;
  targetPercent: number;
}

export interface AgentDetailData {
  summary: AgentPerformanceSummary;
  properties: Property[];
  leads: Lead[];
  deals: Deal[];
}

function assertNotRemovingLastAdmin(
  allUsers: User[],
  existing: User,
  nextRole: User["role"],
  nextActive: boolean
): void {
  if (existing.role !== "admin" || !existing.active) return;
  const demoting = nextRole !== "admin";
  const deactivating = !nextActive;
  if (!demoting && !deactivating) return;

  const remainingActiveAdmins = allUsers.filter(
    (u) => u.id !== existing.id && u.role === "admin" && u.active
  ).length;

  if (remainingActiveAdmins === 0) {
    throw new BusinessRuleError(
      "Cannot deactivate or demote the last active Admin."
    );
  }
}

export const usersService = {
  async listUsers(
    currentUser: PublicUser | null,
    db?: RealEstateCrmDB
  ): Promise<PublicUser[]> {
    assertAuthenticated(currentUser);
    assertCanManageUsersAndSettings(currentUser);
    const all = await usersRepo.listAll(db);
    return all.map(toPublicUser);
  },

  async createUser(
    currentUser: PublicUser | null,
    rawInput: CreateUserInput,
    db?: RealEstateCrmDB
  ): Promise<PublicUser> {
    assertAuthenticated(currentUser);
    assertCanManageUsersAndSettings(currentUser);

    const parsed = createUserSchema.parse(rawInput);
    const existingEmail = await usersRepo.getByEmail(parsed.email, db);
    if (existingEmail) {
      throw new BusinessRuleError("A user with this email already exists.");
    }

    const now = new Date().toISOString();
    const passwordHash = await hashPassword(parsed.password);
    const user: User = {
      id: newId(),
      createdAt: now,
      updatedAt: now,
      name: parsed.name,
      email: parsed.email.trim().toLowerCase(),
      phone: parsed.phone,
      avatar: parsed.avatar,
      role: parsed.role,
      passwordHash,
      active: parsed.active,
      employmentDate: parsed.employmentDate || undefined,
      monthlySalesTarget: parsed.monthlySalesTarget,
    };

    await usersRepo.create(user, db);
    await auditRepo.add(
      {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        userId: currentUser.id,
        action: "create",
        entityType: "user",
        entityId: user.id,
        summary: `Created ${user.role} account for ${user.name}`,
      },
      db
    );
    return toPublicUser(user);
  },

  async updateUser(
    currentUser: PublicUser | null,
    targetId: string,
    rawInput: UpdateUserInput,
    db?: RealEstateCrmDB
  ): Promise<void> {
    assertAuthenticated(currentUser);
    assertCanManageUsersAndSettings(currentUser);

    const parsed = userInputSchema.parse(rawInput);
    const allUsers = await usersRepo.listAll(db);
    const existing = allUsers.find((u) => u.id === targetId);
    if (!existing) throw new Error("User not found.");

    assertNotRemovingLastAdmin(allUsers, existing, parsed.role, parsed.active);

    const normalizedEmail = parsed.email.trim().toLowerCase();
    const duplicate = allUsers.find(
      (u) => u.id !== targetId && u.email.toLowerCase() === normalizedEmail
    );
    if (duplicate) {
      throw new BusinessRuleError("Another user already uses this email.");
    }

    const now = new Date().toISOString();
    await usersRepo.update(
      targetId,
      {
        name: parsed.name,
        email: normalizedEmail,
        phone: parsed.phone,
        avatar: parsed.avatar,
        role: parsed.role,
        active: parsed.active,
        employmentDate: parsed.employmentDate || undefined,
        monthlySalesTarget: parsed.monthlySalesTarget,
      },
      db
    );

    await auditRepo.add(
      {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        userId: currentUser.id,
        action: "update",
        entityType: "user",
        entityId: targetId,
        summary: `Updated user ${parsed.name} (${parsed.role})`,
      },
      db
    );
  },

  async setUserActiveStatus(
    currentUser: PublicUser | null,
    targetId: string,
    active: boolean,
    db?: RealEstateCrmDB
  ): Promise<void> {
    assertAuthenticated(currentUser);
    assertCanManageUsersAndSettings(currentUser);

    const allUsers = await usersRepo.listAll(db);
    const existing = allUsers.find((u) => u.id === targetId);
    if (!existing) throw new Error("User not found.");

    assertNotRemovingLastAdmin(allUsers, existing, existing.role, active);

    const now = new Date().toISOString();
    await usersRepo.update(targetId, { active }, db);
    await auditRepo.add(
      {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        userId: currentUser.id,
        action: active ? "update" : "deactivate",
        entityType: "user",
        entityId: targetId,
        summary: `${active ? "Reactivated" : "Deactivated"} user ${existing.name}`,
      },
      db
    );
  },

  async resetPassword(
    currentUser: PublicUser | null,
    targetId: string,
    newPassword: string,
    db?: RealEstateCrmDB
  ): Promise<void> {
    assertAuthenticated(currentUser);
    assertCanManageUsersAndSettings(currentUser);

    const validPass = z
      .string()
      .min(6, "Password must be at least 6 characters.")
      .parse(newPassword);
    const existing = await usersRepo.getById(targetId, db);
    if (!existing) throw new Error("User not found.");

    const passwordHash = await hashPassword(validPass);
    const now = new Date().toISOString();
    await usersRepo.update(targetId, { passwordHash }, db);
    await auditRepo.add(
      {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        userId: currentUser.id,
        action: "update",
        entityType: "user",
        entityId: targetId,
        summary: `Reset password for ${existing.name}`,
      },
      db
    );
  },

  async listAgentPerformance(
    currentUser: PublicUser | null,
    db?: RealEstateCrmDB
  ): Promise<AgentPerformanceSummary[]> {
    assertAuthenticated(currentUser);
    if (currentUser.role === "support") {
      throw new AuthorizationError(
        "Support accounts do not have access to Agent performance."
      );
    }

    const [users, properties, leads, deals, transactions] = await Promise.all([
      usersRepo.listAll(db),
      propertiesRepo.listAll(db),
      leadsRepo.listAll(db),
      dealsRepo.listAll(db),
      transactionsRepo.listAll(db),
    ]);

    const agentUsers = users.filter((u) => {
      if (u.role !== "agent" && u.role !== "sales_manager") return false;
      if (currentUser.role === "agent") return u.id === currentUser.id;
      return true;
    });

    const now = new Date();
    const monthStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      1
    ).getTime();

    return agentUsers.map((u) => {
      const agentProps = properties.filter(
        (p) => p.assignedAgentId === u.id && p.status !== "inactive"
      );
      const agentLeads = leads.filter(
        (l) => l.assignedAgentId === u.id && l.active
      );
      const agentDeals = deals.filter((d) => d.agentId === u.id);
      const agentDealIds = new Set(agentDeals.map((d) => d.id));
      const agentTxs = transactions.filter((tx) => agentDealIds.has(tx.dealId));

      const transactionVolume = agentTxs.reduce((s, tx) => s + tx.value, 0);
      const commissionRevenue = agentTxs.reduce(
        (s, tx) => s + tx.commission,
        0
      );
      const monthlyVolume = agentTxs
        .filter((tx) => new Date(tx.date).getTime() >= monthStart)
        .reduce((s, tx) => s + tx.value, 0);

      const target = u.monthlySalesTarget ?? 0;
      const targetPercent =
        target > 0 ? Math.min(100, Math.round((monthlyVolume / target) * 100)) : 0;

      return {
        agent: toPublicUser(u),
        activePropertiesCount: agentProps.length,
        activeLeadsCount: agentLeads.filter(
          (l) => l.status !== "won" && l.status !== "lost"
        ).length,
        conversionRate: calculateLeadConversionRate(agentLeads),
        completedDealsCount: agentDeals.filter((d) => d.status === "completed")
          .length,
        transactionVolume,
        monthlyVolume,
        commissionRevenue,
        targetPercent,
      };
    });
  },

  async getAgentDetail(
    currentUser: PublicUser | null,
    agentId: string,
    db?: RealEstateCrmDB
  ): Promise<AgentDetailData> {
    assertAuthenticated(currentUser);
    if (currentUser.role === "support") {
      throw new AuthorizationError("Access denied.");
    }
    if (currentUser.role === "agent" && currentUser.id !== agentId) {
      throw new AuthorizationError("Agents can only view their own profile.");
    }

    const summaries = await this.listAgentPerformance(currentUser, db);
    const summary = summaries.find((s) => s.agent.id === agentId);
    if (!summary) throw new Error("Agent not found.");

    const [properties, leads, deals] = await Promise.all([
      propertiesRepo.listAll(db),
      leadsRepo.listAll(db),
      dealsRepo.listAll(db),
    ]);

    return {
      summary,
      properties: properties.filter((p) => p.assignedAgentId === agentId),
      leads: leads.filter((l) => l.assignedAgentId === agentId && l.active),
      deals: deals.filter((d) => d.agentId === agentId),
    };
  },
};
