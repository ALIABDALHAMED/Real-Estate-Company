import type { z } from "zod";
import { tasksRepo } from "@/data/repositories/tasks.repo";
import { usersRepo } from "@/data/repositories/users.repo";
import { auditRepo } from "@/data/repositories/audit.repo";
import type { RealEstateCrmDB } from "@/data/db";
import {
  AuthorizationError,
  assertAuthenticated,
  canManageTask,
  canViewTask,
} from "@/domain/permissions";
import { taskInputSchema } from "@/domain/schemas";
import type { PublicUser, Task, TaskStatus } from "@/domain/types";
import { newId } from "@/lib/crypto";

export type TaskFormInput = z.input<typeof taskInputSchema>;

async function getSalesManagerTeamIds(
  db?: RealEstateCrmDB
): Promise<Set<string>> {
  const users = await usersRepo.listAll(db);
  return new Set(users.filter((u) => u.role !== "admin").map((u) => u.id));
}

export const tasksService = {
  async list(
    currentUser: PublicUser | null,
    db?: RealEstateCrmDB
  ): Promise<Task[]> {
    assertAuthenticated(currentUser);
    const [all, teamIds] = await Promise.all([
      tasksRepo.listAll(db),
      currentUser.role === "sales_manager"
        ? getSalesManagerTeamIds(db)
        : Promise.resolve(undefined),
    ]);
    return all.filter((t) => canViewTask(currentUser, t, teamIds));
  },

  async create(
    currentUser: PublicUser | null,
    rawInput: TaskFormInput,
    db?: RealEstateCrmDB
  ): Promise<Task> {
    assertAuthenticated(currentUser);
    const parsed = taskInputSchema.parse(rawInput);

    let assigneeId = parsed.assigneeId;
    if (currentUser.role === "agent" || currentUser.role === "support") {
      assigneeId = currentUser.id;
    } else if (currentUser.role === "sales_manager") {
      const teamIds = await getSalesManagerTeamIds(db);
      if (!teamIds.has(assigneeId)) {
        throw new AuthorizationError(
          "Sales Managers can only assign tasks to team members."
        );
      }
    }

    const now = new Date().toISOString();
    const task: Task = {
      id: newId(),
      createdAt: now,
      updatedAt: now,
      title: parsed.title,
      description: parsed.description,
      assigneeId,
      customerId: parsed.customerId || undefined,
      leadId: parsed.leadId || undefined,
      propertyId: parsed.propertyId || undefined,
      dealId: parsed.dealId || undefined,
      dueDate: new Date(parsed.dueDate).toISOString(),
      priority: parsed.priority,
      status: parsed.status,
      completedAt: parsed.status === "completed" ? now : undefined,
    };

    await tasksRepo.create(task, db);
    await auditRepo.add(
      {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        userId: currentUser.id,
        action: "create",
        entityType: "task",
        entityId: task.id,
        summary: `Created task "${task.title}"`,
      },
      db
    );
    return task;
  },

  async update(
    currentUser: PublicUser | null,
    id: string,
    rawInput: TaskFormInput,
    db?: RealEstateCrmDB
  ): Promise<void> {
    assertAuthenticated(currentUser);
    const existing = await tasksRepo.getById(id, db);
    if (!existing) throw new Error("Task not found.");

    const teamIds =
      currentUser.role === "sales_manager"
        ? await getSalesManagerTeamIds(db)
        : undefined;
    if (!canManageTask(currentUser, existing, teamIds)) {
      throw new AuthorizationError(
        "You do not have permission to edit this task."
      );
    }

    const parsed = taskInputSchema.parse(rawInput);
    let assigneeId = parsed.assigneeId;
    if (currentUser.role === "agent" || currentUser.role === "support") {
      assigneeId = existing.assigneeId;
    } else if (
      currentUser.role === "sales_manager" &&
      teamIds &&
      !teamIds.has(assigneeId)
    ) {
      throw new AuthorizationError(
        "Sales Managers can only assign tasks to team members."
      );
    }

    const now = new Date().toISOString();
    await tasksRepo.update(
      id,
      {
        title: parsed.title,
        description: parsed.description,
        assigneeId,
        customerId: parsed.customerId || undefined,
        leadId: parsed.leadId || undefined,
        propertyId: parsed.propertyId || undefined,
        dealId: parsed.dealId || undefined,
        dueDate: new Date(parsed.dueDate).toISOString(),
        priority: parsed.priority,
        status: parsed.status,
        completedAt:
          parsed.status === "completed"
            ? (existing.completedAt ?? now)
            : undefined,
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
        entityType: "task",
        entityId: id,
        summary: `Updated task "${parsed.title}"`,
      },
      db
    );
  },

  async updateStatus(
    currentUser: PublicUser | null,
    id: string,
    status: TaskStatus,
    db?: RealEstateCrmDB
  ): Promise<void> {
    assertAuthenticated(currentUser);
    const existing = await tasksRepo.getById(id, db);
    if (!existing) throw new Error("Task not found.");

    const teamIds =
      currentUser.role === "sales_manager"
        ? await getSalesManagerTeamIds(db)
        : undefined;
    if (!canManageTask(currentUser, existing, teamIds)) {
      throw new AuthorizationError(
        "You do not have permission to update this task."
      );
    }

    const now = new Date().toISOString();
    await tasksRepo.update(
      id,
      {
        status,
        completedAt: status === "completed" ? now : undefined,
      },
      db
    );
  },
};
