"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Edit2,
  Eye,
  Plus,
  RotateCcw,
  Search,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/features/auth/auth-context";
import { dealsService } from "@/features/deals/deals.service";
import { transactionsService } from "@/features/transactions/transactions.service";
import { DealFormDialog } from "@/features/deals/deal-form-dialog";
import { customersRepo } from "@/data/repositories/customers.repo";
import { propertiesRepo } from "@/data/repositories/properties.repo";
import { leadsRepo } from "@/data/repositories/leads.repo";
import { usersRepo } from "@/data/repositories/users.repo";
import { toPublicUser } from "@/features/auth/auth.service";
import { canApproveDeal, canManageDeal } from "@/domain/permissions";
import {
  DEAL_STATUS_LABELS,
  UNFINISHED_DEAL_STATUSES,
} from "@/domain/rules";
import { formatDate, formatEGP } from "@/domain/formatters";
import type {
  Customer,
  Deal,
  DealStatus,
  Lead,
  Property,
  PublicUser,
  Transaction,
} from "@/domain/types";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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

const DEAL_BADGE: Record<
  DealStatus,
  "outline" | "secondary" | "warning" | "default" | "success" | "destructive"
> = {
  open: "outline",
  negotiation: "secondary",
  pending_approval: "warning",
  contract_signed: "default",
  completed: "success",
  cancelled: "destructive",
  lost: "destructive",
};

