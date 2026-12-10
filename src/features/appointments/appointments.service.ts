import type { z } from "zod";
import { appointmentsRepo } from "@/data/repositories/appointments.repo";
import { auditRepo } from "@/data/repositories/audit.repo";
import type { RealEstateCrmDB } from "@/data/db";
import {
  AuthorizationError,
  assertAuthenticated,
  canCreateAppointment,
  canManageAppointment,
  canViewAppointment,
} from "@/domain/permissions";
import { BusinessRuleError, hasAppointmentConflict } from "@/domain/rules";
import { appointmentInputSchema } from "@/domain/schemas";
import type { Appointment, AppointmentStatus, PublicUser } from "@/domain/types";
import { newId } from "@/lib/crypto";

export type AppointmentFormInput = z.input<typeof appointmentInputSchema>;

export const appointmentsService = {
  async list(
    currentUser: PublicUser | null,
    db?: RealEstateCrmDB
  ): Promise<Appointment[]> {
    assertAuthenticated(currentUser);
    const all = await appointmentsRepo.listAll(db);
    return all.filter((a) => canViewAppointment(currentUser, a));
  },

  async create(
    currentUser: PublicUser | null,
    rawInput: AppointmentFormInput,
    db?: RealEstateCrmDB
  ): Promise<Appointment> {
    assertAuthenticated(currentUser);
    if (!canCreateAppointment(currentUser)) {
      throw new AuthorizationError("Your role cannot create appointments.");
    }

    const parsed = appointmentInputSchema.parse(rawInput);

    if (
      currentUser.role === "support" &&
      parsed.type !== "call" &&
      parsed.type !== "meeting"
    ) {
      throw new AuthorizationError(
        "Support accounts can only create Call or Meeting follow-up appointments."
      );
    }

    const agentId =
      currentUser.role === "agent" ? currentUser.id : parsed.agentId;

    const now = new Date().toISOString();
    const candidate: Appointment = {
      id: newId(),
      createdAt: now,
      updatedAt: now,
      customerId: parsed.customerId,
      agentId,
      propertyId: parsed.propertyId || undefined,
      leadId: parsed.leadId || undefined,
      type: parsed.type,
      start: new Date(parsed.start).toISOString(),
      end: new Date(parsed.end).toISOString(),
      location: parsed.location,
      status: parsed.status,
      notes: parsed.notes,
    };

    const existing = await appointmentsRepo.listAll(db);
    const conflict = hasAppointmentConflict(candidate, existing);
    if (conflict.conflict) {
      throw new BusinessRuleError(
        conflict.reason ?? "Appointment conflicts with an existing booking."
      );
    }

    await appointmentsRepo.create(candidate, db);
    await auditRepo.add(
      {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        userId: currentUser.id,
        action: "create",
        entityType: "appointment",
        entityId: candidate.id,
        summary: `Scheduled ${candidate.type} appointment at ${candidate.location}`,
      },
      db
    );
    return candidate;
  },

  async update(
    currentUser: PublicUser | null,
    id: string,
    rawInput: AppointmentFormInput,
    db?: RealEstateCrmDB
  ): Promise<void> {
    assertAuthenticated(currentUser);
    const existingAppt = await appointmentsRepo.getById(id, db);
    if (!existingAppt) throw new Error("Appointment not found.");
    if (!canManageAppointment(currentUser, existingAppt)) {
      throw new AuthorizationError(
        "You do not have permission to modify this appointment."
      );
    }

    const parsed = appointmentInputSchema.parse(rawInput);
    if (
      currentUser.role === "support" &&
      parsed.type !== "call" &&
      parsed.type !== "meeting"
    ) {
      throw new AuthorizationError(
        "Support accounts can only manage Call or Meeting follow-ups."
      );
    }

    const agentId =
      currentUser.role === "agent" ? existingAppt.agentId : parsed.agentId;

    const startIso = new Date(parsed.start).toISOString();
    const endIso = new Date(parsed.end).toISOString();

    const all = await appointmentsRepo.listAll(db);
    const conflict = hasAppointmentConflict(
      {
        id,
        agentId,
        propertyId: parsed.propertyId || undefined,
        start: startIso,
        end: endIso,
        status: parsed.status,
      },
      all
    );
    if (conflict.conflict) {
      throw new BusinessRuleError(
        conflict.reason ?? "Appointment conflicts with an existing booking."
      );
    }

    const now = new Date().toISOString();
    await appointmentsRepo.update(
      id,
      {
        customerId: parsed.customerId,
        agentId,
        propertyId: parsed.propertyId || undefined,
        leadId: parsed.leadId || undefined,
        type: parsed.type,
        start: startIso,
        end: endIso,
        location: parsed.location,
        status: parsed.status,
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
        entityType: "appointment",
        entityId: id,
        summary: `Updated ${parsed.type} appointment (${parsed.status})`,
      },
      db
    );
  },

  async updateStatus(
    currentUser: PublicUser | null,
    id: string,
    status: AppointmentStatus,
    db?: RealEstateCrmDB
  ): Promise<void> {
    assertAuthenticated(currentUser);
    const existingAppt = await appointmentsRepo.getById(id, db);
    if (!existingAppt) throw new Error("Appointment not found.");
    if (!canManageAppointment(currentUser, existingAppt)) {
      throw new AuthorizationError(
        "You do not have permission to update this appointment."
      );
    }

    if (status === "scheduled" || status === "confirmed") {
      const all = await appointmentsRepo.listAll(db);
      const conflict = hasAppointmentConflict(
        {
          id: existingAppt.id,
          agentId: existingAppt.agentId,
          propertyId: existingAppt.propertyId,
          start: existingAppt.start,
          end: existingAppt.end,
          status,
        },
        all
      );
      if (conflict.conflict) {
        throw new BusinessRuleError(
          conflict.reason ?? "Reactivating appointment causes a conflict."
        );
      }
    }

    const now = new Date().toISOString();
    await appointmentsRepo.update(id, { status }, db);
    await auditRepo.add(
      {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        userId: currentUser.id,
        action: "update",
        entityType: "appointment",
        entityId: id,
        summary: `Marked appointment as ${status}`,
      },
      db
    );
  },
};
