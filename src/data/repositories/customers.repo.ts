import { getDb, type RealEstateCrmDB } from "../db";
import { withStorageErrorHandling } from "../storage";
import type { Customer } from "@/domain/types";

export const customersRepo = {
  async listAll(db: RealEstateCrmDB = getDb()): Promise<Customer[]> {
    return db.customers.orderBy("name").toArray();
  },

  async getById(
    id: string,
    db: RealEstateCrmDB = getDb()
  ): Promise<Customer | undefined> {
    return db.customers.get(id);
  },

  async create(
    customer: Customer,
    db: RealEstateCrmDB = getDb()
  ): Promise<Customer> {
    return withStorageErrorHandling(async () => {
      await db.customers.add(customer);
      return customer;
    });
  },

  async update(
    id: string,
    changes: Partial<Customer>,
    db: RealEstateCrmDB = getDb()
  ): Promise<void> {
    return withStorageErrorHandling(async () => {
      await db.customers.update(id, {
        ...changes,
        updatedAt: new Date().toISOString(),
      });
    });
  },
};
