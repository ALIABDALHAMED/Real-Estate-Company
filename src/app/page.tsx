"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Briefcase,
  Building2,
  CheckSquare,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/features/auth/auth-context";
import { propertiesRepo } from "@/data/repositories/properties.repo";
import { customersRepo } from "@/data/repositories/customers.repo";
import { leadsRepo } from "@/data/repositories/leads.repo";
import { dealsRepo } from "@/data/repositories/deals.repo";
import { tasksRepo } from "@/data/repositories/tasks.repo";
import { transactionsRepo } from "@/data/repositories/transactions.repo";
import { auditRepo } from "@/data/repositories/audit.repo";
import {
  canViewCustomer,
  canViewDeal,
  canViewLead,
  canViewTask,
  ROLE_LABELS,
} from "@/domain/permissions";
import {
  isTaskOverdue,
  UNFINISHED_DEAL_STATUSES,
} from "@/domain/rules";
import { formatDateTime, formatEGP } from "@/domain/formatters";
import type { AuditLog } from "@/domain/types";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { LoadingState } from "@/components/shared/page-state";

interface DashboardSummary {
  totalProperties: number;
  availableProperties: number;
  soldOrRentedProperties: number;
  customersCount: number;
  newLeadsCount: number;
  activeDealsCount: number;
  commissionRevenue: number;
  overdueTasksCount: number;
  recentActivity: AuditLog[];
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;

    async function load() {
      if (!user) return;
      const [properties, customers, leads, deals, tasks, transactions, logs] =
        await Promise.all([
          propertiesRepo.listAll(),
          customersRepo.listAll(),
          leadsRepo.listAll(),
          dealsRepo.listAll(),
          tasksRepo.listAll(),
          transactionsRepo.listAll(),
          auditRepo.listRecent(8),
        ]);

      const visibleCustomers = customers.filter(
        (c) => c.active && canViewCustomer(user, c)
      );
      const visibleLeads = leads.filter(
        (l) => l.active && canViewLead(user, l)
      );
      const visibleDeals = deals.filter((d) => canViewDeal(user, d));
      const visibleDealIds = new Set(visibleDeals.map((d) => d.id));
      const visibleTasks = tasks.filter((t) => canViewTask(user, t));

      const commissionRevenue =
        user.role === "support"
          ? 0
          : transactions
              .filter((tx) => visibleDealIds.has(tx.dealId))
              .reduce((sum, tx) => sum + tx.commission, 0);

      if (!active) return;
      setSummary({
        totalProperties: properties.filter((p) => p.status !== "inactive").length,
        availableProperties: properties.filter((p) => p.status === "available")
          .length,
        soldOrRentedProperties: properties.filter(
          (p) => p.status === "sold" || p.status === "rented"
        ).length,
        customersCount: visibleCustomers.length,
        newLeadsCount: visibleLeads.filter((l) => l.status === "new").length,
        activeDealsCount: visibleDeals.filter((d) =>
          UNFINISHED_DEAL_STATUSES.has(d.status)
        ).length,
        commissionRevenue,
        overdueTasksCount: visibleTasks.filter((t) => isTaskOverdue(t)).length,
        recentActivity: logs,
      });
    }

    void load();
    return () => {
      active = false;
    };
  }, [user]);

  return (
    <AppShell
      section="dashboard"
      title="Dashboard"
      subtitle={
        user
          ? `Signed in as ${user.name} (${ROLE_LABELS[user.role]}) — live IndexedDB workspace`
          : undefined
      }
    >
      {!summary ? (
        <LoadingState message="Loading agency metrics..." />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardDescription>Available Properties</CardDescription>
                <Building2 className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold">
                  {summary.availableProperties}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {summary.totalProperties} active · {summary.soldOrRentedProperties} closed
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardDescription>Customers</CardDescription>
                <Users className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold">
                  {summary.customersCount}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Active records in scope
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardDescription>New Leads</CardDescription>
                <Target className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold">
                  {summary.newLeadsCount}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Awaiting initial outreach
                </p>
              </CardContent>
            </Card>

            {user?.role !== "support" && (
              <>
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <CardDescription>Active Deals</CardDescription>
                    <Briefcase className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-semibold">
                      {summary.activeDealsCount}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      In pipeline
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <CardDescription>Commission Revenue</CardDescription>
                    <TrendingUp className="h-4 w-4 text-emerald-600" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-xl font-semibold">
                      {formatEGP(summary.commissionRevenue)}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Recorded transactions
                    </p>
                  </CardContent>
                </Card>
              </>
            )}

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardDescription>Overdue Tasks</CardDescription>
                <CheckSquare className="h-4 w-4 text-destructive" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold text-destructive">
                  {summary.overdueTasksCount}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Calculated from due date
                </p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Recent Audit Activity</CardTitle>
                <CardDescription>
                  Persisted actions recorded in IndexedDB
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {summary.recentActivity.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No activity logged yet.
                  </p>
                ) : (
                  summary.recentActivity.map((log) => (
                    <div
                      key={log.id}
                      className="flex items-start justify-between gap-3 border-b pb-2.5 last:border-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium">{log.summary}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatDateTime(log.createdAt)}
                        </p>
                      </div>
                      <Badge variant="outline" className="shrink-0 capitalize">
                        {log.action}
                      </Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Phase 1 Foundation Active</CardTitle>
                <CardDescription>
                  IndexedDB schema, PBKDF2 demo auth, permissions, and static export are configured.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm text-muted-foreground">
                <p>
                  This workspace is seeded with fictional Egyptian real estate
                  data across Cairo, Giza, and the North Coast. Try switching
                  between Admin, Sales Manager, Agent, and Support demo accounts
                  to verify role-scoped views and permissions.
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Link
                    href="/properties"
                    className="rounded-md border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent"
                  >
                    Properties
                  </Link>
                  <Link
                    href="/customers"
                    className="rounded-md border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent"
                  >
                    Customers
                  </Link>
                  <Link
                    href="/leads"
                    className="rounded-md border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent"
                  >
                    Leads
                  </Link>
                  {user?.role === "admin" && (
                    <Link
                      href="/settings"
                      className="rounded-md border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent"
                    >
                      Settings
                    </Link>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </AppShell>
  );
}
