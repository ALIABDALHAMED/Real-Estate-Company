"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Ban,
  BedDouble,
  Building2,
  Edit2,
  Eye,
  Maximize2,
  Plus,
  Search,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/features/auth/auth-context";
import { propertiesService } from "@/features/properties/properties.service";
import { PropertyFormDialog } from "@/features/properties/property-form-dialog";
import { customersRepo } from "@/data/repositories/customers.repo";
import { usersRepo } from "@/data/repositories/users.repo";
import { toPublicUser } from "@/features/auth/auth.service";
import { canManageProperties } from "@/domain/permissions";
import { formatEGP } from "@/domain/formatters";
import type {
  Customer,
  Property,
  PropertyStatus,
  PublicUser,
} from "@/domain/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/shared/page-state";
import { Pagination } from "@/components/shared/pagination";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";

const PAGE_SIZE = 6;

const STATUS_BADGE: Record<
  PropertyStatus,
  "success" | "warning" | "default" | "secondary" | "outline"
> = {
  available: "success",
  reserved: "warning",
  sold: "default",
  rented: "secondary",
  inactive: "outline",
};

export default function PropertiesPage() {
  const { user } = useAuth();
  const [properties, setProperties] = useState<Property[]>([]);
  const [coverUrls, setCoverUrls] = useState<Map<string, string>>(new Map());
  const [owners, setOwners] = useState<Customer[]>([]);
  const [agents, setAgents] = useState<PublicUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [listingFilter, setListingFilter] = useState<string>("all");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<
    "newest" | "price_asc" | "price_desc" | "area_desc"
  >("newest");
  const [page, setPage] = useState(1);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingProperty, setEditingProperty] = useState<Property | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<Property | null>(
    null
  );
  const [isDeactivating, setIsDeactivating] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [props, custs, users] = await Promise.all([
        propertiesService.list(user),
        customersRepo.listAll(),
        usersRepo.listAll(),
      ]);
      setProperties(props);
      setOwners(custs.filter((c) => c.active));
      setAgents(
        users
          .filter(
            (u) => u.active && (u.role === "agent" || u.role === "sales_manager")
          )
          .map(toPublicUser)
      );

      const covers = await propertiesService.listCoverImages(
        user,
        props.map((p) => p.id)
      );
      const nextUrls = new Map<string, string>();
      covers.forEach((img, propId) => {
        nextUrls.set(propId, URL.createObjectURL(img.blob));
      });
      setCoverUrls((prev) => {
        prev.forEach((url) => URL.revokeObjectURL(url));
        return nextUrls;
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load properties."
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadData();
    return () => {
      setCoverUrls((prev) => {
        prev.forEach((url) => URL.revokeObjectURL(url));
        return new Map();
      });
    };
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = properties.filter((p) => {
      if (listingFilter !== "all" && p.listingType !== listingFilter) {
        return false;
      }
      if (typeFilter !== "all" && p.type !== typeFilter) return false;
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        p.district.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q)
      );
    });

    return list.sort((a, b) => {
      if (sortBy === "price_asc") return a.price - b.price;
      if (sortBy === "price_desc") return b.price - a.price;
      if (sortBy === "area_desc") return b.area - a.area;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [properties, search, listingFilter, typeFilter, statusFilter, sortBy]);

  useEffect(() => {
    setPage(1);
  }, [search, listingFilter, typeFilter, statusFilter, sortBy]);

  const paged = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const canManage = user ? canManageProperties(user) : false;

  const handleDeactivate = async () => {
    if (!user || !deactivateTarget) return;
    setIsDeactivating(true);
    try {
      await propertiesService.deactivate(user, deactivateTarget.id);
      setDeactivateTarget(null);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to deactivate property."
      );
      setDeactivateTarget(null);
    } finally {
      setIsDeactivating(false);
    }
  };

  return (
    <AppShell
      section="properties"
      title="Properties"
      subtitle="Sales and rental inventory priced in EGP"
      actions={
        canManage && (
          <Button
            onClick={() => {
              setEditingProperty(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Add Property
          </Button>
        )
      }
    >
      {loading ? (
        <LoadingState message="Loading properties..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : (
        <div className="space-y-4">
          <Card>
            <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search title, district, city..."
                  className="pl-8"
                />
              </div>

              <Select value={listingFilter} onValueChange={setListingFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="Listing" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Sale & Rent</SelectItem>
                  <SelectItem value="sale">For Sale</SelectItem>
                  <SelectItem value="rent">For Rent</SelectItem>
                </SelectContent>
              </Select>

              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All property types</SelectItem>
                  <SelectItem value="apartment">Apartment</SelectItem>
                  <SelectItem value="villa">Villa</SelectItem>
                  <SelectItem value="house">House / Chalet</SelectItem>
                  <SelectItem value="duplex">Duplex</SelectItem>
                  <SelectItem value="studio">Studio</SelectItem>
                  <SelectItem value="office">Office</SelectItem>
                  <SelectItem value="commercial">Commercial</SelectItem>
                  <SelectItem value="land">Land</SelectItem>
                </SelectContent>
              </Select>

              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="available">Available</SelectItem>
                  <SelectItem value="reserved">Reserved</SelectItem>
                  <SelectItem value="sold">Sold</SelectItem>
                  <SelectItem value="rented">Rented</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={sortBy}
                onValueChange={(v) =>
                  setSortBy(
                    v as "newest" | "price_asc" | "price_desc" | "area_desc"
                  )
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="newest">Sort: Newest</SelectItem>
                  <SelectItem value="price_asc">Price: Low to High</SelectItem>
                  <SelectItem value="price_desc">Price: High to Low</SelectItem>
                  <SelectItem value="area_desc">Area: Largest first</SelectItem>
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          {paged.length === 0 ? (
            <EmptyState
              title="No properties found"
              description="Try changing your filters or add a new property listing."
            />
          ) : (
            <>
              <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                {paged.map((p) => {
                  const thumb = coverUrls.get(p.id);
                  return (
                    <Card key={p.id} className="flex flex-col overflow-hidden">
                      <div className="relative flex h-44 items-center justify-center bg-muted">
                        {thumb ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={thumb}
                            alt={p.title}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <Building2 className="h-10 w-10 text-muted-foreground/50" />
                        )}
                        <div className="absolute left-3 top-3 flex gap-1.5">
                          <Badge variant={STATUS_BADGE[p.status]} className="capitalize">
                            {p.status}
                          </Badge>
                          <Badge variant="secondary" className="uppercase">
                            {p.listingType}
                          </Badge>
                        </div>
                      </div>

                      <CardContent className="flex flex-1 flex-col justify-between p-4">
                        <div>
                          <Link
                            href={`/properties/view?id=${p.id}`}
                            className="line-clamp-1 font-semibold hover:text-primary"
                          >
                            {p.title}
                          </Link>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {p.district}, {p.city}
                          </p>
                          <div className="mt-2 text-lg font-semibold text-primary">
                            {formatEGP(p.price)}
                            {p.listingType === "rent" && p.rentPeriod && (
                              <span className="text-xs font-normal text-muted-foreground">
                                {" "}
                                / {p.rentPeriod}
                              </span>
                            )}
                          </div>
                          <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
                            <span className="flex items-center gap-1 capitalize">
                              <Building2 className="h-3.5 w-3.5" />
                              {p.type}
                            </span>
                            <span className="flex items-center gap-1">
                              <Maximize2 className="h-3.5 w-3.5" />
                              {p.area} m²
                            </span>
                            {p.bedrooms !== undefined && (
                              <span className="flex items-center gap-1">
                                <BedDouble className="h-3.5 w-3.5" />
                                {p.bedrooms} Beds
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="mt-4 flex items-center justify-between border-t pt-3">
                          <Button variant="outline" size="sm" asChild>
                            <Link href={`/properties/view?id=${p.id}`}>
                              <Eye className="h-3.5 w-3.5" />
                              View Details
                            </Link>
                          </Button>
                          {canManage && (
                            <div className="flex gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                title="Edit property"
                                onClick={() => {
                                  setEditingProperty(p);
                                  setDialogOpen(true);
                                }}
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
                              {p.status !== "inactive" && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  title="Deactivate property"
                                  onClick={() => setDeactivateTarget(p)}
                                >
                                  <Ban className="h-4 w-4 text-destructive" />
                                </Button>
                              )}
                            </div>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>

              <Pagination
                page={page}
                pageSize={PAGE_SIZE}
                totalItems={filtered.length}
                onPageChange={setPage}
              />
            </>
          )}
        </div>
      )}

      {user && (
        <PropertyFormDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          currentUser={user}
          owners={owners}
          agents={agents}
          editingProperty={editingProperty}
          onSaved={loadData}
        />
      )}

      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        onOpenChange={(open) => {
          if (!open) setDeactivateTarget(null);
        }}
        title="Deactivate Property?"
        description={`${deactivateTarget?.title ?? "This property"} will be marked Inactive instead of deleted so deal and appointment history is preserved.`}
        confirmLabel="Deactivate"
        destructive
        isBusy={isDeactivating}
        onConfirm={handleDeactivate}
      />
    </AppShell>
  );
}
