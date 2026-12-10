import type { z } from "zod";
import { dealsRepo } from "@/data/repositories/deals.repo";
import { propertiesRepo } from "@/data/repositories/properties.repo";
import { leadsRepo } from "@/data/repositories/leads.repo";
import { customersRepo } from "@/data/repositories/customers.repo";
import { usersRepo } from "@/data/repositories/users.repo";
import { transactionsRepo } from "@/data/repositories/transactions.repo";
import { notificationsRepo } from "@/data/repositories/notifications.repo";
import { auditRepo } from "@/data/repositories/audit.repo";
import type { RealEstateCrmDB } from "@/data/db";
import {
  AuthorizationError,
  assertAuthenticated,
  canApproveDeal,
  canManageDeal,
  canViewDeal,
} from "@/domain/permissions";
import {
  BusinessRuleError,
  calculateCommissionAmount,
  isRentalLeaseExpired,
  UNFINISHED_DEAL_STATUSES,
  validateDealTransition,
} from "@/domain/rules";
import { dealInputSchema } from "@/domain/schemas";
import type {
  Customer,
  Deal,
  DealStatus,
  Lead,
  Property,
  PublicUser,
  Transaction,
} from "@/domain/types";
import { newId } from "@/lib/crypto";
import { toPublicUser } from "@/features/auth/auth.service";

export type DealFormInput = z.input<typeof dealInputSchema>;

export interface DealDetailData {
  deal: Deal;
  customer: Customer | null;
  property: Property | null;
  agent: PublicUser | null;
  lead: Lead | null;
  transactions: Transaction[];
}

