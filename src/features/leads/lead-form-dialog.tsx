"use client";

import React, { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { leadInputSchema } from "@/domain/schemas";
import { LEAD_STATUS_LABELS, MANUAL_LEAD_STAGES } from "@/domain/rules";
import type {
  Customer,
  Lead,
  LeadSource,
  LeadStatus,
  ListingType,
  Priority,
  PropertyType,
  PublicUser,
} from "@/domain/types";
import { leadsService, type LeadFormInput } from "./leads.service";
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

const SOURCES: Array<{ value: LeadSource; label: string }> = [
  { value: "website", label: "Website" },
  { value: "facebook", label: "Facebook" },
  { value: "instagram", label: "Instagram" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "phone", label: "Phone" },
  { value: "walk_in", label: "Walk-in" },
  { value: "referral", label: "Referral" },
  { value: "other", label: "Other" },
];

const PROPERTY_TYPES: Array<{ value: PropertyType; label: string }> = [
  { value: "apartment", label: "Apartment" },
  { value: "villa", label: "Villa" },
  { value: "house", label: "House / Chalet" },
  { value: "duplex", label: "Duplex" },
  { value: "studio", label: "Studio" },
  { value: "office", label: "Office" },
  { value: "commercial", label: "Commercial" },
  { value: "land", label: "Land" },
];

function optNum(val: string): number | undefined {
  if (val.trim() === "") return undefined;
  const n = Number(val);
  return Number.isFinite(n) ? n : undefined;
}

export function LeadFormDialog({
  open,
  onOpenChange,
  currentUser,
  customers,
  agents,
  editingLead,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentUser: PublicUser;
  customers: Customer[];
  agents: PublicUser[];
  editingLead: Lead | null;
  onSaved: () => Promise<void> | void;
}) {
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LeadFormInput>({
    resolver: zodResolver(leadInputSchema),
    defaultValues: {
      customerId: customers[0]?.id ?? "",
      title: "",
      source: "website",
      listingType: "sale",
      priority: "medium",
      status: "new",
      active: true,
    },
  });

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingLead) {
      reset({
        customerId: editingLead.customerId,
        title: editingLead.title,
        source: editingLead.source,
        propertyType: editingLead.propertyType,
        listingType: editingLead.listingType,
        minBudget: editingLead.minBudget,
        maxBudget: editingLead.maxBudget,
        preferredLocation: editingLead.preferredLocation ?? "",
        bedrooms: editingLead.bedrooms,
        requirements: editingLead.requirements ?? "",
        assignedAgentId: editingLead.assignedAgentId ?? "",
        priority: editingLead.priority,
        status: editingLead.status,
        nextFollowUp: editingLead.nextFollowUp
          ? editingLead.nextFollowUp.slice(0, 16)
          : "",
        lostReason: editingLead.lostReason ?? "",
        active: editingLead.active,
      });
    } else {
      reset({
        customerId: customers[0]?.id ?? "",
        title: "",
        source: "website",
        propertyType: undefined,
        listingType: "sale",
        minBudget: undefined,
        maxBudget: undefined,
        preferredLocation: "",
        bedrooms: undefined,
        requirements: "",
        assignedAgentId: currentUser.role === "agent" ? currentUser.id : "",
        priority: "medium",
        status: "new",
        nextFollowUp: "",
        lostReason: "",
        active: true,
      });
    }
  }, [open, editingLead, customers, currentUser, reset]);

  const customerId = watch("customerId");
  const source = watch("source");
  const propertyType = watch("propertyType");
  const listingType = watch("listingType");
  const priority = watch("priority") ?? "medium";
  const status = watch("status") ?? "new";
  const assignedAgentId = watch("assignedAgentId") ?? "";
  const isWonLead = editingLead?.status === "won";

  const onSubmit = async (values: LeadFormInput) => {
    setError(null);
    try {
      const payload: LeadFormInput = {
        ...values,
        nextFollowUp: values.nextFollowUp
          ? new Date(values.nextFollowUp).toISOString()
          : undefined,
      };
      if (editingLead) {
        await leadsService.update(currentUser, editingLead.id, payload);
      } else {
        await leadsService.create(currentUser, payload);
      }
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save lead.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editingLead ? "Edit Lead" : "New Lead"}</DialogTitle>
          <DialogDescription>
            Leads become Won automatically upon deal completion.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="lead-title">Lead Title</Label>
              <Input
                id="lead-title"
                placeholder="e.g. 4BR Villa in New Cairo"
                {...register("title")}
              />
              {errors.title && (
                <p className="text-xs text-destructive">{errors.title.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Customer</Label>
              <Select
                value={customerId}
                onValueChange={(v) =>
                  setValue("customerId", v, { shouldValidate: true })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select customer" />
                </SelectTrigger>
                <SelectContent>
                  {customers.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name} ({c.phone})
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
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Source</Label>
              <Select
                value={source}
                onValueChange={(v) =>
                  setValue("source", v as LeadSource, { shouldValidate: true })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SOURCES.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Listing Type</Label>
              <Select
                value={listingType}
                onValueChange={(v) =>
                  setValue("listingType", v as ListingType, {
                    shouldValidate: true,
                  })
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

            <div className="space-y-1.5">
              <Label>Property Type</Label>
              <Select
                value={propertyType ?? "__any__"}
                onValueChange={(v) =>
                  setValue(
                    "propertyType",
                    v === "__any__" ? undefined : (v as PropertyType),
                    { shouldValidate: true }
                  )
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Any" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__any__">Any type</SelectItem>
                  {PROPERTY_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="lead-min">Min Budget (EGP)</Label>
              <Input
                id="lead-min"
                type="number"
                min={0}
                {...register("minBudget", { setValueAs: optNum })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lead-max">Max Budget (EGP)</Label>
              <Input
                id="lead-max"
                type="number"
                min={0}
                {...register("maxBudget", { setValueAs: optNum })}
              />
              {errors.maxBudget && (
                <p className="text-xs text-destructive">
                  {errors.maxBudget.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lead-beds">Min Bedrooms</Label>
              <Input
                id="lead-beds"
                type="number"
                min={0}
                {...register("bedrooms", { setValueAs: optNum })}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="lead-loc">Preferred Location</Label>
              <Input
                id="lead-loc"
                placeholder="e.g. New Cairo, Zamalek"
                {...register("preferredLocation")}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Priority</Label>
              <Select
                value={priority}
                onValueChange={(v) =>
                  setValue("priority", v as Priority, { shouldValidate: true })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="urgent">Urgent</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Stage</Label>
              <Select
                disabled={isWonLead}
                value={status}
                onValueChange={(v) =>
                  setValue("status", v as LeadStatus, { shouldValidate: true })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {isWonLead ? (
                    <SelectItem value="won">Won (Deal Completed)</SelectItem>
                  ) : (
                    MANUAL_LEAD_STAGES.map((st) => (
                      <SelectItem key={st} value={st}>
                        {LEAD_STATUS_LABELS[st]}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>

          {status === "lost" && (
            <div className="space-y-1.5">
              <Label htmlFor="lead-lost-reason">Lost Reason (required)</Label>
              <Input
                id="lead-lost-reason"
                placeholder="Why was this lead lost?"
                {...register("lostReason")}
              />
              {errors.lostReason && (
                <p className="text-xs text-destructive">
                  {errors.lostReason.message}
                </p>
              )}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Assigned Agent</Label>
              <Select
                disabled={currentUser.role === "agent"}
                value={assignedAgentId || "__unassigned__"}
                onValueChange={(v) =>
                  setValue(
                    "assignedAgentId",
                    v === "__unassigned__" ? "" : v,
                    { shouldValidate: true }
                  )
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Unassigned" />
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
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lead-followup">Next Follow-Up</Label>
              <Input
                id="lead-followup"
                type="datetime-local"
                {...register("nextFollowUp")}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="lead-req">Requirements</Label>
            <Textarea id="lead-req" {...register("requirements")} />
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
              {isSubmitting ? "Saving..." : "Save Lead"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
