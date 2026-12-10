"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowRightLeft, Lock, MoreHorizontal, UserPlus } from "lucide-react";
import {
  LEAD_PIPELINE_ORDER,
  LEAD_STATUS_LABELS,
  MANUAL_LEAD_STAGES,
} from "@/domain/rules";
import { canAssignLead, canEditLead } from "@/domain/permissions";
import { formatEGPCompact } from "@/domain/formatters";
import type { Lead, LeadStatus, Priority, PublicUser } from "@/domain/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

const PRIORITY_BADGE: Record<
  Priority,
  "outline" | "secondary" | "warning" | "destructive"
> = {
  low: "outline",
  medium: "secondary",
  high: "warning",
  urgent: "destructive",
};

export function LeadKanban({
  leads,
  currentUser,
  customerMap,
  agentMap,
  onMoveStage,
  onOpenAssign,
}: {
  leads: Lead[];
  currentUser: PublicUser;
  customerMap: Map<string, string>;
  agentMap: Map<string, string>;
  onMoveStage: (lead: Lead, toStatus: LeadStatus) => void;
  onOpenAssign: (lead: Lead) => void;
}) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<LeadStatus | null>(null);

  const canAssign = canAssignLead(currentUser);

  return (
    <div className="flex gap-4 overflow-x-auto pb-4">
      {LEAD_PIPELINE_ORDER.map((stage) => {
        const colLeads = leads.filter((l) => l.status === stage);
        const isWonCol = stage === "won";
        const isOver = dragOverCol === stage;

        return (
          <div
            key={stage}
            onDragOver={(e) => {
              if (isWonCol) return;
              e.preventDefault();
              setDragOverCol(stage);
            }}
            onDragLeave={() => {
              if (dragOverCol === stage) setDragOverCol(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setDragOverCol(null);
              if (isWonCol) return;
              const leadId = e.dataTransfer.getData("text/plain") || draggingId;
              setDraggingId(null);
              if (!leadId) return;
              const targetLead = leads.find((l) => l.id === leadId);
              if (targetLead && targetLead.status !== stage) {
                onMoveStage(targetLead, stage);
              }
            }}
            className={cn(
              "flex w-72 shrink-0 flex-col rounded-xl border bg-muted/40 p-3 transition-colors",
              isOver && !isWonCol && "border-primary bg-accent/40",
              isWonCol && "border-emerald-500/30 bg-emerald-50/30 dark:bg-emerald-950/10"
            )}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold uppercase tracking-wide">
                  {LEAD_STATUS_LABELS[stage]}
                </span>
                {isWonCol && (
                  <span
                    title="Won only through Deal completion"
                    className="inline-flex items-center text-emerald-700 dark:text-emerald-400"
                  >
                    <Lock className="h-3 w-3" />
                  </span>
                )}
              </div>
              <Badge variant="secondary">{colLeads.length}</Badge>
            </div>

            {isWonCol && (
              <p className="mb-2 text-[11px] text-muted-foreground">
                Drop disabled — leads become Won via Deal completion.
              </p>
            )}

            <div className="space-y-2.5">
              {colLeads.length === 0 ? (
                <div className="rounded-lg border border-dashed py-6 text-center text-xs text-muted-foreground">
                  No leads
                </div>
              ) : (
                colLeads.map((lead) => {
                  const editable =
                    canEditLead(currentUser, lead) && lead.status !== "won";
                  return (
                    <div
                      key={lead.id}
                      draggable={editable}
                      onDragStart={(e) => {
                        if (!editable) return;
                        setDraggingId(lead.id);
                        e.dataTransfer.setData("text/plain", lead.id);
                      }}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDragOverCol(null);
                      }}
                      className={cn(
                        "rounded-lg border bg-card p-3 shadow-xs transition-shadow hover:shadow-sm",
                        editable && "cursor-grab active:cursor-grabbing",
                        draggingId === lead.id && "opacity-60"
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/leads/view?id=${lead.id}`}
                          className="line-clamp-2 text-sm font-medium hover:text-primary"
                        >
                          {lead.title}
                        </Link>

                        {(editable || canAssign) && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-7 w-7 shrink-0"
                                aria-label={`Actions for ${lead.title}`}
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                              {editable && (
                                <>
                                  <DropdownMenuLabel className="flex items-center gap-1.5">
                                    <ArrowRightLeft className="h-3.5 w-3.5" />
                                    Move stage
                                  </DropdownMenuLabel>
                                  {MANUAL_LEAD_STAGES.filter(
                                    (s) => s !== lead.status
                                  ).map((targetStage) => (
                                    <DropdownMenuItem
                                      key={targetStage}
                                      onClick={() =>
                                        onMoveStage(lead, targetStage)
                                      }
                                    >
                                      {LEAD_STATUS_LABELS[targetStage]}
                                    </DropdownMenuItem>
                                  ))}
                                </>
                              )}
                              {editable && canAssign && (
                                <DropdownMenuSeparator />
                              )}
                              {canAssign && (
                                <DropdownMenuItem
                                  onClick={() => onOpenAssign(lead)}
                                >
                                  <UserPlus className="h-3.5 w-3.5" />
                                  Assign agent
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>

                      <div className="mt-1.5 text-xs text-muted-foreground">
                        {customerMap.get(lead.customerId) ?? "Customer"}
                      </div>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
                        <Badge
                          variant={PRIORITY_BADGE[lead.priority]}
                          className="capitalize"
                        >
                          {lead.priority}
                        </Badge>
                        {lead.maxBudget && (
                          <span className="text-[11px] font-medium text-muted-foreground">
                            ≤ {formatEGPCompact(lead.maxBudget)}
                          </span>
                        )}
                      </div>

                      <div className="mt-2 text-[11px] text-muted-foreground">
                        Agent:{" "}
                        {lead.assignedAgentId
                          ? agentMap.get(lead.assignedAgentId) ?? "—"
                          : "Unassigned"}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
