"use client";

import React, { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { propertyInputSchema } from "@/domain/schemas";
import type {
  Customer,
  ListingType,
  Property,
  PropertyStatus,
  PropertyType,
  PublicUser,
  RentPeriod,
} from "@/domain/types";
import {
  propertiesService,
  type PropertyFormInput,
} from "./properties.service";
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

const PROPERTY_STATUSES: Array<{ value: PropertyStatus; label: string }> = [
  { value: "available", label: "Available" },
  { value: "reserved", label: "Reserved" },
  { value: "sold", label: "Sold" },
  { value: "rented", label: "Rented" },
  { value: "inactive", label: "Inactive" },
];

function optionalInt(val: string): number | undefined {
  if (val.trim() === "") return undefined;
  const parsed = Number(val);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function PropertyFormDialog({
  open,
  onOpenChange,
  currentUser,
  owners,
  agents,
  editingProperty,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentUser: PublicUser;
  owners: Customer[];
  agents: PublicUser[];
  editingProperty: Property | null;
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
  } = useForm<PropertyFormInput>({
    resolver: zodResolver(propertyInputSchema),
    defaultValues: {
      title: "",
      description: "",
      type: "apartment",
      listingType: "sale",
      price: 1_000_000,
      area: 120,
      address: "",
      city: "Cairo",
      district: "",
      status: "available",
      ownerCustomerId: owners[0]?.id ?? "",
      assignedAgentId: agents[0]?.id ?? currentUser.id,
    },
  });

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingProperty) {
      reset({
        title: editingProperty.title,
        description: editingProperty.description,
        type: editingProperty.type,
        listingType: editingProperty.listingType,
        price: editingProperty.price,
        rentPeriod: editingProperty.rentPeriod,
        area: editingProperty.area,
        bedrooms: editingProperty.bedrooms,
        bathrooms: editingProperty.bathrooms,
        floor: editingProperty.floor,
        address: editingProperty.address,
        city: editingProperty.city,
        district: editingProperty.district,
        lat: editingProperty.lat,
        lng: editingProperty.lng,
        status: editingProperty.status,
        ownerCustomerId: editingProperty.ownerCustomerId,
        assignedAgentId: editingProperty.assignedAgentId,
      });
    } else {
      reset({
        title: "",
        description: "",
        type: "apartment",
        listingType: "sale",
        price: 1_500_000,
        rentPeriod: undefined,
        area: 140,
        bedrooms: 2,
        bathrooms: 2,
        floor: undefined,
        address: "",
        city: "Cairo",
        district: "",
        status: "available",
        ownerCustomerId: owners[0]?.id ?? "",
        assignedAgentId: agents[0]?.id ?? currentUser.id,
      });
    }
  }, [open, editingProperty, owners, agents, currentUser.id, reset]);

  const listingType = watch("listingType");
  const propType = watch("type");
  const rentPeriod = watch("rentPeriod");
  const status = watch("status") ?? "available";
  const ownerCustomerId = watch("ownerCustomerId");
  const assignedAgentId = watch("assignedAgentId");

  const onSubmit = async (values: PropertyFormInput) => {
    setError(null);
    try {
      if (editingProperty) {
        await propertiesService.update(currentUser, editingProperty.id, values);
      } else {
        await propertiesService.create(currentUser, values);
      }
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save property."
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {editingProperty ? "Edit Property" : "Add New Property"}
          </DialogTitle>
          <DialogDescription>
            All prices are denominated in EGP. Room and floor fields are optional.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="prop-title">Title</Label>
            <Input
              id="prop-title"
              placeholder="e.g. Modern 3BR Apartment in New Cairo"
              {...register("title")}
            />
            {errors.title && (
              <p className="text-xs text-destructive">{errors.title.message}</p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Property Type</Label>
              <Select
                value={propType}
                onValueChange={(v) =>
                  setValue("type", v as PropertyType, { shouldValidate: true })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROPERTY_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Listing Type</Label>
              <Select
                value={listingType}
                onValueChange={(v) => {
                  const lt = v as ListingType;
                  setValue("listingType", lt, { shouldValidate: true });
                  if (lt === "rent" && !rentPeriod) {
                    setValue("rentPeriod", "monthly", { shouldValidate: true });
                  }
                }}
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
              <Label>Status</Label>
              <Select
                value={status}
                onValueChange={(v) =>
                  setValue("status", v as PropertyStatus, {
                    shouldValidate: true,
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PROPERTY_STATUSES.map((s) => (
                    <SelectItem key={s.value} value={s.value}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="prop-price">Price (EGP)</Label>
              <Input
                id="prop-price"
                type="number"
                min={1}
                {...register("price", { valueAsNumber: true })}
              />
              {errors.price && (
                <p className="text-xs text-destructive">
                  {errors.price.message}
                </p>
              )}
            </div>

            {listingType === "rent" && (
              <div className="space-y-1.5">
                <Label>Rent Period</Label>
                <Select
                  value={rentPeriod ?? "monthly"}
                  onValueChange={(v) =>
                    setValue("rentPeriod", v as RentPeriod, {
                      shouldValidate: true,
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="quarterly">Quarterly</SelectItem>
                    <SelectItem value="yearly">Yearly</SelectItem>
                  </SelectContent>
                </Select>
                {errors.rentPeriod && (
                  <p className="text-xs text-destructive">
                    {errors.rentPeriod.message}
                  </p>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="prop-area">Area (m²)</Label>
              <Input
                id="prop-area"
                type="number"
                min={1}
                {...register("area", { valueAsNumber: true })}
              />
              {errors.area && (
                <p className="text-xs text-destructive">{errors.area.message}</p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="prop-beds">Bedrooms (optional)</Label>
              <Input
                id="prop-beds"
                type="number"
                min={0}
                {...register("bedrooms", { setValueAs: optionalInt })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prop-baths">Bathrooms (optional)</Label>
              <Input
                id="prop-baths"
                type="number"
                min={0}
                {...register("bathrooms", { setValueAs: optionalInt })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prop-floor">Floor (optional)</Label>
              <Input
                id="prop-floor"
                type="number"
                {...register("floor", { setValueAs: optionalInt })}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="prop-city">City</Label>
              <Input id="prop-city" {...register("city")} />
              {errors.city && (
                <p className="text-xs text-destructive">{errors.city.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prop-district">District</Label>
              <Input id="prop-district" {...register("district")} />
              {errors.district && (
                <p className="text-xs text-destructive">
                  {errors.district.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="prop-address">Street Address</Label>
              <Input id="prop-address" {...register("address")} />
              {errors.address && (
                <p className="text-xs text-destructive">
                  {errors.address.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Owner Customer</Label>
              <Select
                value={ownerCustomerId}
                onValueChange={(v) =>
                  setValue("ownerCustomerId", v, { shouldValidate: true })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select owner" />
                </SelectTrigger>
                <SelectContent>
                  {owners.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.ownerCustomerId && (
                <p className="text-xs text-destructive">
                  {errors.ownerCustomerId.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>Assigned Agent</Label>
              <Select
                value={assignedAgentId}
                onValueChange={(v) =>
                  setValue("assignedAgentId", v, { shouldValidate: true })
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select agent" />
                </SelectTrigger>
                <SelectContent>
                  {agents.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.assignedAgentId && (
                <p className="text-xs text-destructive">
                  {errors.assignedAgentId.message}
                </p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="prop-desc">Description</Label>
            <Textarea id="prop-desc" {...register("description")} />
            {errors.description && (
              <p className="text-xs text-destructive">
                {errors.description.message}
              </p>
            )}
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
              {isSubmitting ? "Saving..." : "Save Property"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