export default function DealsPage() {
  const { user } = useAuth();
  const [deals, setDeals] = useState<Deal[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [agents, setAgents] = useState<PublicUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [activeTab, setActiveTab] = useState("deals");
  const [page, setPage] = useState(1);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingDeal, setEditingDeal] = useState<Deal | null>(null);

  const [closeModal, setCloseModal] = useState<{
    deal: Deal;
    status: "cancelled" | "lost";
  } | null>(null);
  const [closeReason, setCloseReason] = useState("");
  const [closing, setClosing] = useState(false);

  const [reverseTxTarget, setReverseTxTarget] = useState<Transaction | null>(
    null
  );
  const [reverseReason, setReverseReason] = useState("");
  const [reversing, setReversing] = useState(false);

  const loadData = useCallback(async () => {
    if (!user || user.role === "support") {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await dealsService.checkExpiredLeases(user);
      const [dealList, txList, custList, propList, leadList, userList] =
        await Promise.all([
          dealsService.list(user),
          transactionsService.list(user),
          customersRepo.listAll(),
          propertiesRepo.listAll(),
          leadsRepo.listAll(),
          usersRepo.listAll(),
        ]);
      setDeals(dealList);
      setTransactions(txList);
      setCustomers(custList.filter((c) => c.active));
      setProperties(propList);
      setLeads(leadList);
      setAgents(
        userList
          .filter(
            (u) => u.active && (u.role === "agent" || u.role === "sales_manager")
          )
          .map(toPublicUser)
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load deals.");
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
  const propertyMap = useMemo(
    () => new Map(properties.map((p) => [p.id, p])),
    [properties]
  );
  const agentMap = useMemo(
    () => new Map(agents.map((a) => [a.id, a.name])),
    [agents]
  );
  const reversedIds = useMemo(
    () =>
      new Set(
        transactions
          .filter((tx) => tx.isReversal && tx.reversedTransactionId)
          .map((tx) => tx.reversedTransactionId!)
      ),
    [transactions]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return deals
      .filter((d) => {
        if (statusFilter !== "all" && d.status !== statusFilter) return false;
        if (!q) return true;
        const custName = (customerMap.get(d.customerId) ?? "").toLowerCase();
        const propTitle = (
          propertyMap.get(d.propertyId)?.title ?? ""
        ).toLowerCase();
        return custName.includes(q) || propTitle.includes(q);
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [deals, statusFilter, search, customerMap, propertyMap]);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter]);

  const paged = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const canApprove = user ? canApproveDeal(user) : false;

  const runTransition = async (deal: Deal, toStatus: DealStatus) => {
    if (!user) return;
    setActionError(null);
    if (toStatus === "cancelled" || toStatus === "lost") {
      setCloseModal({ deal, status: toStatus });
      setCloseReason("");
      return;
    }
    try {
      await dealsService.transitionStatus(user, deal.id, toStatus);
      await loadData();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Deal transition failed."
      );
    }
  };

  return (
    <AppShell
      section="deals"
      title="Deals & Transactions"
      subtitle="Sales and rental pipeline, manager approvals, and immutable ledger"
      actions={
        user &&
        canManageDeal(user) && (
          <Button
            onClick={() => {
              setEditingDeal(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            New Deal
          </Button>
        )
      }
    >
      {loading ? (
        <LoadingState message="Loading deals & transactions..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : (
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList>
            <TabsTrigger value="deals">Deals ({deals.length})</TabsTrigger>
            <TabsTrigger value="transactions">
              Transactions ({transactions.length})
            </TabsTrigger>
          </TabsList>

          {actionError && (
            <Alert variant="destructive" className="mt-4">
              <AlertDescription>{actionError}</AlertDescription>
            </Alert>
          )}

          <TabsContent value="deals" className="space-y-4">
            <Card>
              <CardContent className="grid gap-3 p-4 sm:grid-cols-2">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search property or customer..."
                    className="pl-8"
                  />
                </div>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="All stages" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All deal stages</SelectItem>
                    {(Object.keys(DEAL_STATUS_LABELS) as DealStatus[]).map(
                      (st) => (
                        <SelectItem key={st} value={st}>
                          {DEAL_STATUS_LABELS[st]}
                        </SelectItem>
                      )
                    )}
                  </SelectContent>
                </Select>
              </CardContent>
            </Card>

            {paged.length === 0 ? (
              <EmptyState
                title="No deals found"
                description="Create a deal for an available or reserved property."
              />
            ) : (
              <Card>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Property & Customer</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Value (EGP)</TableHead>
                        <TableHead>Commission</TableHead>
                        <TableHead>Stage</TableHead>
                        <TableHead>Agent</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paged.map((d) => {
                        const prop = propertyMap.get(d.propertyId);
                        const unfinished = UNFINISHED_DEAL_STATUSES.has(d.status);
                        return (
                          <TableRow key={d.id}>
                            <TableCell>
                              <Link
                                href={`/deals/view?id=${d.id}`}
                                className="font-medium text-primary hover:underline"
                              >
                                {prop?.title ?? "Property"}
                              </Link>
                              <div className="text-xs text-muted-foreground">
                                {customerMap.get(d.customerId) ?? "Customer"} ·
                                Close {formatDate(d.expectedClose)}
                              </div>
                            </TableCell>
                            <TableCell className="capitalize">
                              {d.type}
                            </TableCell>
                            <TableCell className="font-medium">
                              {formatEGP(d.value)}
                            </TableCell>
                            <TableCell className="text-xs text-emerald-600">
                              {formatEGP(d.commissionAmount)} ({d.commissionRate}
                              %)
                            </TableCell>
                            <TableCell>
                              <Badge variant={DEAL_BADGE[d.status]}>
                                {DEAL_STATUS_LABELS[d.status]}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-xs">
                              {agentMap.get(d.agentId) ?? "—"}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  asChild
                                  title="View deal"
                                >
                                  <Link href={`/deals/view?id=${d.id}`}>
                                    <Eye className="h-4 w-4" />
                                  </Link>
                                </Button>
                                {unfinished && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    title="Edit deal"
                                    onClick={() => {
                                      setEditingDeal(d);
                                      setDialogOpen(true);
                                    }}
                                  >
                                    <Edit2 className="h-4 w-4" />
                                  </Button>
                                )}
                                {d.status === "open" && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      runTransition(d, "negotiation")
                                    }
                                  >
                                    Negotiate
                                  </Button>
                                )}
                                {(d.status === "open" ||
                                  d.status === "negotiation") && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      runTransition(d, "pending_approval")
                                    }
                                  >
                                    Submit Approval
                                  </Button>
                                )}
                                {d.status === "pending_approval" && canApprove && (
                                  <Button
                                    size="sm"
                                    onClick={() =>
                                      runTransition(d, "contract_signed")
                                    }
                                  >
                                    Approve
                                  </Button>
                                )}
                                {d.status === "contract_signed" && canApprove && (
                                  <Button
                                    size="sm"
                                    onClick={() =>
                                      runTransition(d, "completed")
                                    }
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                    Complete
                                  </Button>
                                )}
                                {unfinished && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    title="Cancel deal"
                                    onClick={() =>
                                      runTransition(d, "cancelled")
                                    }
                                  >
                                    <XCircle className="h-4 w-4 text-destructive" />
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
          </TabsContent>

          <TabsContent value="transactions">
            {transactions.length === 0 ? (
              <EmptyState
                title="No transactions recorded"
                description="Completed deals atomically generate immutable transaction records here."
              />
            ) : (
              <Card>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Transaction Value</TableHead>
                        <TableHead>Agency Commission (Revenue)</TableHead>
                        <TableHead>Reason / Notes</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {transactions.map((tx) => {
                        const alreadyReversed = reversedIds.has(tx.id);
                        return (
                          <TableRow key={tx.id}>
                            <TableCell className="text-xs">
                              {formatDate(tx.date)}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant={
                                  tx.isReversal
                                    ? "destructive"
                                    : alreadyReversed
                                      ? "outline"
                                      : "success"
                                }
                              >
                                {tx.isReversal
                                  ? "Reversal"
                                  : alreadyReversed
                                    ? "Reversed"
                                    : "Completed"}
                              </Badge>
                            </TableCell>
                            <TableCell className="font-medium">
                              {formatEGP(tx.value)}
                            </TableCell>
                            <TableCell className="font-medium text-emerald-600">
                              {formatEGP(tx.commission)}
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {tx.reason || "—"}
                            </TableCell>
                            <TableCell className="text-right">
                              <div className="flex justify-end gap-1">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  asChild
                                >
                                  <Link href={`/deals/view?id=${tx.dealId}`}>
                                    Deal
                                  </Link>
                                </Button>
                                {canApprove &&
                                  !tx.isReversal &&
                                  !alreadyReversed && (
                                    <Button
                                      size="sm"
                                      variant="destructive"
                                      onClick={() => {
                                        setReverseTxTarget(tx);
                                        setReverseReason("");
                                      }}
                                    >
                                      <RotateCcw className="h-3.5 w-3.5" />
                                      Reverse
                                    </Button>
                                  )}
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            )}
          </TabsContent>
        </Tabs>
      )}

      {user && (
        <DealFormDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          currentUser={user}
          customers={customers}
          properties={properties}
          leads={leads}
          agents={agents}
          editingDeal={editingDeal}
          onSaved={loadData}
        />
      )}

      <Dialog
        open={Boolean(closeModal)}
        onOpenChange={(open) => {
          if (!open) setCloseModal(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {closeModal?.status === "cancelled"
                ? "Cancel Deal"
                : "Mark Deal Lost"}
            </DialogTitle>
            <DialogDescription>
              If this deal reserved the property, cancelling/losing it will
              release the property back to Available.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="deal-close-reason">Reason</Label>
            <Input
              id="deal-close-reason"
              value={closeReason}
              onChange={(e) => setCloseReason(e.target.value)}
              placeholder="Explain why the deal did not proceed..."
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={closing}
              onClick={() => setCloseModal(null)}
            >
              Back
            </Button>
            <Button
              variant="destructive"
              disabled={closing}
              onClick={async () => {
                if (!user || !closeModal) return;
                setClosing(true);
                setActionError(null);
                try {
                  await dealsService.transitionStatus(
                    user,
                    closeModal.deal.id,
                    closeModal.status,
                    closeReason
                  );
                  setCloseModal(null);
                  await loadData();
                } catch (err) {
                  setActionError(
                    err instanceof Error ? err.message : "Failed to close deal."
                  );
                  setCloseModal(null);
                } finally {
                  setClosing(false);
                }
              }}
            >
              {closing ? "Saving..." : "Confirm"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(reverseTxTarget)}
        onOpenChange={(open) => {
          if (!open) setReverseTxTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reverse Completed Transaction</DialogTitle>
            <DialogDescription>
              This creates a one-time reversal entry, cancels the deal, sets the
              property Available, and returns any linked lead to Negotiation.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="tx-rev-reason">Reversal Reason</Label>
            <Input
              id="tx-rev-reason"
              value={reverseReason}
              onChange={(e) => setReverseReason(e.target.value)}
              placeholder="e.g. Cheque bounced, contract voided"
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              disabled={reversing}
              onClick={() => setReverseTxTarget(null)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={reversing}
              onClick={async () => {
                if (!user || !reverseTxTarget) return;
                setReversing(true);
                setActionError(null);
                try {
                  await transactionsService.reverse(
                    user,
                    reverseTxTarget.id,
                    reverseReason
                  );
                  setReverseTxTarget(null);
                  await loadData();
                } catch (err) {
                  setActionError(
                    err instanceof Error ? err.message : "Reversal failed."
                  );
                  setReverseTxTarget(null);
                } finally {
                  setReversing(false);
                }
              }}
            >
              {reversing ? "Reversing..." : "Confirm Reversal"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
