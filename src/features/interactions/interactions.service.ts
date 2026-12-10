import { z } from "zod";
import { interactionsRepo } from "@/data/repositories/interactions.repo";
import { customersRepo } from "@/data/repositories/customers.repo";
import { auditRepo } from "@/data/repositories/audit.repo";
import type { RealEstateCrmDB } from "@/data/db";
import {
  AuthorizationError,
  assertAuthenticated,
  canCreateInteraction,
  canViewCustomerInteractions,
} from "@/domain/permissions";
import { interactionTypeSchema } from "@/domain/schemas";
import type { Interaction, PublicUser } from "@/domain/types";
import { newId } from "@/lib/crypto";

export const interactionInputSchema = z.object({
  customerId: z.string().min(1, "Customer is required."),
  type: interactionTypeSchema,
  date: z.string().min(1, "Date is required."),
  description: z.string().trim().min(3, "Description is required."),
  outcome: z.string().trim().min(2, "Outcome is required."),
  nextFollowUp: z.string().optional(),
});

export type InteractionFormInput = z.input<typeof interactionInputSchema>;

export const interactionsService = {
  async listByCustomer(
    currentUser: PublicUser | null,
    customerId: string,
    db?: RealEstateCrmDB
  ): Promise<Interaction[]> {
    assertAuthenticated(currentUser);
    const customer = await customersRepo.getById(customerId, db);
    if (!customer) throw new Error("Customer not found.");
    if (!canViewCustomerInteractions(currentUser, customer)) {
      throw new AuthorizationError(
        "You can only view interactions for your assigned customers."
      );
    }
    return interactionsRepo.listByCustomerId(customerId, db);
  },

  async listAll(
    currentUser: PublicUser | null,
    db?: RealEstateCrmDB
  ): Promise<Interaction[]> {
    assertAuthenticated(currentUser);
    const [allInteractions, allCustomers] = await Promise.all([
      interactionsRepo.listAll(db),
      customersRepo.listAll(db),
    ]);
    const custMap = new Map(allCustomers.map((c) => [c.id, c]));
    return allInteractions.filter((item) => {
      const cust = custMap.get(item.customerId);
      return cust ? canViewCustomerInteractions(currentUser, cust) : false;
    });
  },

  async create(
    currentUser: PublicUser | null,
    rawInput: InteractionFormInput,
    db?: RealEstateCrmDB
  ): Promise<Interaction> {
    assertAuthenticated(currentUser);
    const parsed = interactionInputSchema.parse(rawInput);

    const customer = await customersRepo.getById(parsed.customerId, db);
    if (!customer) throw new Error("Customer not found.");

    if (!canCreateInteraction(currentUser, customer)) {
      throw new AuthorizationError(
        "You do not have permission to log interactions for this customer."
      );
    }

    const now = new Date().toISOString();
    const interaction: Interaction = {
      id: newId(),
      createdAt: now,
      updatedAt: now,
      customerId: parsed.customerId,
      userId: currentUser.id,
      type: parsed.type,
      date: new Date(parsed.date).toISOString(),
      description: parsed.description,
      outcome: parsed.outcome,
      nextFollowUp: parsed.nextFollowUp
        ? new Date(parsed.nextFollowUp).toISOString()
        : undefined,
    };

    await interactionsRepo.create(interaction, db);
    await auditRepo.add(
      {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        userId: currentUser.id,
        action: "create",
        entityType: "interaction",
        entityId: interaction.id,
        summary: `Logged ${interaction.type} for customer ${customer.name}`,
      },
      db
    );
    return interaction;
  },
};
