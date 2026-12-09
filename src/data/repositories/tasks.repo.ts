import { getDb, type RealEstateCrmDB } from "../db";
import { withStorageErrorHandling } from "../storage";
import type { Task } from "@/domain/types";

export const tasksRepo = {
  async listAll(db: RealEstateCrmDB = getDb()): Promise<Task[]> {
    return db.tasks.orderBy("dueDate").toArray();
  },

  async getById(id: string, db: RealEstateCrmDB = getDb()): Promise<Task | undefined> {
    return db.tasks.get(id);
  },

  async create(task: Task, db: RealEstateCrmDB = getDb()): Promise<Task> {
    return withStorageErrorHandling(async () => {
      await db.tasks.add(task);
      return task;
    });
  },

  async update(
    id: string,
    changes: Partial<Task>,
    db: RealEstateCrmDB = getDb()
  ): Promise<void> {
    return withStorageErrorHandling(async () => {
      await db.tasks.update(id, {
        ...changes,
        updatedAt: new Date().toISOString(),
      });
    });
  },
};
