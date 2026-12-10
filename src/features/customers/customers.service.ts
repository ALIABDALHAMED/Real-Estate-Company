import { z } from "zod";
import { customersRepo } from "@/data/repositories/customers.repo";
import { leadsRepo } from "@/data/repositories/leads.repo";
import { dealsRepo } from "@/data/repositories/deals.repo";
import { appointmentsRepo } from "@/data/repositories/appointments.repo";
import { interactionsRepo } from "@/data/repositories/interactions.repo";
import { auditRepo } from "@/data/repositories/audit.repo";
import type { RealEstateCrmDB } from "@/data/db";
import {
  AuthorizationError,
  assertAuthenticated,
  canCreateCustomer,
  canDeactivateCustomer,
  canEditCustomerContactDetails,
  canEditCustomerFull,
  canViewAppointment,
  canViewCustomer,
  canViewCustomerInteractions,
  canViewDeal,
  canViewLead,
} from "@/domain/permissions";
import { customerInputSchema, preferredContactSchema } from "@/domain/schemas";
import type {
  Appointment,
  Customer,
  Deal,
  Interaction,
  Lead,
  PublicUser,
} from "@/domain/types";
import { newId } from "@/lib/crypto";

const supportContactSchema = z.object({
  email: z.string().trim().email("Valid email is required."),
  phone: z.string().trim().min(7, "Phone number is required."),
  altPhone: z.string().trim().optional(),
  address: z.string().trim().optional(),
  preferredContact: preferredContactSchema,
});

export type CustomerFormInput = z.input<typeof customerInputSchema>;

export interface CustomerProfileData {
  customer: Customer;
  leads: Lead[];
  deals: Deal[];
  appointments: Appointment[];
  interactions: Interaction[];
}

export const customersService = {
  async list(
    currentUser: PublicUser | null,
    db?: RealEstateCrmDB
  ): Promise<Customer[]> {
    assertAuthenticated(currentUser);
    const all = await customersRepo.listAll(db);
    return all.filter((c) => canViewCustomer(currentUser, c));
  },

  async getById(
    currentUser: PublicUser | null,
    id: string,
    db?: RealEstateCrmDB
  ): Promise<Customer> {
    assertAuthenticated(currentUser);
    const customer = await customersRepo.getById(id, db);
    if (!customer) {
      throw new Error("Customer not found.");
    }
    if (!canViewCustomer(currentUser, customer)) {
      throw new AuthorizationError(
        "You can only view customers assigned to you."
      );
    }
    return customer;
  },

  async getProfile(
    currentUser: PublicUser | null,
    id: string,
    db?: RealEstateCrmDB
  ): Promise<CustomerProfileData> {
    assertAuthenticated(currentUser);
    const customer = await this.getById(currentUser, id, db);

    const [allLeads, allDeals, allAppointments, allInteractions] =
      await Promise.all([
        leadsRepo.listAll(db),
        dealsRepo.listAll(db),
        appointmentsRepo.listAll(db),
        canViewCustomerInteractions(currentUser, customer)
          ? interactionsRepo.listByCustomerId(id, db)
          : Promise.resolve([]),
      ]);

    return {
      customer,
      leads: allLeads.filter(
        (l) => l.customerId === id && canViewLead(currentUser, l)
      ),
      deals: allDeals.filter(
        (d) => d.customerId === id && canViewDeal(currentUser, d)
      ),
      appointments: allAppointments.filter(
        (a) => a.customerId === id && canViewAppointment(currentUser, a)
      ),
      interactions: allInteractions,
    };
  },

  async create(
    currentUser: PublicUser | null,
    rawInput: CustomerFormInput,
    db?: RealEstateCrmDB
  ): Promise<Customer> {
    assertAuthenticated(currentUser);
    if (!canCreateCustomer(currentUser)) {
      throw new AuthorizationError(
        "Your role cannot create new customers."
      );
    }

    const parsed = customerInputSchema.parse(rawInput);
    const now = new Date().toISOString();
    const customer: Customer = {
      id: newId(),
      createdAt: now,
      updatedAt: now,
      ...parsed,
      assignedAgentId:
        currentUser.role === "agent"
          ? currentUser.id
          : parsed.assignedAgentId || undefined,
    };

    await customersRepo.create(customer, db);
    await auditRepo.add(
      {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        userId: currentUser.id,
        action: "create",
        entityType: "customer",
        entityId: customer.id,
        summary: `Created customer ${customer.name}`,
      },
      db
    );
    return customer;
  },

  async update(
    currentUser: PublicUser | null,
    id: string,
    rawInput: CustomerFormInput,
    db?: RealEstateCrmDB
  ): Promise<void> {
    assertAuthenticated(currentUser);
    const existing = await customersRepo.getById(id, db);
    if (!existing) {
      throw new Error("Customer not found.");
    }

    const now = new Date().toISOString();

    if (canEditCustomerFull(currentUser, existing)) {
      const parsed = customerInputSchema.parse(rawInput);
      await customersRepo.update(
        id,
        {
          ...parsed,
          assignedAgentId:
            currentUser.role === "agent"
              ? existing.assignedAgentId
              : parsed.assignedAgentId || undefined,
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
          entityType: "customer",
          entityId: id,
          summary: `Updated customer ${parsed.name}`,
        },
        db
      );
      return;
    }

    if (canEditCustomerContactDetails(currentUser, existing)) {
      const contactPatch = supportContactSchema.parse(rawInput);
      await customersRepo.update(id, contactPatch, db);
      await auditRepo.add(
        {
          id: newId(),
          createdAt: now,
          updatedAt: now,
          userId: currentUser.id,
          action: "update",
          entityType: "customer",
          entityId: id,
          summary: `Support updated contact details for ${existing.name}`,
        },
        db
      );
      return;
    }

    throw new AuthorizationError(
      "You do not have permission to edit this customer."
    );
  },

  async setActiveStatus(
    currentUser: PublicUser | null,
    id: string,
    active: boolean,
    db?: RealEstateCrmDB
  ): Promise<void> {
    assertAuthenticated(currentUser);
    if (!canDeactivateCustomer(currentUser)) {
      throw new AuthorizationError(
        "Only Admins and Sales Managers can deactivate or reactivate customers."
      );
    }
    const existing = await customersRepo.getById(id, db);
    if (!existing) {
      throw new Error("Customer not found.");
    }

    const now = new Date().toISOString();
    await customersRepo.update(id, { active }, db);
    await auditRepo.add(
      {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        userId: currentUser.id,
        action: active ? "update" : "deactivate",
        entityType: "customer",
        entityId: id,
        summary: `${active ? "Reactivated" : "Deactivated"} customer ${existing.name}`,
      },
      db
    );
  },
};
