"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Edit2, Eye, Plus, Search, UserCheck, UserX } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/features/auth/auth-context";
import { customersService } from "@/features/customers/customers.service";
import { CustomerFormDialog } from "@/features/customers/customer-form-dialog";
import { usersRepo } from "@/data/repositories/users.repo";
import { toPublicUser } from "@/features/auth/auth.service";
import {
  canCreateCustomer,
  canDeactivateCustomer,
  canEditCustomerContactDetails,
  canEditCustomerFull,
} from "@/domain/permissions";
import { formatDate } from "@/domain/formatters";
import type { Customer, CustomerType, PublicUser } from "@/domain/types";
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
import { ConfirmDialog } from "@/components/shared/confirm-dialog";

const PAGE_SIZE = 8;

export default function CustomersPage() {
  const { user } = useAuth();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [agents, setAgents] = useState<PublicUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("active");
  const [sortBy, setSortBy] = useState<"name" | "newest">("name");
  const [page, setPage] = useState(1);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [toggleTarget, setToggleTarget] = useState<Customer | null>(null);
  const [isToggling, setIsToggling] = useState(false);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [custList, userList] = await Promise.all([
        customersService.list(user),
        usersRepo.listAll(),
      ]);
      setCustomers(custList);
      setAgents(
        userList
          .filter(
            (u) => u.active && (u.role === "agent" || u.role === "sales_manager")
          )
          .map(toPublicUser)
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load customers.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const agentMap = useMemo(() => {
    return new Map(agents.map((a) => [a.id, a.name]));
  }, [agents]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = customers.filter((c) => {
      if (statusFilter === "active" && !c.active) return false;
      if (statusFilter === "inactive" && c.active) return false;
      if (
        typeFilter !== "all" &&
        !c.types.includes(typeFilter as CustomerType)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
      );
    });

    return list.sort((a, b) => {
      if (sortBy === "newest") {
        return b.createdAt.localeCompare(a.createdAt);
      }
      return a.name.localeCompare(b.name);
    });
  }, [customers, search, typeFilter, statusFilter, sortBy]);

  useEffect(() => {
    setPage(1);
  }, [search, typeFilter, statusFilter, sortBy]);

  const paged = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const handleToggleActive = async () => {
    if (!user || !toggleTarget) return;
    setIsToggling(true);
    try {
      await customersService.setActiveStatus(
        user,
        toggleTarget.id,
        !toggleTarget.active
      );
      setToggleTarget(null);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update customer status."
      );
      setToggleTarget(null);
    } finally {
      setIsToggling(false);
    }
  };

  return (
    <AppShell
      section="customers"
      title="Customers"
      subtitle="Buyers, sellers, tenants, landlords, and investors"
      actions={
        user &&
        canCreateCustomer(user) && (
          <Button
            onClick={() => {
              setEditingCustomer(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Add Customer
          </Button>
        )
      }
    >
      {loading ? (
        <LoadingState message="Loading customers..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : (
        <div className="space-y-4">
          <Card>
            <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, email, phone..."
                  className="pl-8"
                />
              </div>

              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="All types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All customer types</SelectItem>
                  <SelectItem value="buyer">Buyer</SelectItem>
                  <SelectItem value="seller">Seller</SelectItem>
                  <SelectItem value="tenant">Tenant</SelectItem>
                  <SelectItem value="landlord">Landlord</SelectItem>
                  <SelectItem value="investor">Investor</SelectItem>
                </SelectContent>
              </Select>

              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active only</SelectItem>
                  <SelectItem value="inactive">Inactive only</SelectItem>
                  <SelectItem value="all">All statuses</SelectItem>
                </SelectContent>
              </Select>

              <Select
                value={sortBy}
                onValueChange={(v) => setSortBy(v as "name" | "newest")}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="name">Sort: Name (A–Z)</SelectItem>
                  <SelectItem value="newest">Sort: Newest first</SelectItem>
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          {paged.length === 0 ? (
            <EmptyState
              title="No matching customers"
              description="Try adjusting your search or filters, or create a new customer record."
            />
          ) : (
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Customer</TableHead>
                      <TableHead>Contact</TableHead>
                      <TableHead>Types</TableHead>
                      <TableHead>Assigned Agent</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Added</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paged.map((c) => {
                      const canEdit =
                        user &&
                        (canEditCustomerFull(user, c) ||
                          canEditCustomerContactDetails(user, c));
                      const canDeactivate = user && canDeactivateCustomer(user);

                      return (
                        <TableRow key={c.id}>
                          <TableCell>
                            <Link
                              href={`/customers/view?id=${c.id}`}
                              className="font-medium text-primary hover:underline"
                            >
                              {c.name}
                            </Link>
                          </TableCell>
                          <TableCell>
                            <div className="text-xs">{c.phone}</div>
                            <div className="text-xs text-muted-foreground">
                              {c.email}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              {c.types.map((t) => (
                                <Badge
                                  key={t}
                                  variant="secondary"
                                  className="capitalize"
                                >
                                  {t}
                                </Badge>
                              ))}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs">
                            {c.assignedAgentId
                              ? agentMap.get(c.assignedAgentId) ?? "—"
                              : "Unassigned"}
                          </TableCell>
                          <TableCell>
                            <Badge variant={c.active ? "success" : "outline"}>
                              {c.active ? "Active" : "Inactive"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {formatDate(c.createdAt)}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                asChild
                                title="View profile"
                              >
                                <Link href={`/customers/view?id=${c.id}`}>
                                  <Eye className="h-4 w-4" />
                                </Link>
                              </Button>
                              {canEdit && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  title="Edit customer"
                                  onClick={() => {
                                    setEditingCustomer(c);
                                    setDialogOpen(true);
                                  }}
                                >
                                  <Edit2 className="h-4 w-4" />
                                </Button>
                              )}
                              {canDeactivate && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  title={c.active ? "Deactivate" : "Reactivate"}
                                  onClick={() => setToggleTarget(c)}
                                >
                                  {c.active ? (
                                    <UserX className="h-4 w-4 text-destructive" />
                                  ) : (
                                    <UserCheck className="h-4 w-4 text-emerald-600" />
                                  )}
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
        </div>
      )}

      {user && (
        <CustomerFormDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          currentUser={user}
          agents={agents}
          editingCustomer={editingCustomer}
          onSaved={loadData}
        />
      )}

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        onOpenChange={(open) => {
          if (!open) setToggleTarget(null);
        }}
        title={
          toggleTarget?.active ? "Deactivate Customer?" : "Reactivate Customer?"
        }
        description={
          toggleTarget?.active
            ? `${toggleTarget.name} will be marked inactive instead of deleted so historical leads, deals, and interactions remain intact.`
            : `${toggleTarget?.name} will be restored to active status.`
        }
        confirmLabel={toggleTarget?.active ? "Deactivate" : "Reactivate"}
        destructive={Boolean(toggleTarget?.active)}
        isBusy={isToggling}
        onConfirm={handleToggleActive}
      />
    </AppShell>
  );
}
