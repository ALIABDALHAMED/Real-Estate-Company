"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { dealInputSchema } from "@/domain/schemas";
import { calculateCommissionAmount } from "@/domain/rules";
import { formatEGP } from "@/domain/formatters";
import type {
  Customer,
  Deal,
  Lead,
  ListingType,
  Property,
  PublicUser,
} from "@/domain/types";
import { dealsService, type DealFormInput } from "./deals.service";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function DealFormDialog({
  open,
  onOpenChange,
  currentUser,
  customers,
  properties,
  leads,
  agents,
  editingDeal,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentUser: PublicUser;
  customers: Customer[];
  properties: Property[];
  leads: Lead[];
  agents: PublicUser[];
  editingDeal: Deal | null;
  onSaved: () => Promise<void> | void;
}) {
  const [error, setError] = useState<string | null>(null);

  const eligibleProperties = useMemo(
    () =>
      properties.filter(
        (p) =>
          (p.status === "available" || p.status === "reserved") ||
          p.id === editingDeal?.propertyId
      ),
    [properties, editingDeal?.propertyId]
  );

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<DealFormInput>({
    resolver: zodResolver(dealInputSchema),
    defaultValues: {
      customerId: customers[0]?.id ?? "",
      propertyId: eligibleProperties[0]?.id ?? "",
      leadId: "",
      agentId:
        currentUser.role === "agent"
          ? currentUser.id
          : (agents[0]?.id ?? ""),
      type: "sale",
      value: 1_000_000,
      commissionRate: 2.5,
      expectedClose: new Date().toISOString().slice(0, 10),
      notes: "",
    },
  });

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingDeal) {
      reset({
        customerId: editingDeal.customerId,
        propertyId: editingDeal.propertyId,
        leadId: editingDeal.leadId ?? "",
        agentId: editingDeal.agentId,
        type: editingDeal.type,
        value: editingDeal.value,
        commissionRate: editingDeal.commissionRate,
        expectedClose: editingDeal.expectedClose.slice(0, 10),
        leaseStart: editingDeal.leaseStart?.slice(0, 10) ?? "",
        leaseEnd: editingDeal.leaseEnd?.slice(0, 10) ?? "",
        notes: editingDeal.notes,
      });
    } else {
      const firstProp = eligibleProperties[0];
      const nextMonth = new Date();
      nextMonth.setDate(nextMonth.getDate() + 14);
      reset({
        customerId: customers[0]?.id ?? "",
        propertyId: firstProp?.id ?? "",
        leadId: "",
        agentId:
          currentUser.role === "agent"
            ? currentUser.id
            : (agents[0]?.id ?? ""),
        type: firstProp?.listingType ?? "sale",
        value: firstProp?.price ?? 1_000_000,
        commissionRate: firstProp?.listingType === "rent" ? 8.33 : 2.5,
        expectedClose: nextMonth.toISOString().slice(0, 10),
        leaseStart: "",
        leaseEnd: "",
        notes: "",
      });
    }
  }, [open, editingDeal, customers, eligibleProperties, agents, currentUser.id, currentUser.role, reset]);

  const customerId = watch("customerId");
  const propertyId = watch("propertyId");
  const leadId = watch("leadId") ?? "";
  const agentId = watch("agentId");
  const dealType = watch("type");
  const value = watch("value") || 0;
  const commissionRate = watch("commissionRate") || 0;

  // Enforce UI filter: only leads belonging to the selected customer
  const customerLeads = useMemo(
    () => leads.filter((l) => l.customerId === customerId && l.active),
    [leads, customerId]
  );

  const computedCommission = calculateCommissionAmount(value, commissionRate);

  const onSubmit = async (values: DealFormInput) => {
    setError(null);
    try {
      if (editingDeal) {
        await dealsService.update(currentUser, editingDeal.id, values);
      } else {
        await dealsService.create(currentUser, values);
      }
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save deal.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editingDeal ? "Edit Deal" : "Create Deal"}</DialogTitle>
          <DialogDescription>
            Sold and rented properties cannot accept new deals. Rentals require
            lease dates.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Customer</Label>
              <Select
                value={customerId}
                onValueChange={(v) => {
                  setValue("customerId", v, { shouldValidate: true });
                  setValue("leadId", "");
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select customer" />
                </SelectTrigger>
                <SelectContent>
                  {customers.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.customerId && (
                <p className="text-xs text-destructive">
                  {errors.customerId.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Linked Lead (customer-scoped)</Label>
              <Select
                value={leadId || "__none__"}
                onValueChange={(v) =>
                  setValue("leadId", v === "__none__" ? "" : v)
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Optional" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">No linked lead</SelectItem>
                  {customerLeads.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Property</Label>
              <Select
                value={propertyId}
                onValueChange={(v) => {
                  setValue("propertyId", v, { shouldValidate: true });
                  const prop = eligibleProperties.find((p) => p.id === v);
                  if (prop && !editingDeal) {
                    setValue("type", prop.listingType, { shouldValidate: true });
                    setValue(
                      "value",
                      prop.listingType === "rent"
                        ? prop.price * 12
                        : prop.price,
                      { shouldValidate: true }
                    );
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select property" />
                </SelectTrigger>
                <SelectContent>
                  {eligibleProperties.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.title} ({p.status})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.propertyId && (
                <p className="text-xs text-destructive">
                  {errors.propertyId.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Agent</Label>
              <Select
                disabled={currentUser.role === "agent"}
                value={agentId}
                onValueChange={(v) =>
                  setValue("agentId", v, { shouldValidate: true })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {agents.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-4">
            <div className="space-y-1.5">
              <Label>Deal Type</Label>
              <Select
                value={dealType}
                onValueChange={(v) =>
                  setValue("type", v as ListingType, { shouldValidate: true })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sale">Sale</SelectItem>
                  <SelectItem value="rent">Rent</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="deal-value">
                {dealType === "rent"
                  ? "Total Contract Value (EGP)"
                  : "Transaction Value (EGP)"}
              </Label>
              <Input
                id="deal-value"
                type="number"
                min={1}
                {...register("value", { valueAsNumber: true })}
              />
              {errors.value && (
                <p className="text-xs text-destructive">
                  {errors.value.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="deal-rate">Commission (%)</Label>
              <Input
                id="deal-rate"
                type="number"
                step="0.01"
                min={0}
                max={50}
                {...register("commissionRate", { valueAsNumber: true })}
              />
            </div>
          </div>

          <div className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
            Calculated Agency Commission (Revenue):{" "}
            <strong className="text-foreground">
              {formatEGP(computedCommission)}
            </strong>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="deal-close">Expected Close</Label>
              <Input
                id="deal-close"
                type="date"
                {...register("expectedClose")}
              />
              {errors.expectedClose && (
                <p className="text-xs text-destructive">
                  {errors.expectedClose.message}
                </p>
              )}
            </div>

            {dealType === "rent" && (
              <>
                <div className="space-y-1.5">
                  <Label htmlFor="deal-lstart">Lease Start</Label>
                  <Input
                    id="deal-lstart"
                    type="date"
                    {...register("leaseStart")}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="deal-lend">Lease End</Label>
                  <Input
                    id="deal-lend"
                    type="date"
                    {...register("leaseEnd")}
                  />
                  {errors.leaseEnd && (
                    <p className="text-xs text-destructive">
                      {errors.leaseEnd.message}
                    </p>
                  )}
                </div>
              </>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="deal-notes">Notes</Label>
            <Textarea id="deal-notes" {...register("notes")} />
          </div>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Saving..." : "Save Deal"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
