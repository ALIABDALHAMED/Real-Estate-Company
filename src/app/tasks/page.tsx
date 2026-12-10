"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Edit2, Plus, Search } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/features/auth/auth-context";
import { tasksService } from "@/features/tasks/tasks.service";
import { TaskFormDialog } from "@/features/tasks/task-form-dialog";
import { customersRepo } from "@/data/repositories/customers.repo";
import { propertiesRepo } from "@/data/repositories/properties.repo";
import { usersRepo } from "@/data/repositories/users.repo";
import { toPublicUser } from "@/features/auth/auth.service";
import { isTaskOverdue } from "@/domain/rules";
import { formatDateTime } from "@/domain/formatters";
import type {
  Customer,
  Priority,
  Property,
  PublicUser,
  Task,
  TaskStatus,
} from "@/domain/types";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/shared/page-state";
import { Pagination } from "@/components/shared/pagination";

const PAGE_SIZE = 8;

const PRIORITY_BADGE: Record<
  Priority,
  "outline" | "secondary" | "warning" | "destructive"
> = {
  low: "outline",
  medium: "secondary",
  high: "warning",
  urgent: "destructive",
};

export default function TasksPage() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [staff, setStaff] = useState<PublicUser[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [page, setPage] = useState(1);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [taskList, userList, custList, propList] = await Promise.all([
        tasksService.list(user),
        usersRepo.listAll(),
        customersRepo.listAll(),
        propertiesRepo.listAll(),
      ]);
      setTasks(taskList);
      const assignableUsers = userList
        .filter((u) => {
          if (!u.active) return false;
          if (user.role === "sales_manager") return u.role !== "admin";
          return true;
        })
        .map(toPublicUser);
      setStaff(assignableUsers);
      setCustomers(custList.filter((c) => c.active));
      setProperties(propList.filter((p) => p.status !== "inactive"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load tasks.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const staffMap = useMemo(
    () => new Map(staff.map((s) => [s.id, s.name])),
    [staff]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((t) => {
      const overdue = isTaskOverdue(t);
      if (statusFilter === "overdue" && !overdue) return false;
      if (
        statusFilter !== "all" &&
        statusFilter !== "overdue" &&
        t.status !== statusFilter
      ) {
        return false;
      }
      if (priorityFilter !== "all" && t.priority !== priorityFilter) {
        return false;
      }
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
      );
    });
  }, [tasks, search, statusFilter, priorityFilter]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, priorityFilter]);

  const paged = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  return (
    <AppShell
      section="tasks"
      title="Tasks"
      subtitle="Follow-ups and action items with dynamic overdue calculation"
      actions={
        <Button
          onClick={() => {
            setEditingTask(null);
            setDialogOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          Add Task
        </Button>
      }
    >
      {loading ? (
        <LoadingState message="Loading tasks..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : (
        <div className="space-y-4">
          {actionError && (
            <Alert variant="destructive">
              <AlertDescription>{actionError}</AlertDescription>
            </Alert>
          )}

          <Card>
            <CardContent className="grid gap-3 p-4 sm:grid-cols-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search task title or description..."
                  className="pl-8"
                />
              </div>

              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="overdue">Overdue (computed)</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="in_progress">In Progress</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                </SelectContent>
              </Select>

              <Select value={priorityFilter} onValueChange={setPriorityFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="Priority" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All priorities</SelectItem>
                  <SelectItem value="urgent">Urgent</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="low">Low</SelectItem>
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          {paged.length === 0 ? (
            <EmptyState
              title="No matching tasks"
              description="Create a task or clear your filters."
            />
          ) : (
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Task</TableHead>
                      <TableHead>Assignee</TableHead>
                      <TableHead>Priority</TableHead>
                      <TableHead>Due Date</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paged.map((t) => {
                      const overdue = isTaskOverdue(t);
                      return (
                        <TableRow key={t.id}>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <span className="font-medium">{t.title}</span>
                              {overdue && (
                                <Badge variant="destructive" className="gap-1">
                                  <AlertCircle className="h-3 w-3" />
                                  Overdue
                                </Badge>
                              )}
                            </div>
                            {t.description && (
                              <div className="line-clamp-1 text-xs text-muted-foreground">
                                {t.description}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="text-xs">
                            {staffMap.get(t.assigneeId) ?? "Staff"}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={PRIORITY_BADGE[t.priority]}
                              className="capitalize"
                            >
                              {t.priority}
                            </Badge>
                          </TableCell>
                          <TableCell
                            className={`text-xs ${overdue ? "font-medium text-destructive" : "text-muted-foreground"}`}
                          >
                            {formatDateTime(t.dueDate)}
                          </TableCell>
                          <TableCell>
                            <Select
                              value={t.status}
                              onValueChange={async (v) => {
                                if (!user) return;
                                setActionError(null);
                                try {
                                  await tasksService.updateStatus(
                                    user,
                                    t.id,
                                    v as TaskStatus
                                  );
                                  await loadData();
                                } catch (err) {
                                  setActionError(
                                    err instanceof Error
                                      ? err.message
                                      : "Failed to update task."
                                  );
                                }
                              }}
                            >
                              <SelectTrigger className="h-8 w-36 text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="pending">Pending</SelectItem>
                                <SelectItem value="in_progress">
                                  In Progress
                                </SelectItem>
                                <SelectItem value="completed">
                                  Completed
                                </SelectItem>
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Edit task"
                              onClick={() => {
                                setEditingTask(t);
                                setDialogOpen(true);
                              }}
                            >
                              <Edit2 className="h-4 w-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
                <div className="px-4 pb-4">
                  <Pagination
                    page={page}
                    pageSize={PAGE_SIZE}
                    totalItems={filtered.length}
                    onPageChange={setPage}
                  />
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {user && (
        <TaskFormDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          currentUser={user}
          staff={staff}
          customers={customers}
          properties={properties}
          editingTask={editingTask}
          onSaved={loadData}
        />
      )}
    </AppShell>
  );
}
