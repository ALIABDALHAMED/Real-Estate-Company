import { getDb, type RealEstateCrmDB } from "../db";
import { withStorageErrorHandling } from "../storage";
import type { Appointment } from "@/domain/types";

export const appointmentsRepo = {
  async listAll(db: RealEstateCrmDB = getDb()): Promise<Appointment[]> {
    return db.appointments.orderBy("start").toArray();
  },

  async getById(
    id: string,
    db: RealEstateCrmDB = getDb()
  ): Promise<Appointment | undefined> {
    return db.appointments.get(id);
  },

  async create(
    appointment: Appointment,
    db: RealEstateCrmDB = getDb()
  ): Promise<Appointment> {
    return withStorageErrorHandling(async () => {
      await db.appointments.add(appointment);
      return appointment;
    });
  },

  async update(
    id: string,
    changes: Partial<Appointment>,
    db: RealEstateCrmDB = getDb()
  ): Promise<void> {
    return withStorageErrorHandling(async () => {
      await db.appointments.update(id, {
        ...changes,
        updatedAt: new Date().toISOString(),
      });
    });
  },
};