export const dealsService = {
  async list(
    currentUser: PublicUser | null,
    db?: RealEstateCrmDB
  ): Promise<Deal[]> {
    assertAuthenticated(currentUser);
    if (currentUser.role === "support") {
      throw new AuthorizationError("Support accounts cannot access deals.");
    }
    const all = await dealsRepo.listAll(db);
    return all.filter((d) => canViewDeal(currentUser, d));
  },

  async getDetail(
    currentUser: PublicUser | null,
    id: string,
    db?: RealEstateCrmDB
  ): Promise<DealDetailData> {
    assertAuthenticated(currentUser);
    const deal = await dealsRepo.getById(id, db);
    if (!deal) throw new Error("Deal not found.");
    if (!canViewDeal(currentUser, deal)) {
      throw new AuthorizationError("You do not have permission to view this deal.");
    }

    const [customer, property, agentUser, lead, transactions] =
      await Promise.all([
        customersRepo.getById(deal.customerId, db),
        propertiesRepo.getById(deal.propertyId, db),
        usersRepo.getById(deal.agentId, db),
        deal.leadId ? leadsRepo.getById(deal.leadId, db) : Promise.resolve(undefined),
        transactionsRepo.listByDealId(deal.id, db),
      ]);

    return {
      deal,
      customer: customer ?? null,
      property: property ?? null,
      agent: agentUser ? toPublicUser(agentUser) : null,
      lead: lead ?? null,
      transactions,
    };
  },

  async create(
    currentUser: PublicUser | null,
    rawInput: DealFormInput,
    db?: RealEstateCrmDB
  ): Promise<Deal> {
    assertAuthenticated(currentUser);
    if (!canManageDeal(currentUser)) {
      throw new AuthorizationError("Your role cannot create deals.");
    }

    const parsed = dealInputSchema.parse(rawInput);

    const property = await propertiesRepo.getById(parsed.propertyId, db);
    if (!property) throw new BusinessRuleError("Property not found.");
    if (
      property.status === "sold" ||
      property.status === "rented" ||
      property.status === "inactive"
    ) {
      throw new BusinessRuleError(
        `Cannot create a new deal for a ${property.status} property.`
      );
    }

    if (parsed.leadId) {
      const lead = await leadsRepo.getById(parsed.leadId, db);
      if (!lead) throw new BusinessRuleError("Linked lead not found.");
      if (lead.customerId !== parsed.customerId) {
        throw new BusinessRuleError(
          "A deal's linked lead must belong to the deal's customer."
        );
      }
    }

    const agentId =
      currentUser.role === "agent" ? currentUser.id : parsed.agentId;
    const now = new Date().toISOString();
    const commissionAmount = calculateCommissionAmount(
      parsed.value,
      parsed.commissionRate
    );

    const deal: Deal = {
      id: newId(),
      createdAt: now,
      updatedAt: now,
      leadId: parsed.leadId || undefined,
      customerId: parsed.customerId,
      propertyId: parsed.propertyId,
      agentId,
      type: parsed.type,
      value: parsed.value,
      commissionRate: parsed.commissionRate,
      commissionAmount,
      expectedClose: parsed.expectedClose,
      leaseStart: parsed.type === "rent" ? parsed.leaseStart : undefined,
      leaseEnd: parsed.type === "rent" ? parsed.leaseEnd : undefined,
      status: "open",
      notes: parsed.notes,
      reservedProperty: false,
    };

    await dealsRepo.create(deal, db);
    await auditRepo.add(
      {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        userId: currentUser.id,
        action: "create",
        entityType: "deal",
        entityId: deal.id,
        summary: `Created ${deal.type} deal (${deal.value} EGP)`,
      },
      db
    );
    return deal;
  },

  async update(
    currentUser: PublicUser | null,
    id: string,
    rawInput: DealFormInput,
    db?: RealEstateCrmDB
  ): Promise<void> {
    assertAuthenticated(currentUser);
    const existing = await dealsRepo.getById(id, db);
    if (!existing) throw new Error("Deal not found.");
    if (!canManageDeal(currentUser, existing)) {
      throw new AuthorizationError("You do not have permission to edit this deal.");
    }
    if (!UNFINISHED_DEAL_STATUSES.has(existing.status)) {
      throw new BusinessRuleError("Completed or closed deals cannot be edited.");
    }

    const parsed = dealInputSchema.parse(rawInput);

    if (parsed.propertyId !== existing.propertyId) {
      const property = await propertiesRepo.getById(parsed.propertyId, db);
      if (!property) throw new BusinessRuleError("Property not found.");
      if (
        property.status === "sold" ||
        property.status === "rented" ||
        property.status === "inactive"
      ) {
        throw new BusinessRuleError(
          `Cannot assign a ${property.status} property to this deal.`
        );
      }
    }

    if (parsed.leadId) {
      const lead = await leadsRepo.getById(parsed.leadId, db);
      if (!lead) throw new BusinessRuleError("Linked lead not found.");
      if (lead.customerId !== parsed.customerId) {
        throw new BusinessRuleError(
          "A deal's linked lead must belong to the deal's customer."
        );
      }
    }

    const agentId =
      currentUser.role === "agent" ? existing.agentId : parsed.agentId;
    const commissionAmount = calculateCommissionAmount(
      parsed.value,
      parsed.commissionRate
    );

    const now = new Date().toISOString();
    await dealsRepo.update(
      id,
      {
        leadId: parsed.leadId || undefined,
        customerId: parsed.customerId,
        propertyId: parsed.propertyId,
        agentId,
        type: parsed.type,
        value: parsed.value,
        commissionRate: parsed.commissionRate,
        commissionAmount,
        expectedClose: parsed.expectedClose,
        leaseStart: parsed.type === "rent" ? parsed.leaseStart : undefined,
        leaseEnd: parsed.type === "rent" ? parsed.leaseEnd : undefined,
        notes: parsed.notes,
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
        entityType: "deal",
        entityId: id,
        summary: `Updated deal terms (${parsed.value} EGP)`,
      },
      db
    );
  },

  async transitionStatus(
    currentUser: PublicUser | null,
    dealId: string,
    toStatus: DealStatus,
    closeReason?: string,
    db?: RealEstateCrmDB
  ): Promise<Transaction | null> {
    assertAuthenticated(currentUser);
    const deal = await dealsRepo.getById(dealId, db);
    if (!deal) throw new Error("Deal not found.");
    if (!canManageDeal(currentUser, deal)) {
      throw new AuthorizationError(
        "You do not have permission to update this deal."
      );
    }

    const property = await propertiesRepo.getById(deal.propertyId, db);
    if (!property) throw new Error("Linked property not found.");

    const existingDealsForProperty = await dealsRepo.listByPropertyId(
      deal.propertyId,
      db
    );

    validateDealTransition({
      deal,
      toStatus,
      canApprove: canApproveDeal(currentUser),
      existingDealsForProperty,
      property,
    });

    if (
      (toStatus === "cancelled" || toStatus === "lost") &&
      (!closeReason || closeReason.trim().length < 3)
    ) {
      throw new BusinessRuleError(
        "Please provide a short reason when cancelling or losing a deal."
      );
    }

    if (toStatus === "completed") {
      return dealsRepo.completeDealAtomic(
        { dealId, userId: currentUser.id },
        db
      );
    }

    await dealsRepo.transitionStatusWithPropertySync(
      {
        dealId,
        toStatus,
        userId: currentUser.id,
        closeReason,
      },
      db
    );

    if (toStatus === "pending_approval") {
      const allUsers = await usersRepo.listAll(db);
      const approvers = allUsers.filter(
        (u) => u.active && (u.role === "admin" || u.role === "sales_manager")
      );
      const now = new Date().toISOString();
      await Promise.all(
        approvers
          .filter((a) => a.id !== currentUser.id)
          .map((a) =>
            notificationsRepo.create(
              {
                id: newId(),
                createdAt: now,
                updatedAt: now,
                userId: a.id,
                title: "Deal Pending Approval",
                message: `${property.title} is awaiting manager approval.`,
                category: "deal",
                entityType: "deal",
                entityId: dealId,
                read: false,
                actionUrl: `/deals/view?id=${dealId}`,
              },
              db
            )
          )
      );
    }

    return null;
  },

  async checkExpiredLeases(
    currentUser: PublicUser | null,
    db?: RealEstateCrmDB
  ): Promise<number> {
    assertAuthenticated(currentUser);
    if (currentUser.role !== "admin" && currentUser.role !== "sales_manager") {
      return 0;
    }

    const [deals, properties, users] = await Promise.all([
      dealsRepo.listAll(db),
      propertiesRepo.listAll(db),
      usersRepo.listAll(db),
    ]);

    const propMap = new Map(properties.map((p) => [p.id, p]));
    const managers = users.filter(
      (u) => u.active && (u.role === "sales_manager" || u.role === "admin")
    );
    const nowDate = new Date();
    const nowIso = nowDate.toISOString();
    let prompted = 0;

    for (const deal of deals) {
      if (!isRentalLeaseExpired(deal, nowDate)) continue;
      const prop = propMap.get(deal.propertyId);
      if (!prop || prop.status !== "rented") continue;

      await Promise.all(
        managers.map((m) =>
          notificationsRepo.create(
            {
              id: newId(),
              createdAt: nowIso,
              updatedAt: nowIso,
              userId: m.id,
              title: "Rental Lease Ended — Relist Property?",
              message: `Lease ended for "${prop.title}". Review and relist as Available if ready.`,
              category: "lease_expiry",
              entityType: "deal",
              entityId: deal.id,
              read: false,
              actionUrl: `/deals/view?id=${deal.id}`,
            },
            db
          )
        )
      );

      await dealsRepo.update(deal.id, { leaseRelistPrompted: true }, db);
      prompted += 1;
    }

    return prompted;
  },

  async relistPropertyFromExpiredLease(
    currentUser: PublicUser | null,
    dealId: string,
    db?: RealEstateCrmDB
  ): Promise<void> {
    assertAuthenticated(currentUser);
    if (!canApproveDeal(currentUser)) {
      throw new AuthorizationError(
        "Only Managers and Admins can relist properties after lease expiry."
      );
    }

    const deal = await dealsRepo.getById(dealId, db);
    if (!deal || deal.type !== "rent" || deal.status !== "completed") {
      throw new BusinessRuleError("Only completed rental deals can be relisted.");
    }

    const property = await propertiesRepo.getById(deal.propertyId, db);
    if (!property) throw new Error("Property not found.");
    if (property.status !== "rented") {
      throw new BusinessRuleError(
        "Property is not currently in Rented status."
      );
    }

    const now = new Date().toISOString();
    await propertiesRepo.update(property.id, { status: "available" }, db);
    await dealsRepo.update(deal.id, { leaseRelistPrompted: true }, db);
    await auditRepo.add(
      {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        userId: currentUser.id,
        action: "update",
        entityType: "property",
        entityId: property.id,
        summary: `Relisted "${property.title}" as Available after rental lease ended.`,
      },
      db
    );
  },
};
