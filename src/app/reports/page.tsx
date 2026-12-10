"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/features/auth/auth-context";
import {
  reportsService,
  type ReportSummary,
} from "@/features/reports/reports.service";
import { buildCsvWithBom, type CsvCellValue } from "@/features/reports/csv";
import { formatEGP, formatEGPCompact } from "@/domain/formatters";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ErrorState, LoadingState } from "@/components/shared/page-state";

function downloadCsv(
  fileName: string,
  headers: string[],
  rows: CsvCellValue[][]
) {
  const csv = buildCsvWithBom(headers, rows);
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export default function ReportsPage() {
  const { user } = useAuth();
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [report, setReport] = useState<ReportSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user || user.role === "support") {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await reportsService.generate(user, {
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      });
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load reports.");
    } finally {
      setLoading(false);
    }
  }, [user, fromDate, toDate]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <AppShell
      section="reports"
      title="Reports"
      subtitle="Sales, rentals, lead sources, lost leads, and net EGP commission analytics"
      actions={
        report && (
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                downloadCsv(
                  "commission-by-month.csv",
                  [
                    "Month",
                    "Sales Commission (EGP)",
                    "Rental Commission (EGP)",
                    "Total Commission Revenue (EGP)",
                    "Transaction Value (EGP)",
                  ],
                  report.commissionByMonth.map((m) => [
                    m.month,
                    m.salesCommission,
                    m.rentalCommission,
                    m.totalCommission,
                    m.transactionValue,
                  ])
                )
              }
            >
              <Download className="h-4 w-4" />
              Monthly CSV
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                downloadCsv(
                  "commission-by-agent.csv",
                  [
                    "Agent",
                    "Net Deals",
                    "Transaction Value (EGP)",
                    "Commission Revenue (EGP)",
                  ],
                  report.commissionByAgent.map((a) => [
                    a.agentName,
                    a.netDeals,
                    a.transactionValue,
                    a.commissionRevenue,
                  ])
                )
              }
            >
              <Download className="h-4 w-4" />
              Agents CSV
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                downloadCsv(
                  "leads-and-lost-analysis.csv",
                  ["Section", "Label", "Total", "Won", "Lost"],
                  [
                    ...report.leadsBySource.map((s) => [
                      "Source",
                      s.source,
                      s.total,
                      s.won,
                      s.lost,
                    ]),
                    ...report.lostLeads.map((l) => [
                      "Lost Reason",
                      l.reason,
                      l.count,
                      0,
                      l.count,
                    ]),
                  ]
                )
              }
            >
              <Download className="h-4 w-4" />
              Leads CSV
            </Button>
          </div>
        )
      }
    >
      {loading ? (
        <LoadingState message="Generating reports..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : !report ? null : (
        <div className="space-y-6">
          {/* Date Range Filter (Local Time, End Day Inclusive) */}
          <Card>
            <CardContent className="flex flex-wrap items-end gap-4 p-4">
              <div className="space-y-1">
                <Label htmlFor="rep-from">From (local date)</Label>
                <Input
                  id="rep-from"
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="rep-to">To (inclusive)</Label>
                <Input
                  id="rep-to"
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                />
              </div>
              {(fromDate || toDate) && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setFromDate("");
                    setToDate("");
                  }}
                >
                  Clear dates
                </Button>
              )}
              <span className="ml-auto text-xs text-muted-foreground">
                Scope:{" "}
                <strong className="text-foreground">
                  {report.scope === "own_performance"
                    ? "Own Performance"
                    : report.scope === "sales_and_performance"
                      ? "Sales & Team Performance"
                      : "Full Agency"}
                </strong>
              </span>
            </CardContent>
          </Card>

          {/* Headline Totals */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>
                  Agency Revenue (Commission, Net)
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold text-emerald-600">
                  {formatEGP(report.totals.commissionRevenue)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Total Transaction Value</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold">
                  {formatEGP(report.totals.transactionValue)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Avg Time to Close</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold">
                  {report.totals.avgTimeToCloseDays.toFixed(1)} days
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardDescription>Lead Conversion Rate</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-semibold">
                  {report.totals.conversionRate.toFixed(1)}%
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Sales vs Rentals */}
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Sales Performance</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-3 gap-3 text-sm">
                <div>
                  <div className="text-xs text-muted-foreground">Net Deals</div>
                  <div className="text-lg font-semibold">
                    {report.sales.dealsCount}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">
                    Transaction Value
                  </div>
                  <div className="text-lg font-semibold">
                    {formatEGPCompact(report.sales.transactionValue)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">
                    Commission
                  </div>
                  <div className="text-lg font-semibold text-emerald-600">
                    {formatEGP(report.sales.commissionRevenue)}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Rentals Performance</CardTitle>
              </CardHeader>
              <CardContent className="grid grid-cols-3 gap-3 text-sm">
                <div>
                  <div className="text-xs text-muted-foreground">Net Leases</div>
                  <div className="text-lg font-semibold">
                    {report.rentals.dealsCount}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">
                    Contract Value
                  </div>
                  <div className="text-lg font-semibold">
                    {formatEGPCompact(report.rentals.contractValue)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">
                    Commission
                  </div>
                  <div className="text-lg font-semibold text-emerald-600">
                    {formatEGP(report.rentals.commissionRevenue)}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Charts */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="min-w-0">
              <CardHeader>
                <CardTitle className="text-base">
                  Commission by Month (EGP)
                </CardTitle>
              </CardHeader>
              <CardContent className="h-64">
                {report.commissionByMonth.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                    No transactions in selected date range.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={report.commissionByMonth}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="month" fontSize={12} />
                      <YAxis
                        fontSize={12}
                        tickFormatter={(v) => formatEGPCompact(Number(v))}
                      />
                      <Tooltip formatter={(val) => formatEGP(Number(val))} />
                      <Bar
                        dataKey="salesCommission"
                        name="Sales"
                        fill="#2563eb"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="rentalCommission"
                        name="Rentals"
                        fill="#10b981"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card className="min-w-0">
              <CardHeader>
                <CardTitle className="text-base">Leads by Source</CardTitle>
              </CardHeader>
              <CardContent className="h-64">
                {report.leadsBySource.length === 0 ? (
                  <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
                    No leads in selected date range.
                  </div>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={report.leadsBySource}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="source" fontSize={12} />
                      <YAxis allowDecimals={false} fontSize={12} />
                      <Tooltip />
                      <Bar
                        dataKey="total"
                        name="Total"
                        fill="#3b82f6"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="won"
                        name="Won"
                        fill="#10b981"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Commission by Agent & Lost Leads */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Commission by Agent
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Agent</TableHead>
                      <TableHead>Net Deals</TableHead>
                      <TableHead>Transaction Value</TableHead>
                      <TableHead>Commission</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.commissionByAgent.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={4}
                          className="text-center text-sm text-muted-foreground"
                        >
                          No agent transactions in range.
                        </TableCell>
                      </TableRow>
                    ) : (
                      report.commissionByAgent.map((a) => (
                        <TableRow key={a.agentId}>
                          <TableCell className="font-medium">
                            {a.agentName}
                          </TableCell>
                          <TableCell>{a.netDeals}</TableCell>
                          <TableCell>{formatEGP(a.transactionValue)}</TableCell>
                          <TableCell className="font-semibold text-emerald-600">
                            {formatEGP(a.commissionRevenue)}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Lost Leads Analysis</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Lost Reason</TableHead>
                      <TableHead className="text-right">Count</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {report.lostLeads.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={2}
                          className="text-center text-sm text-muted-foreground"
                        >
                          No lost leads in range.
                        </TableCell>
                      </TableRow>
                    ) : (
                      report.lostLeads.map((item) => (
                        <TableRow key={item.reason}>
                          <TableCell>{item.reason}</TableCell>
                          <TableCell className="text-right font-semibold">
                            {item.count}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </AppShell>
  );
}
