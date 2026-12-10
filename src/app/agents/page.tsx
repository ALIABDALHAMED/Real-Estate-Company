"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Eye, Target, TrendingUp } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/features/auth/auth-context";
import {
  usersService,
  type AgentPerformanceSummary,
} from "@/features/users/users.service";
import { ROLE_LABELS } from "@/domain/permissions";
import { formatDate, formatEGP, getInitials } from "@/domain/formatters";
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
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/shared/page-state";

export default function AgentsPage() {
  const { user } = useAuth();
  const [summaries, setSummaries] = useState<AgentPerformanceSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || user.role === "support") {
      setLoading(false);
      return;
    }
    let active = true;
    usersService
      .listAgentPerformance(user)
      .then((res) => {
        if (active) setSummaries(res);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load agents."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  return (
    <AppShell
      section="agents"
      title="Agents"
      subtitle="Sales targets, active pipelines, and EGP commission performance"
    >
      {loading ? (
        <LoadingState message="Loading agent metrics..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : summaries.length === 0 ? (
        <EmptyState
          title="No agents found"
          description="Create Agent or Sales Manager accounts in Users to track sales targets."
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {summaries.map((item) => (
            <Card key={item.agent.id}>
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-primary/15 text-sm font-semibold text-primary">
                    {getInitials(item.agent.name)}
                  </div>
                  <div>
                    <CardTitle className="text-base">
                      {item.agent.name}
                    </CardTitle>
                    <CardDescription>
                      {ROLE_LABELS[item.agent.role]} · Joined{" "}
                      {formatDate(item.agent.employmentDate)}
                    </CardDescription>
                  </div>
                </div>
                <Badge variant={item.agent.active ? "success" : "outline"}>
                  {item.agent.active ? "Active" : "Inactive"}
                </Badge>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1 text-muted-foreground">
                      <Target className="h-3.5 w-3.5" />
                      Monthly Sales Target
                    </span>
                    <span className="font-medium">
                      {formatEGP(item.monthlyVolume)} /{" "}
                      {item.agent.monthlySalesTarget
                        ? formatEGP(item.agent.monthlySalesTarget)
                        : "Not set"}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${item.targetPercent}%` }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 rounded-lg bg-muted/40 p-3 text-xs sm:grid-cols-4">
                  <div>
                    <div className="text-muted-foreground">Listings</div>
                    <div className="mt-0.5 text-sm font-semibold">
                      {item.activePropertiesCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Open Leads</div>
                    <div className="mt-0.5 text-sm font-semibold">
                      {item.activeLeadsCount}
                    </div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Conversion</div>
                    <div className="mt-0.5 text-sm font-semibold">
                      {item.conversionRate.toFixed(0)}%
                    </div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Commission</div>
                    <div className="mt-0.5 flex items-center gap-1 text-sm font-semibold text-emerald-600">
                      <TrendingUp className="h-3.5 w-3.5" />
                      {formatEGP(item.commissionRevenue)}
                    </div>
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/agents/view?id=${item.agent.id}`}>
                      <Eye className="h-4 w-4" />
                      View Profile
                    </Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
