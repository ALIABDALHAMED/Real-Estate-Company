"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  RefreshCw,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/features/auth/auth-context";
import {
  dealsService,
  type DealDetailData,
} from "@/features/deals/deals.service";
import { transactionsService } from "@/features/transactions/transactions.service";
import { canApproveDeal } from "@/domain/permissions";
import {
  DEAL_STATUS_LABELS,
  UNFINISHED_DEAL_STATUSES,
} from "@/domain/rules";
import { formatDate, formatEGP } from "@/domain/formatters";
import type { DealStatus, Transaction } from "@/domain/types";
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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ErrorState, LoadingState } from "@/components/shared/page-state";

function DealDetailView() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id") ?? "";
  const { user } = useAuth();

  const [detail, setDetail] = useState<DealDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [closeMode, setCloseMode] = useState<"cancelled" | "lost" | null>(null);
  const [closeReason, setCloseReason] = useState("");
  const [reverseTarget, setReverseTarget] = useState<Transaction | null>(null);
  const [reverseReason, setReverseReason] = useState("");

  const load = useCallback(async () => {
    if (!user || user.role === "support") {
      setLoading(false);
      return;
    }
    if (!id) {
      setError("Missing deal ID.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await dealsService.getDetail(user, id);
      setDetail(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load deal.");
    } finally {
      setLoading(false);
    }
  }, [user, id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <LoadingState message="Loading deal details..." />;
  if (error || !detail) {
    return (
      <ErrorState
        message={error ?? "Deal not found."}
        action={
          <Button asChild variant="outline">
            <Link href="/deals">Back to Deals</Link>
          </Button>
        }
      />
    );
  }

  const { deal, customer, property, agent, lead, transactions } = detail;
  const canApprove = user ? canApproveDeal(user) : false;
  const unfinished = UNFINISHED_DEAL_STATUSES.has(deal.status);
  const reversedIds = new Set(
    transactions
      .filter((tx) => tx.isReversal && tx.reversedTransactionId)
      .map((tx) => tx.reversedTransactionId!)
  );
  const leaseExpired =
    deal.type === "rent" &&
    deal.status === "completed" &&
    property?.status === "rented" &&
    Boolean(deal.leaseEnd) &&
    new Date(deal.leaseEnd!) <= new Date();

  const transition = async (toStatus: DealStatus) => {
    if (!user) return;
    setActionError(null);
    try {
      await dealsService.transitionStatus(user, deal.id, toStatus);
      await load();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Deal update failed."
      );
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="outline" size="sm">
          <Link href="/deals">
            <ArrowLeft className="h-4 w-4" />
            All Deals
          </Link>
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          {deal.status === "open" && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => transition("negotiation")}
            >
              Move to Negotiation
            </Button>
          )}
          {(deal.status === "open" || deal.status === "negotiation") && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => transition("pending_approval")}
            >
              Submit for Approval
            </Button>
          )}
          {deal.status === "pending_approval" && canApprove && (
            <Button size="sm" onClick={() => transition("contract_signed")}>
              Approve Contract
            </Button>
          )}
          {deal.status === "contract_signed" && canApprove && (
            <Button size="sm" onClick={() => transition("completed")}>
              <CheckCircle2 className="h-4 w-4" />
              Complete Deal
            </Button>
          )}
          {unfinished && (
            <>
              <Button
                size="sm"
                variant="destructive"
                onClick={() => {
                  setCloseMode("cancelled");
                  setCloseReason("");
                }}
              >
                <XCircle className="h-4 w-4" />
                Cancel
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setCloseMode("lost");
                  setCloseReason("");
                }}
              >
                Mark Lost
              </Button>
            </>
          )}
          {leaseExpired && canApprove && (
            <Button
              size="sm"
              onClick={async () => {
                if (!user) return;
                setActionError(null);
                try {
                  await dealsService.relistPropertyFromExpiredLease(
                    user,
                    deal.id
                  );
                  await load();
                } catch (err) {
                  setActionError(
                    err instanceof Error ? err.message : "Relist failed."
                  );
                }
              }}
            >
              <RefreshCw className="h-4 w-4" />
              Relist Property (Available)
            </Button>
          )}
        </div>
      </div>

      {actionError && (
        <Alert variant="destructive">
          <AlertDescription>{actionError}</AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle className="text-xl">
                {property ? (
                  <Link
                    href={`/properties/view?id=${property.id}`}
                    className="hover:text-primary"
                  >
                    {property.title}
                  </Link>
                ) : (
                  "Deal"
                )}
              </CardTitle>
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
                · Agent: {agent?.name ?? "—"}
                {lead && (
                  <>
                    {" "}
                    · Lead:{" "}
                    <Link
                      href={`/leads/view?id=${lead.id}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {lead.title}
                    </Link>
                  </>
                )}
              </CardDescription>
            </div>
            <Badge variant="secondary" className="w-fit">
              {DEAL_STATUS_LABELS[deal.status]}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid gap-4 rounded-lg bg-muted/40 p-4 text-sm sm:grid-cols-4">
            <div>
              <span className="text-xs text-muted-foreground">
                Transaction Value
              </span>
              <div className="text-lg font-semibold">
                {formatEGP(deal.value)}
              </div>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">
                Agency Commission (Revenue)
              </span>
              <div className="text-lg font-semibold text-emerald-600">
                {formatEGP(deal.commissionAmount)} ({deal.commissionRate}%)
              </div>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">
                Expected / Actual Close
              </span>
              <div className="font-medium">
                {formatDate(deal.actualClose ?? deal.expectedClose)}
              </div>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">
                {deal.type === "rent" ? "Lease Term" : "Property Status"}
              </span>
              <div className="font-medium capitalize">
                {deal.type === "rent"
                  ? `${formatDate(deal.leaseStart)} – ${formatDate(deal.leaseEnd)}`
                  : (property?.status ?? "—")}
              </div>
            </div>
          </div>

          {deal.notes && (
            <p className="text-sm text-muted-foreground">{deal.notes}</p>
          )}
          {deal.closeReason && (
            <Alert variant="destructive">
              <AlertDescription>
                <strong>Close Reason:</strong> {deal.closeReason}
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Immutable Transaction Ledger ({transactions.length})
          </CardTitle>
          <CardDescription>
            Completed transactions cannot be edited or deleted; use a reversal to
            correct and reopen the property/lead.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {transactions.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No transactions recorded yet. Completing the deal creates the
              transaction atomically.
            </p>
          ) : (
            transactions.map((tx) => {
              const isReversed = reversedIds.has(tx.id);
              return (
                <div
                  key={tx.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 text-sm"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={
                          tx.isReversal
                            ? "destructive"
                            : isReversed
                              ? "outline"
                              : "success"
                        }
                      >
                        {tx.isReversal
                          ? "Reversal"
                          : isReversed
                            ? "Reversed"
                            : "Completed"}
                      </Badge>
                      <span className="font-semibold">
                        Value: {formatEGP(tx.value)}
                      </span>
                      <span className="text-emerald-600">
                        Commission: {formatEGP(tx.commission)}
                      </span>
                    </div>
                    <div className="mt-1 text-xs text-muted-foreground">
                      {formatDate(tx.date)}
                      {tx.reason ? ` · Reason: ${tx.reason}` : ""}
                    </div>
                  </div>

                  {canApprove && !tx.isReversal && !isReversed && (
                    <Button
                      size="sm"
                      variant="destructive"
                      onClick={() => {
                        setReverseTarget(tx);
                        setReverseReason("");
                      }}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reverse Transaction
                    </Button>
                  )}
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(closeMode)}
        onOpenChange={(open) => {
          if (!open) setCloseMode(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {closeMode === "cancelled" ? "Cancel Deal" : "Mark Deal Lost"}
            </DialogTitle>
            <DialogDescription>
              Provide a reason. Any property reservation held by this deal will
              be released.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="detail-close-reason">Reason</Label>
            <Input
              id="detail-close-reason"
              value={closeReason}
              onChange={(e) => setCloseReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCloseMode(null)}>
              Back
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                if (!user || !closeMode) return;
                try {
                  await dealsService.transitionStatus(
                    user,
                    deal.id,
                    closeMode,
                    closeReason
                  );
                  setCloseMode(null);
                  await load();
                } catch (err) {
                  setActionError(
                    err instanceof Error ? err.message : "Failed to close deal."
                  );
                  setCloseMode(null);
                }
              }}
            >
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(reverseTarget)}
        onOpenChange={(open) => {
          if (!open) setReverseTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reverse Transaction</DialogTitle>
            <DialogDescription>
              Creates a one-time reversal, cancels the deal, sets the property
              Available, and returns the linked lead to Negotiation.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="detail-rev-reason">Reversal Reason</Label>
            <Input
              id="detail-rev-reason"
              value={reverseReason}
              onChange={(e) => setReverseReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReverseTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                if (!user || !reverseTarget) return;
                try {
                  await transactionsService.reverse(
                    user,
                    reverseTarget.id,
                    reverseReason
                  );
                  setReverseTarget(null);
                  await load();
                } catch (err) {
                  setActionError(
                    err instanceof Error ? err.message : "Reversal failed."
                  );
                  setReverseTarget(null);
                }
              }}
            >
              Confirm Reversal
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default function DealViewPage() {
  return (
    <AppShell
      section="deals"
      title="Deal Details"
      subtitle="Workflow approvals, lease tracking, and transaction ledger"
    >
      <Suspense fallback={<LoadingState message="Loading deal..." />}>
        <DealDetailView />
      </Suspense>
    </AppShell>
  );
}
