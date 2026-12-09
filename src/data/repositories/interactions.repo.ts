import { getDb, type RealEstateCrmDB } from "../db";
import { withStorageErrorHandling } from "../storage";
import type { Interaction } from "@/domain/types";

export const interactionsRepo = {
  async listAll(db: RealEstateCrmDB = getDb()): Promise<Interaction[]> {
    return db.interactions.orderBy("date").reverse().toArray();
  },

  async listByCustomerId(
    customerId: string,
    db: RealEstateCrmDB = getDb()
  ): Promise<Interaction[]> {
    return db.interactions
      .where("customerId")
      .equals(customerId)
      .reverse()
      .sortBy("date");
  },

  async create(
    interaction: Interaction,
    db: RealEstateCrmDB = getDb()
  ): Promise<Interaction> {
    return withStorageErrorHandling(async () => {
      await db.interactions.add(interaction);
      return interaction;
    });
  },
};
