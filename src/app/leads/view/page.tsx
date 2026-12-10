"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Clock, User } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/features/auth/auth-context";
import {
  leadsService,
  type LeadDetailData,
} from "@/features/leads/leads.service";
import { LostReasonDialog } from "@/features/leads/lost-reason-dialog";
import { usersRepo } from "@/data/repositories/users.repo";
import { toPublicUser } from "@/features/auth/auth.service";
import { canAssignLead, canEditLead } from "@/domain/permissions";
import {
  DEAL_STATUS_LABELS,
  LEAD_STATUS_LABELS,
  MANUAL_LEAD_STAGES,
} from "@/domain/rules";
import { formatDateTime, formatEGP } from "@/domain/formatters";
import type { LeadStatus, PublicUser } from "@/domain/types";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ErrorState, LoadingState } from "@/components/shared/page-state";

function LeadDetailView() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id") ?? "";
  const { user } = useAuth();

  const [detail, setDetail] = useState<LeadDetailData | null>(null);
  const [agents, setAgents] = useState<PublicUser[]>([]);
  const [userMap, setUserMap] = useState<Map<string, string>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lostDialogOpen, setLostDialogOpen] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    if (!id) {
      setError("Missing lead ID.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [data, allUsers] = await Promise.all([
        leadsService.getDetail(user, id),
        usersRepo.listAll(),
      ]);
      setDetail(data);
      setAgents(
        allUsers
          .filter(
            (u) => u.active && (u.role === "agent" || u.role === "sales_manager")
          )
          .map(toPublicUser)
      );
      setUserMap(new Map(allUsers.map((u) => [u.id, u.name])));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load lead.");
    } finally {
      setLoading(false);
    }
  }, [user, id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <LoadingState message="Loading lead details..." />;
  if (error || !detail) {
    return (
      <ErrorState
        message={error ?? "Lead not found."}
        action={
          <Button asChild variant="outline">
            <Link href="/leads">Back to Leads</Link>
          </Button>
        }
      />
    );
  }

  const { lead, customer, assignedAgent, history, deals, appointments } = detail;
  const editable =
    Boolean(user && canEditLead(user, lead)) && lead.status !== "won";
  const assignable = Boolean(user && canAssignLead(user));

  const handleStageChange = async (next: LeadStatus) => {
    if (!user) return;
    setActionError(null);
    if (next === "lost") {
      setLostDialogOpen(true);
      return;
    }
    try {
      await leadsService.changeStage(user, lead.id, next);
      await load();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to update stage."
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Button asChild variant="outline" size="sm">
          <Link href="/leads">
            <ArrowLeft className="h-4 w-4" />
            All Leads
          </Link>
        </Button>
        <Badge
          variant={
            lead.status === "won"
              ? "success"
              : lead.status === "lost"
                ? "destructive"
                : "secondary"
          }
        >
          {LEAD_STATUS_LABELS[lead.status]}
        </Badge>
      </div>

      {actionError && (
        <Alert variant="destructive">
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle className="text-xl">{lead.title}</CardTitle>
              <CardDescription className="mt-1">
                Customer:{" "}
                {customer ? (
                  <Link
                    href={`/customers/view?id=${customer.id}`}
                    className="font-medium text-primary hover:underline"
                  >
                    {customer.name}
                  </Link>
                ) : (
                  "—"
                )}{" "}
                · Source: <span className="capitalize">{lead.source.replace("_", " ")}</span>
              </CardDescription>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {editable && (
                <Select
                  value={lead.status}
                  onValueChange={(v) => handleStageChange(v as LeadStatus)}
                >
                  <SelectTrigger className="w-48">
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
              )}

              {assignable && (
                <Select
                  value={lead.assignedAgentId ?? "__unassigned__"}
                  onValueChange={async (v) => {
                    if (!user) return;
                    setActionError(null);
                    try {
                      await leadsService.assign(
                        user,
                        lead.id,
                        v === "__unassigned__" ? undefined : v
                      );
                      await load();
                    } catch (err) {
                      setActionError(
                        err instanceof Error ? err.message : "Assign failed."
                      );
                    }
                  }}
                >
                  <SelectTrigger className="w-48">
                    <SelectValue placeholder="Assign agent" />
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
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid gap-4 rounded-lg bg-muted/40 p-4 text-sm sm:grid-cols-3 lg:grid-cols-5">
            <div>
              <span className="text-xs text-muted-foreground">Listing Type</span>
              <div className="font-medium capitalize">{lead.listingType}</div>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">Budget Range</span>
              <div className="font-medium">
                {lead.minBudget ? formatEGP(lead.minBudget) : "—"} –{" "}
                {lead.maxBudget ? formatEGP(lead.maxBudget) : "—"}
              </div>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">Location</span>
              <div className="font-medium">{lead.preferredLocation || "—"}</div>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">Bedrooms</span>
              <div className="font-medium">{lead.bedrooms ?? "—"}</div>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">Assigned Agent</span>
              <div className="font-medium">
                {assignedAgent?.name ?? "Unassigned"}
              </div>
            </div>
          </div>

          {lead.requirements && (
            <div className="text-sm text-muted-foreground">
              <strong className="text-foreground">Requirements:</strong>{" "}
              {lead.requirements}
            </div>
          )}

          {lead.lostReason && (
            <Alert variant="destructive">
              <AlertDescription>
                <strong>Lost Reason:</strong> {lead.lostReason}
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Stage History ({history.length})
            </CardTitle>
            <CardDescription>
              Every lead pipeline transition is recorded automatically.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {history.map((h) => (
              <div
                key={h.id}
                className="flex items-start justify-between gap-3 border-b pb-2.5 last:border-0 last:pb-0"
              >
                <div className="space-y-0.5 text-sm">
                  <div className="font-medium">
                    {h.fromStatus
                      ? `${LEAD_STATUS_LABELS[h.fromStatus]} → ${LEAD_STATUS_LABELS[h.toStatus]}`
                      : `Created as ${LEAD_STATUS_LABELS[h.toStatus]}`}
                  </div>
                  {h.note && (
                    <div className="text-xs text-muted-foreground">{h.note}</div>
                  )}
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <User className="h-3 w-3" />
                      {userMap.get(h.userId) ?? "System"}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {formatDateTime(h.date)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Linked Deals & Viewings</CardTitle>
            <CardDescription>
              Leads transition to Won automatically when a linked deal completes.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {user?.role !== "support" && (
              <div className="space-y-2">
                <div className="text-xs font-medium uppercase text-muted-foreground">
                  Deals ({deals.length})
                </div>
                {deals.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    No deals linked yet.
                  </p>
                ) : (
                  deals.map((d) => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between rounded-lg border p-2.5"
                    >
                      <span className="font-medium">{formatEGP(d.value)}</span>
                      <Badge variant="outline">
                        {DEAL_STATUS_LABELS[d.status]}
                      </Badge>
                    </div>
                  ))
                )}
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs font-medium uppercase text-muted-foreground">
                Appointments ({appointments.length})
              </div>
              {appointments.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No appointments linked yet.
                </p>
              ) : (
                appointments.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between rounded-lg border p-2.5"
                  >
                    <span className="capitalize">{a.type}</span>
                    <span className="text-xs text-muted-foreground">
                      {formatDateTime(a.start)}
                    </span>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <LostReasonDialog
        open={lostDialogOpen}
        onOpenChange={setLostDialogOpen}
        leadTitle={lead.title}
        onConfirm={async (reason) => {
          if (!user) return;
          await leadsService.changeStage(user, lead.id, "lost", {
            lostReason: reason,
          });
          await load();
        }}
      />
    </div>
  );
}

export default function LeadViewPage() {
  return (
    <AppShell
      section="leads"
      title="Lead Details"
      subtitle="Pipeline stage, requirements, assignment, and history"
    >
      <Suspense fallback={<LoadingState message="Loading lead..." />}>
        <LeadDetailView />
      </Suspense>
    </AppShell>
  );
}
