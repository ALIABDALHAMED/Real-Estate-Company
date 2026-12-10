"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Edit2,
  Eye,
  Kanban,
  List,
  Plus,
  Search,
  UserPlus,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/features/auth/auth-context";
import { leadsService } from "@/features/leads/leads.service";
import { LeadFormDialog } from "@/features/leads/lead-form-dialog";
import { LeadKanban } from "@/features/leads/lead-kanban";
import { LostReasonDialog } from "@/features/leads/lost-reason-dialog";
import { customersRepo } from "@/data/repositories/customers.repo";
import { usersRepo } from "@/data/repositories/users.repo";
import { toPublicUser } from "@/features/auth/auth.service";
import {
  canAssignLead,
  canCreateLead,
  canEditLead,
} from "@/domain/permissions";
import {
  LEAD_PIPELINE_ORDER,
  LEAD_STATUS_LABELS,
  MANUAL_LEAD_STAGES,
} from "@/domain/rules";
import { formatDate, formatEGPCompact } from "@/domain/formatters";
import type {
  Customer,
  Lead,
  LeadStatus,
  Priority,
  PublicUser,
} from "@/domain/types";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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

export default function LeadsPage() {
  const { user } = useAuth();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [agents, setAgents] = useState<PublicUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<"table" | "kanban">("table");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [sortBy, setSortBy] = useState<"newest" | "priority">("newest");
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<Lead | null>(null);
  const [lostTarget, setLostTarget] = useState<Lead | null>(null);
  const [assignTarget, setAssignTarget] = useState<Lead | null>(null);
  const [assignAgentId, setAssignAgentId] = useState<string>("__unassigned__");
  const [assigning, setAssigning] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [leadList, custList, userList] = await Promise.all([
        leadsService.list(user),
        customersRepo.listAll(),
        usersRepo.listAll(),
      ]);
      setLeads(leadList.filter((l) => l.active));
      setCustomers(custList.filter((c) => c.active));
      setAgents(
        userList
          .filter(
            (u) => u.active && (u.role === "agent" || u.role === "sales_manager")
          )
          .map(toPublicUser)
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load leads.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const customerMap = useMemo(
    () => new Map(customers.map((c) => [c.id, c.name])),
    [customers]
  );
  const agentMap = useMemo(
    () => new Map(agents.map((a) => [a.id, a.name])),
    [agents]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const prioWeight: Record<Priority, number> = {
      urgent: 4,
      high: 3,
      medium: 2,
      low: 1,
    };

    const list = leads.filter((l) => {
      if (statusFilter !== "all" && l.status !== statusFilter) return false;
      if (priorityFilter !== "all" && l.priority !== priorityFilter) {
        return false;
      }
      if (sourceFilter !== "all" && l.source !== sourceFilter) return false;
      if (!q) return true;
      const custName = (customerMap.get(l.customerId) ?? "").toLowerCase();
      return (
        l.title.toLowerCase().includes(q) ||
        custName.includes(q) ||
        (l.preferredLocation ?? "").toLowerCase().includes(q)
      );
    });

    return list.sort((a, b) => {
      if (sortBy === "priority") {
        return prioWeight[b.priority] - prioWeight[a.priority];
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [
    leads,
    search,
    statusFilter,
    priorityFilter,
    sourceFilter,
    sortBy,
    customerMap,
  ]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, priorityFilter, sourceFilter, sortBy]);

  const paged = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const handleMoveStage = async (lead: Lead, toStatus: LeadStatus) => {
    if (!user) return;
    setActionError(null);
    if (toStatus === "lost") {
      setLostTarget(lead);
      return;
    }
    try {
      await leadsService.changeStage(user, lead.id, toStatus);
      await loadData();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not change lead stage."
      );
    }
  };

  const handleConfirmAssign = async () => {
    if (!user || !assignTarget) return;
    setAssigning(true);
    setActionError(null);
    try {
      await leadsService.assign(
        user,
        assignTarget.id,
        assignAgentId === "__unassigned__" ? undefined : assignAgentId
      );
      setAssignTarget(null);
      await loadData();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to assign lead."
      );
      setAssignTarget(null);
    } finally {
      setAssigning(false);
    }
  };

  return (
    <AppShell
      section="leads"
      title="Leads"
      subtitle="Pipeline stages, assignment, and follow-up tracking"
      actions={
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border bg-card p-0.5">
            <Button
              variant={viewMode === "table" ? "default" : "ghost"}
              size="sm"
              onClick={() => setViewMode("table")}
            >
              <List className="h-4 w-4" />
              Table
            </Button>
            <Button
              variant={viewMode === "kanban" ? "default" : "ghost"}
              size="sm"
              onClick={() => setViewMode("kanban")}
            >
              <Kanban className="h-4 w-4" />
              Kanban
            </Button>
          </div>
          {user && canCreateLead(user) && (
            <Button
              onClick={() => {
                setEditingLead(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Add Lead
            </Button>
          )}
        </div>
      }
    >
      {loading ? (
        <LoadingState message="Loading leads..." />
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
            <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search title, customer, location..."
                  className="pl-8"
                />
              </div>

              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="Stage" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All stages</SelectItem>
                  {LEAD_PIPELINE_ORDER.map((s) => (
                    <SelectItem key={s} value={s}>
                      {LEAD_STATUS_LABELS[s]}
                    </SelectItem>
                  ))}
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

              <Select value={sourceFilter} onValueChange={setSourceFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="Source" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All sources</SelectItem>
                  <SelectItem value="website">Website</SelectItem>
                  <SelectItem value="facebook">Facebook</SelectItem>
                  <SelectItem value="instagram">Instagram</SelectItem>
                  <SelectItem value="whatsapp">WhatsApp</SelectItem>
                  <SelectItem value="phone">Phone</SelectItem>
                  <SelectItem value="walk_in">Walk-in</SelectItem>
                  <SelectItem value="referral">Referral</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={sortBy}
                onValueChange={(v) => setSortBy(v as "newest" | "priority")}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Sort: Newest</SelectItem>
                  <SelectItem value="priority">Sort: Priority</SelectItem>
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          {viewMode === "kanban" ? (
            user && (
              <LeadKanban
                leads={filtered}
                currentUser={user}
                customerMap={customerMap}
                agentMap={agentMap}
                onMoveStage={handleMoveStage}
                onOpenAssign={(lead) => {
                  setAssignTarget(lead);
                  setAssignAgentId(lead.assignedAgentId ?? "__unassigned__");
                }}
              />
            )
          ) : paged.length === 0 ? (
            <EmptyState
              title="No matching leads"
              description="Adjust your filters or add a new lead."
            />
          ) : (
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Lead</TableHead>
                      <TableHead>Customer</TableHead>
                      <TableHead>Budget</TableHead>
                      <TableHead>Priority</TableHead>
                      <TableHead>Stage</TableHead>
                      <TableHead>Assigned Agent</TableHead>
                      <TableHead>Follow-Up</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paged.map((l) => {
                      const editable =
                        user && canEditLead(user, l) && l.status !== "won";
                      const assignable = user && canAssignLead(user);
                      return (
                        <TableRow key={l.id}>
                          <TableCell>
                            <Link
                              href={`/leads/view?id=${l.id}`}
                              className="font-medium text-primary hover:underline"
                            >
                              {l.title}
                            </Link>
                            <div className="text-xs text-muted-foreground capitalize">
                              {l.listingType} · {l.source.replace("_", " ")}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs">
                            <Link
                              href={`/customers/view?id=${l.customerId}`}
                              className="hover:underline"
                            >
                              {customerMap.get(l.customerId) ?? "—"}
                            </Link>
                          </TableCell>
                          <TableCell className="text-xs">
                            {l.maxBudget
                              ? `${l.minBudget ? formatEGPCompact(l.minBudget) : "0"} – ${formatEGPCompact(l.maxBudget)}`
                              : "—"}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={PRIORITY_BADGE[l.priority]}
                              className="capitalize"
                            >
                              {l.priority}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {editable ? (
                              <Select
                                value={l.status}
                                onValueChange={(v) =>
                                  handleMoveStage(l, v as LeadStatus)
                                }
                              >
                                <SelectTrigger className="h-8 w-40 text-xs">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {MANUAL_LEAD_STAGES.map((st) => (
                                    <SelectItem key={st} value={st}>
                                      {LEAD_STATUS_LABELS[st]}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            ) : (
                              <Badge
                                variant={
                                  l.status === "won"
                                    ? "success"
                                    : l.status === "lost"
                                      ? "destructive"
                                      : "outline"
                                }
                              >
                                {LEAD_STATUS_LABELS[l.status]}
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-xs">
                            {l.assignedAgentId
                              ? agentMap.get(l.assignedAgentId) ?? "—"
                              : "Unassigned"}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {formatDate(l.nextFollowUp)}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                asChild
                                title="View lead"
                              >
                                <Link href={`/leads/view?id=${l.id}`}>
                                  <Eye className="h-4 w-4" />
                                </Link>
                              </Button>
                              {assignable && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  title="Assign agent"
                                  onClick={() => {
                                    setAssignTarget(l);
                                    setAssignAgentId(
                                      l.assignedAgentId ?? "__unassigned__"
                                    );
                                  }}
                                >
                                  <UserPlus className="h-4 w-4" />
                                </Button>
                              )}
                              {editable && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  title="Edit lead"
                                  onClick={() => {
                                    setEditingLead(l);
                                    setFormOpen(true);
                                  }}
                                >
                                  <Edit2 className="h-4 w-4" />
                                </Button>
                              )}
                            </div>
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
        <LeadFormDialog
          open={formOpen}
          onOpenChange={setFormOpen}
          currentUser={user}
          customers={customers}
          agents={agents}
          editingLead={editingLead}
          onSaved={loadData}
        />
      )}

      <LostReasonDialog
        open={Boolean(lostTarget)}
        onOpenChange={(open) => {
          if (!open) setLostTarget(null);
        }}
        leadTitle={lostTarget?.title ?? ""}
        onConfirm={async (reason) => {
          if (!user || !lostTarget) return;
          await leadsService.changeStage(user, lostTarget.id, "lost", {
            lostReason: reason,
          });
          setLostTarget(null);
          await loadData();
        }}
      />

      <Dialog
        open={Boolean(assignTarget)}
        onOpenChange={(open) => {
          if (!open) setAssignTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Assign Lead</DialogTitle>
            <DialogDescription>
              Select an agent or manager for &ldquo;{assignTarget?.title}&rdquo;.
            </DialogDescription>
          </DialogHeader>
          <Select value={assignAgentId} onValueChange={setAssignAgentId}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__unassigned__">Unassigned</SelectItem>
              {agents.map((a) => (
                <SelectItem key={a.id} value={a.id}>
                  {a.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={assigning}
              onClick={() => setAssignTarget(null)}
            >
              Cancel
            </Button>
            <Button disabled={assigning} onClick={handleConfirmAssign}>
              {assigning ? "Assigning..." : "Save Assignment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
