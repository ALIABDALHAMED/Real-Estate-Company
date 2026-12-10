"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/features/auth/auth-context";
import {
  usersService,
  type AgentDetailData,
} from "@/features/users/users.service";
import { ROLE_LABELS } from "@/domain/permissions";
import { formatDate, formatEGP } from "@/domain/formatters";
import { DEAL_STATUS_LABELS, LEAD_STATUS_LABELS } from "@/domain/rules";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ErrorState, LoadingState } from "@/components/shared/page-state";

function AgentDetailView() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id") ?? "";
  const { user } = useAuth();

  const [detail, setDetail] = useState<AgentDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    if (!id) {
      setError("Missing agent ID.");
      setLoading(false);
      return;
    }
    usersService
      .getAgentDetail(user, id)
      .then(setDetail)
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Failed to load agent.")
      )
      .finally(() => setLoading(false));
  }, [user, id]);

  if (loading) return <LoadingState message="Loading agent profile..." />;
  if (error || !detail) {
    return (
      <ErrorState
        message={error ?? "Agent not found."}
        action={
          <Button asChild variant="outline">
            <Link href="/agents">Back to Agents</Link>
          </Button>
        }
      />
    );
  }

  const { summary, properties, leads, deals } = detail;

  return (
    <div className="space-y-6">
      <Button asChild variant="outline" size="sm">
        <Link href="/agents">
          <ArrowLeft className="h-4 w-4" />
          All Agents
        </Link>
      </Button>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-xl">{summary.agent.name}</CardTitle>
              <CardDescription>
                {ROLE_LABELS[summary.agent.role]} · {summary.agent.email} ·{" "}
                {summary.agent.phone}
              </CardDescription>
            </div>
            <Badge variant="secondary">
              Employed {formatDate(summary.agent.employmentDate)}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-4">
          <div>
            <div className="text-xs text-muted-foreground">Monthly Target</div>
            <div className="text-lg font-semibold">
              {summary.agent.monthlySalesTarget
                ? formatEGP(summary.agent.monthlySalesTarget)
                : "—"}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">
              Transaction Volume
            </div>
            <div className="text-lg font-semibold">
              {formatEGP(summary.transactionVolume)}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">
              Commission Revenue
            </div>
            <div className="text-lg font-semibold text-emerald-600">
              {formatEGP(summary.commissionRevenue)}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">Conversion Rate</div>
            <div className="text-lg font-semibold">
              {summary.conversionRate.toFixed(1)}%
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Assigned Properties ({properties.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {properties.map((p) => (
              <Link
                key={p.id}
                href={`/properties/view?id=${p.id}`}
                className="flex items-center justify-between rounded-lg border p-2.5 hover:bg-accent/50"
              >
                <span className="line-clamp-1 font-medium">{p.title}</span>
                <Badge variant="outline" className="capitalize">
                  {p.status}
                </Badge>
              </Link>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Assigned Leads ({leads.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {leads.map((l) => (
              <div
                key={l.id}
                className="flex items-center justify-between rounded-lg border p-2.5"
              >
                <span className="line-clamp-1 font-medium">{l.title}</span>
                <Badge variant="outline">
                  {LEAD_STATUS_LABELS[l.status]}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Deals ({deals.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {deals.map((d) => (
              <div
                key={d.id}
                className="flex items-center justify-between rounded-lg border p-2.5"
              >
                <span className="font-medium">{formatEGP(d.value)}</span>
                <Badge variant="outline">
                  {DEAL_STATUS_LABELS[d.status]}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function AgentViewPage() {
  return (
    <AppShell
      section="agents"
      title="Agent Profile"
      subtitle="Targets, active inventory, leads, and deal performance"
    >
      <Suspense fallback={<LoadingState message="Loading agent..." />}>
        <AgentDetailView />
      </Suspense>
    </AppShell>
  );
}
