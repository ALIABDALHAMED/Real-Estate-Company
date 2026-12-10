import type { z } from "zod";
import { leadsRepo } from "@/data/repositories/leads.repo";
import { customersRepo } from "@/data/repositories/customers.repo";
import { usersRepo } from "@/data/repositories/users.repo";
import { dealsRepo } from "@/data/repositories/deals.repo";
import { appointmentsRepo } from "@/data/repositories/appointments.repo";
import { notificationsRepo } from "@/data/repositories/notifications.repo";
import { auditRepo } from "@/data/repositories/audit.repo";
import type { RealEstateCrmDB } from "@/data/db";
import {
  AuthorizationError,
  assertAuthenticated,
  canAssignLead,
  canCreateLead,
  canEditLead,
  canViewAppointment,
  canViewDeal,
  canViewLead,
} from "@/domain/permissions";
import {
  BusinessRuleError,
  LEAD_STATUS_LABELS,
  validateLeadTransition,
} from "@/domain/rules";
import { leadInputSchema } from "@/domain/schemas";
import type {
  Appointment,
  Customer,
  Deal,
  Lead,
  LeadHistory,
  LeadStatus,
  PublicUser,
} from "@/domain/types";
import { newId } from "@/lib/crypto";
import { toPublicUser } from "@/features/auth/auth.service";

export type LeadFormInput = z.input<typeof leadInputSchema>;

export interface LeadDetailData {
  lead: Lead;
  customer: Customer | null;
  assignedAgent: PublicUser | null;
  history: LeadHistory[];
  deals: Deal[];
  appointments: Appointment[];
}

