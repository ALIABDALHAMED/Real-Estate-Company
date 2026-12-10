"use client";

import React, { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { customerInputSchema } from "@/domain/schemas";
import type {
  Customer,
  CustomerType,
  PreferredContact,
  PublicUser,
} from "@/domain/types";
import {
  customersService,
  type CustomerFormInput,
} from "./customers.service";
import { canEditCustomerFull } from "@/domain/permissions";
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

const CUSTOMER_TYPES: Array<{ value: CustomerType; label: string }> = [
  { value: "buyer", label: "Buyer" },
  { value: "seller", label: "Seller" },
  { value: "tenant", label: "Tenant" },
  { value: "landlord", label: "Landlord" },
  { value: "investor", label: "Investor" },
];

const CONTACT_METHODS: Array<{ value: PreferredContact; label: string }> = [
  { value: "phone", label: "Phone" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "email", label: "Email" },
  { value: "in_person", label: "In Person" },
];

export function CustomerFormDialog({
  open,
  onOpenChange,
  currentUser,
  agents,
  editingCustomer,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentUser: PublicUser;
  agents: PublicUser[];
  editingCustomer: Customer | null;
  onSaved: () => Promise<void> | void;
}) {
  const [error, setError] = useState<string | null>(null);
  const contactOnly = editingCustomer
    ? !canEditCustomerFull(currentUser, editingCustomer)
    : false;

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CustomerFormInput>({
    resolver: zodResolver(customerInputSchema),
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      altPhone: "",
      address: "",
      types: ["buyer"],
      preferredContact: "phone",
      notes: "",
      assignedAgentId:
        currentUser.role === "agent" ? currentUser.id : "",
      active: true,
    },
  });

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingCustomer) {
      reset({
        name: editingCustomer.name,
        email: editingCustomer.email,
        phone: editingCustomer.phone,
        altPhone: editingCustomer.altPhone ?? "",
        address: editingCustomer.address ?? "",
        types: editingCustomer.types,
        preferredContact: editingCustomer.preferredContact,
        notes: editingCustomer.notes,
        assignedAgentId: editingCustomer.assignedAgentId ?? "",
        active: editingCustomer.active,
      });
    } else {
      reset({
        name: "",
        email: "",
        phone: "",
        altPhone: "",
        address: "",
        types: ["buyer"],
        preferredContact: "phone",
        notes: "",
        assignedAgentId:
          currentUser.role === "agent" ? currentUser.id : "",
        active: true,
      });
    }
  }, [open, editingCustomer, currentUser, reset]);

  const selectedTypes = watch("types") ?? [];
  const preferredContact = watch("preferredContact") ?? "phone";
  const assignedAgentId = watch("assignedAgentId") ?? "";

  const toggleType = (type: CustomerType) => {
    if (contactOnly) return;
    const exists = selectedTypes.includes(type);
    const next = exists
      ? selectedTypes.filter((t) => t !== type)
      : [...selectedTypes, type];
    setValue("types", next, { shouldValidate: true });
  };

  const onSubmit = async (values: CustomerFormInput) => {
    setError(null);
    try {
      if (editingCustomer) {
        await customersService.update(currentUser, editingCustomer.id, values);
      } else {
        await customersService.create(currentUser, values);
      }
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save customer."
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {editingCustomer
              ? contactOnly
                ? "Edit Customer Contact Details"
                : "Edit Customer"
              : "New Customer"}
          </DialogTitle>
          <DialogDescription>
            {contactOnly
              ? "Support accounts can update contact details only."
              : "Customer records persist locally in IndexedDB."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="cust-name">Full Name</Label>
              <Input
                id="cust-name"
                disabled={contactOnly}
                {...register("name")}
              />
              {errors.name && (
                <p className="text-xs text-destructive">{errors.name.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cust-email">Email</Label>
              <Input
                id="cust-email"
                type="email"
                {...register("email")}
              />
              {errors.email && (
                <p className="text-xs text-destructive">{errors.email.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cust-phone">Phone</Label>
              <Input id="cust-phone" {...register("phone")} />
              {errors.phone && (
                <p className="text-xs text-destructive">{errors.phone.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cust-alt-phone">Alternative Phone</Label>
              <Input id="cust-alt-phone" {...register("altPhone")} />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Preferred Contact</Label>
              <Select
                value={preferredContact}
                onValueChange={(v) =>
                  setValue("preferredContact", v as PreferredContact, {
                    shouldValidate: true,
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CONTACT_METHODS.map((m) => (
                    <SelectItem key={m.value} value={m.value}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Assigned Agent</Label>
              <Select
                disabled={contactOnly || currentUser.role === "agent"}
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
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cust-address">Address</Label>
            <Input id="cust-address" {...register("address")} />
          </div>

          <div className="space-y-1.5">
            <Label>Customer Types</Label>
            <div className="flex flex-wrap gap-2">
              {CUSTOMER_TYPES.map((t) => {
                const selected = selectedTypes.includes(t.value);
                return (
                  <button
                    key={t.value}
                    type="button"
                    disabled={contactOnly}
                    onClick={() => toggleType(t.value)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      selected
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-input bg-background text-foreground hover:bg-accent"
                    } ${contactOnly ? "cursor-not-allowed opacity-60" : "cursor-pointer"}`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
            {errors.types && (
              <p className="text-xs text-destructive">{errors.types.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cust-notes">Notes</Label>
            <Textarea
              id="cust-notes"
              disabled={contactOnly}
              {...register("notes")}
            />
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
              {isSubmitting ? "Saving..." : "Save Customer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
