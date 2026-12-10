"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Edit2,
  KeyRound,
  Plus,
  Search,
  UserCheck,
  UserX,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/features/auth/auth-context";
import { usersService } from "@/features/users/users.service";
import { UserFormDialog } from "@/features/users/user-form-dialog";
import { ROLE_LABELS } from "@/domain/permissions";
import { formatDate, formatEGP } from "@/domain/formatters";
import type { PublicUser } from "@/domain/types";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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

export default function UsersPage() {
  const { user, refreshUser } = useAuth();
  const [users, setUsers] = useState<PublicUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("all");
  const [page, setPage] = useState(1);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<PublicUser | null>(null);
  const [toggleTarget, setToggleTarget] = useState<PublicUser | null>(null);
  const [isToggling, setIsToggling] = useState(false);

  const [resetTarget, setResetTarget] = useState<PublicUser | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetting, setResetting] = useState(false);

  const loadUsers = useCallback(async () => {
    if (!user || user.role !== "admin") {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const list = await usersService.listUsers(user);
      setUsers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== "all" && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter]);

  useEffect(() => {
    setPage(1);
  }, [search, roleFilter]);

  const paged = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const handleToggleActive = async () => {
    if (!user || !toggleTarget) return;
    setIsToggling(true);
    setActionError(null);
    try {
      await usersService.setUserActiveStatus(
        user,
        toggleTarget.id,
        !toggleTarget.active
      );
      setToggleTarget(null);
      await loadUsers();
      await refreshUser();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Unable to update user status."
      );
      setToggleTarget(null);
    } finally {
      setIsToggling(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !resetTarget) return;
    setResetting(true);
    setResetError(null);
    try {
      await usersService.resetPassword(user, resetTarget.id, newPassword);
      setResetTarget(null);
      setNewPassword("");
    } catch (err) {
      setResetError(
        err instanceof Error ? err.message : "Failed to reset password."
      );
    } finally {
      setResetting(false);
    }
  };

  return (
    <AppShell
      section="users"
      title="Users"
      subtitle="Manage agency staff accounts, roles, and sales targets"
      actions={
        user?.role === "admin" && (
          <Button
            onClick={() => {
              setEditingUser(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Add User
          </Button>
        )
      }
    >
      {loading ? (
        <LoadingState message="Loading user accounts..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : (
        <div className="space-y-4">
          {actionError && (
            <Alert variant="destructive">
              <AlertDescription>{actionError}</AlertDescription>
            </Alert>
          )}

          <Card>
            <CardContent className="grid gap-3 p-4 sm:grid-cols-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, email, phone..."
                  className="pl-8"
                />
              </div>

              <Select value={roleFilter} onValueChange={setRoleFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="All roles" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All roles</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                  <SelectItem value="sales_manager">Sales Manager</SelectItem>
                  <SelectItem value="agent">Agent</SelectItem>
                  <SelectItem value="support">Support</SelectItem>
                </SelectContent>
              </Select>
            </CardContent>
          </Card>

          {paged.length === 0 ? (
            <EmptyState
              title="No users match"
              description="Adjust your search or role filter."
            />
          ) : (
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>User</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Monthly Target</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Joined</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paged.map((u) => (
                      <TableRow key={u.id}>
                        <TableCell>
                          <div className="font-medium">{u.name}</div>
                          <div className="text-xs text-muted-foreground">
                            {u.email} · {u.phone}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">
                            {ROLE_LABELS[u.role]}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">
                          {u.monthlySalesTarget !== undefined
                            ? formatEGP(u.monthlySalesTarget)
                            : "—"}
                        </TableCell>
                        <TableCell>
                          <Badge variant={u.active ? "success" : "outline"}>
                            {u.active ? "Active" : "Inactive"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {u.employmentDate
                            ? formatDate(u.employmentDate)
                            : formatDate(u.createdAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Edit user"
                              onClick={() => {
                                setActionError(null);
                                setEditingUser(u);
                                setDialogOpen(true);
                              }}
                            >
                              <Edit2 className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Reset password"
                              onClick={() => {
                                setResetTarget(u);
                                setNewPassword("");
                                setResetError(null);
                              }}
                            >
                              <KeyRound className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              title={u.active ? "Deactivate" : "Reactivate"}
                              onClick={() => {
                                setActionError(null);
                                setToggleTarget(u);
                              }}
                            >
                              {u.active ? (
                                <UserX className="h-4 w-4 text-destructive" />
                              ) : (
                                <UserCheck className="h-4 w-4 text-emerald-600" />
                              )}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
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
        <UserFormDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          currentUser={user}
          editingUser={editingUser}
          onSaved={async () => {
            await loadUsers();
            await refreshUser();
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(toggleTarget)}
        onOpenChange={(open) => {
          if (!open) setToggleTarget(null);
        }}
        title={toggleTarget?.active ? "Deactivate User?" : "Reactivate User?"}
        description={
          toggleTarget?.active
            ? `${toggleTarget.name} will no longer be able to sign in. Note: the last active Admin cannot be deactivated.`
            : `${toggleTarget?.name} will be re-enabled.`
        }
        confirmLabel={toggleTarget?.active ? "Deactivate" : "Reactivate"}
        destructive={Boolean(toggleTarget?.active)}
        isBusy={isToggling}
        onConfirm={handleToggleActive}
      />

      <Dialog
        open={Boolean(resetTarget)}
        onOpenChange={(open) => {
          if (!open) setResetTarget(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Reset Password</DialogTitle>
            <DialogDescription>
              Set a new password for {resetTarget?.name}.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="reset-pass">New Password</Label>
              <Input
                id="reset-pass"
                type="password"
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
              />
            </div>
            {resetError && (
              <Alert variant="destructive">
                <AlertDescription>{resetError}</AlertDescription>
              </Alert>
            )}
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setResetTarget(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={resetting}>
                {resetting ? "Updating..." : "Update Password"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </AppShell>
  );
}
