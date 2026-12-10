"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Briefcase,
  Building2,
  CalendarClock,
  CheckSquare,
  Target,
  TrendingUp,
  Users,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/features/auth/auth-context";
import {
  dashboardService,
  type DashboardData,
} from "@/features/dashboard/dashboard.service";
import { dealsService } from "@/features/deals/deals.service";
import { ROLE_LABELS } from "@/domain/permissions";
import { formatDateTime, formatEGP, formatEGPCompact } from "@/domain/formatters";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ErrorState, LoadingState } from "@/components/shared/page-state";

const PIE_COLORS = ["#10b981", "#ef4444", "#2563eb", "#f59e0b", "#64748b"];

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;

    async function load() {
      if (!user) return;
      setLoading(true);
      setError(null);
      try {
        await dealsService.checkExpiredLeases(user);
        const res = await dashboardService.getDashboardData(user);
        if (active) setData(res);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load dashboard."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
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
          ? `Signed in as ${user.name} (${ROLE_LABELS[user.role]}) — live IndexedDB analytics`
          : undefined
      }
    >
      {loading ? (
        <LoadingState message="Loading agency metrics..." />
      ) : error || !data ? (
        <ErrorState message={error ?? "Unable to load dashboard."} />
      ) : (
        <div className="space-y-6">
          {/* KPI Cards */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardDescription>Available Properties</CardDescription>
                <Building2 className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold">
                  {data.kpis.availableProperties}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {data.kpis.totalProperties} active · {data.kpis.soldProperties}{" "}
                  sold · {data.kpis.rentedProperties} rented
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
                  {data.kpis.customersCount}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Active in scope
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
                  {data.kpis.newLeadsCount}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Conversion: {data.kpis.conversionRate.toFixed(1)}%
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
                      {data.kpis.activeDealsCount}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      In pipeline
                    </p>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex flex-row items-center justify-between pb-2">
                    <CardDescription>Revenue (Commission)</CardDescription>
                    <TrendingUp className="h-4 w-4 text-emerald-600" />
                  </CardHeader>
                  <CardContent>
                    <div className="text-xl font-semibold text-emerald-600">
                      {formatEGP(data.kpis.commissionRevenue)}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Net of reversals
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
                  {data.kpis.overdueTasksCount}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Calculated from due date
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Charts Grid */}
          <div className="grid gap-6 lg:grid-cols-2">
            {user?.role !== "support" && (
              <Card className="min-w-0">
                <CardHeader>
                  <CardTitle className="text-base">
                    Monthly Commission Revenue (EGP)
                  </CardTitle>
                  <CardDescription>
                    Sales vs. Rental commission net of reversals
                  </CardDescription>
                </CardHeader>
                <CardContent className="h-64">
                  {data.monthlyRevenue.length === 0 ? (
                    <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                      No recorded transactions yet.
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.monthlyRevenue}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                        <XAxis dataKey="month" fontSize={12} />
                        <YAxis
                          fontSize={12}
                          tickFormatter={(v) => formatEGPCompact(Number(v))}
                        />
                        <Tooltip
                          formatter={(val) => formatEGP(Number(val))}
                        />
                        <Bar
                          dataKey="salesCommission"
                          name="Sales Commission"
                          fill="#2563eb"
                          radius={[4, 4, 0, 0]}
                        />
                        <Bar
                          dataKey="rentalCommission"
                          name="Rental Commission"
                          fill="#10b981"
                          radius={[4, 4, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </CardContent>
              </Card>
            )}

            <Card className="min-w-0">
              <CardHeader>
                <CardTitle className="text-base">Leads Over Time</CardTitle>
                <CardDescription>Monthly lead intake in scope</CardDescription>
              </CardHeader>
              <CardContent className="h-64">
                {data.leadsOverTime.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                    No leads recorded yet.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.leadsOverTime}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="month" fontSize={12} />
                      <YAxis allowDecimals={false} fontSize={12} />
                      <Tooltip />
                      <Line
                        type="monotone"
                        dataKey="leads"
                        name="Leads"
                        stroke="#2563eb"
                        strokeWidth={2}
                        dot={{ r: 4 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader>
                <CardTitle className="text-base">
                  Lead Outcomes (Won vs. Lost)
                </CardTitle>
                <CardDescription>
                  Conversion rate: {data.kpis.conversionRate.toFixed(1)}%
                </CardDescription>
              </CardHeader>
              <CardContent className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.wonVsLost}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={45}
                      outerRadius={80}
                      label
                    >
                      {data.wonVsLost.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={PIE_COLORS[idx % PIE_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader>
                <CardTitle className="text-base">
                  Inventory by Property Type
                </CardTitle>
                <CardDescription>Active properties breakdown</CardDescription>
              </CardHeader>
              <CardContent className="h-64">
                {data.propertyTypes.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                    No active properties.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.propertyTypes}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="name" fontSize={12} />
                      <YAxis allowDecimals={false} fontSize={12} />
                      <Tooltip />
                      <Bar
                        dataKey="value"
                        name="Properties"
                        fill="#3b82f6"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>

          {user?.role !== "support" && data.agentPerformance.length > 0 && (
            <Card className="min-w-0">
              <CardHeader>
                <CardTitle className="text-base">
                  Agent Commission Performance (EGP)
                </CardTitle>
                <CardDescription>
                  Net agency commission by agent
                </CardDescription>
              </CardHeader>
              <CardContent className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.agentPerformance} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis
                      type="number"
                      fontSize={12}
                      tickFormatter={(v) => formatEGPCompact(Number(v))}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={130}
                      fontSize={12}
                    />
                    <Tooltip formatter={(val) => formatEGP(Number(val))} />
                    <Bar
                      dataKey="commission"
                      name="Commission (EGP)"
                      fill="#10b981"
                      radius={[0, 4, 4, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {/* Upcoming Follow-Ups & Recent Activity */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="min-w-0">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <CalendarClock className="h-4 w-4 text-primary" />
                  Upcoming Follow-Ups
                </CardTitle>
                <CardDescription>
                  Scheduled appointments and lead/customer follow-ups
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {data.upcomingFollowUps.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No upcoming follow-ups scheduled.
                  </p>
                ) : (
                  data.upcomingFollowUps.map((item) => (
                    <Link
                      key={item.id}
                      href={item.href}
                      className="flex items-center justify-between gap-3 rounded-lg border p-3 text-sm hover:bg-accent/40"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium">{item.title}</div>
                        <div className="text-xs text-muted-foreground">
                          {formatDateTime(item.date)}
                        </div>
                      </div>
                      <Badge variant="outline" className="shrink-0 capitalize">
                        {item.kind}
                      </Badge>
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader>
                <CardTitle className="text-base">Recent Activity</CardTitle>
                <CardDescription>
                  Audit trail stored in IndexedDB
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.recentActivity.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    No activity logged yet.
                  </p>
                ) : (
                  data.recentActivity.map((log) => (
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
          </div>
        </div>
      )}
    </AppShell>
  );
}