export const leadsService = {
  async list(
    currentUser: PublicUser | null,
    db?: RealEstateCrmDB
  ): Promise<Lead[]> {
    assertAuthenticated(currentUser);
    const all = await leadsRepo.listAll(db);
    return all.filter((l) => canViewLead(currentUser, l));
  },

  async getDetail(
    currentUser: PublicUser | null,
    id: string,
    db?: RealEstateCrmDB
  ): Promise<LeadDetailData> {
    assertAuthenticated(currentUser);
    const lead = await leadsRepo.getById(id, db);
    if (!lead) throw new Error("Lead not found.");
    if (!canViewLead(currentUser, lead)) {
      throw new AuthorizationError("You can only view leads assigned to you.");
    }

    const [customer, agentUser, history, allDeals, allAppointments] =
      await Promise.all([
        customersRepo.getById(lead.customerId, db),
        lead.assignedAgentId
          ? usersRepo.getById(lead.assignedAgentId, db)
          : Promise.resolve(undefined),
        leadsRepo.listHistory(id, db),
        dealsRepo.listAll(db),
        appointmentsRepo.listAll(db),
      ]);

    return {
      lead,
      customer: customer ?? null,
      assignedAgent: agentUser ? toPublicUser(agentUser) : null,
      history,
      deals: allDeals.filter(
        (d) => d.leadId === id && canViewDeal(currentUser, d)
      ),
      appointments: allAppointments.filter(
        (a) => a.leadId === id && canViewAppointment(currentUser, a)
      ),
    };
  },

  async create(
    currentUser: PublicUser | null,
    rawInput: LeadFormInput,
    db?: RealEstateCrmDB
  ): Promise<Lead> {
    assertAuthenticated(currentUser);
    if (!canCreateLead(currentUser)) {
      throw new AuthorizationError("Your role cannot create leads.");
    }

    const parsed = leadInputSchema.parse(rawInput);
    validateLeadTransition(parsed.status, parsed.lostReason);

    const now = new Date().toISOString();
    const leadId = newId();
    const assignedAgentId =
      currentUser.role === "agent"
        ? currentUser.id
        : parsed.assignedAgentId || undefined;

    const lead: Lead = {
      id: leadId,
      createdAt: now,
      updatedAt: now,
      ...parsed,
      assignedAgentId,
      lostReason: parsed.status === "lost" ? parsed.lostReason : undefined,
    };

    const initialHistory: LeadHistory = {
      id: newId(),
      createdAt: now,
      updatedAt: now,
      leadId,
      fromStatus: null,
      toStatus: lead.status,
      userId: currentUser.id,
      date: now,
      note: "Lead created.",
    };

    await leadsRepo.create(lead, initialHistory, db);
    await auditRepo.add(
      {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        userId: currentUser.id,
        action: "create",
        entityType: "lead",
        entityId: lead.id,
        summary: `Created lead "${lead.title}"`,
      },
      db
    );
    return lead;
  },

  async update(
    currentUser: PublicUser | null,
    id: string,
    rawInput: LeadFormInput,
    db?: RealEstateCrmDB
  ): Promise<void> {
    assertAuthenticated(currentUser);
    const existing = await leadsRepo.getById(id, db);
    if (!existing) throw new Error("Lead not found.");
    if (!canEditLead(currentUser, existing)) {
      throw new AuthorizationError(
        "You do not have permission to edit this lead."
      );
    }

    const parsed = leadInputSchema.parse(rawInput);
    if (parsed.status !== existing.status) {
      if (existing.status === "won") {
        throw new BusinessRuleError(
          "Won leads cannot be manually moved out of Won."
        );
      }
      validateLeadTransition(parsed.status, parsed.lostReason);
    }

    const now = new Date().toISOString();
    const historyEntry: LeadHistory | undefined =
      parsed.status !== existing.status
        ? {
            id: newId(),
            createdAt: now,
            updatedAt: now,
            leadId: id,
            fromStatus: existing.status,
            toStatus: parsed.status,
            userId: currentUser.id,
            date: now,
            note:
              parsed.status === "lost" ? parsed.lostReason : "Stage updated.",
          }
        : undefined;

    await leadsRepo.update(
      id,
      {
        ...parsed,
        assignedAgentId:
          currentUser.role === "agent"
            ? existing.assignedAgentId
            : parsed.assignedAgentId || undefined,
        lostReason: parsed.status === "lost" ? parsed.lostReason : undefined,
      },
      historyEntry,
      db
    );

    await auditRepo.add(
      {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        userId: currentUser.id,
        action: "update",
        entityType: "lead",
        entityId: id,
        summary: `Updated lead "${parsed.title}"`,
      },
      db
    );
  },

  async changeStage(
    currentUser: PublicUser | null,
    id: string,
    toStatus: LeadStatus,
    options?: { lostReason?: string; note?: string },
    db?: RealEstateCrmDB
  ): Promise<void> {
    assertAuthenticated(currentUser);
    const existing = await leadsRepo.getById(id, db);
    if (!existing) throw new Error("Lead not found.");
    if (!canEditLead(currentUser, existing)) {
      throw new AuthorizationError(
        "You do not have permission to move this lead's stage."
      );
    }

    if (existing.status === toStatus) return;

    if (existing.status === "won") {
      throw new BusinessRuleError(
        "Won leads are locked to deal completion and cannot be moved manually."
      );
    }

    validateLeadTransition(toStatus, options?.lostReason);

    const now = new Date().toISOString();
    const history: LeadHistory = {
      id: newId(),
      createdAt: now,
      updatedAt: now,
      leadId: id,
      fromStatus: existing.status,
      toStatus,
      userId: currentUser.id,
      date: now,
      note:
        options?.note ||
        (toStatus === "lost" ? options?.lostReason : undefined),
    };

    await leadsRepo.update(
      id,
      {
        status: toStatus,
        lostReason: toStatus === "lost" ? options?.lostReason : undefined,
      },
      history,
      db
    );

    await auditRepo.add(
      {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        userId: currentUser.id,
        action: "update",
        entityType: "lead",
        entityId: id,
        summary: `Moved lead "${existing.title}" from ${LEAD_STATUS_LABELS[existing.status]} to ${LEAD_STATUS_LABELS[toStatus]}`,
      },
      db
    );
  },

  async assign(
    currentUser: PublicUser | null,
    id: string,
    agentId: string | undefined,
    db?: RealEstateCrmDB
  ): Promise<void> {
    assertAuthenticated(currentUser);
    if (!canAssignLead(currentUser)) {
      throw new AuthorizationError(
        "Only Admins and Sales Managers can assign leads."
      );
    }
    const existing = await leadsRepo.getById(id, db);
    if (!existing) throw new Error("Lead not found.");

    let assigneeName = "Unassigned";
    if (agentId) {
      const targetUser = await usersRepo.getById(agentId, db);
      if (
        !targetUser ||
        !targetUser.active ||
        (targetUser.role !== "agent" && targetUser.role !== "sales_manager")
      ) {
        throw new BusinessRuleError(
          "Leads can only be assigned to active Agents or Sales Managers."
        );
      }
      assigneeName = targetUser.name;
    }

    const now = new Date().toISOString();
    await leadsRepo.update(
      id,
      { assignedAgentId: agentId || undefined },
      undefined,
      db
    );

    if (agentId && agentId !== currentUser.id) {
      await notificationsRepo.create(
        {
          id: newId(),
          createdAt: now,
          updatedAt: now,
          userId: agentId,
          title: "New Lead Assigned",
          message: `You were assigned lead "${existing.title}".`,
          category: "lead",
          entityType: "lead",
          entityId: id,
          read: false,
          actionUrl: `/leads/view?id=${id}`,
        },
        db
      );
    }

    await auditRepo.add(
      {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        userId: currentUser.id,
        action: "assign",
        entityType: "lead",
        entityId: id,
        summary: `Assigned lead "${existing.title}" to ${assigneeName}`,
      },
      db
    );
  },

  async deactivate(
    currentUser: PublicUser | null,
    id: string,
    db?: RealEstateCrmDB
  ): Promise<void> {
    assertAuthenticated(currentUser);
    if (currentUser.role !== "admin") {
      throw new AuthorizationError("Only Admins can deactivate leads.");
    }
    const existing = await leadsRepo.getById(id, db);
    if (!existing) throw new Error("Lead not found.");

    const now = new Date().toISOString();
    await leadsRepo.update(id, { active: false }, undefined, db);
    await auditRepo.add(
      {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        userId: currentUser.id,
        action: "deactivate",
        entityType: "lead",
        entityId: id,
        summary: `Deactivated lead "${existing.title}"`,
      },
      db
    );
  },
};
