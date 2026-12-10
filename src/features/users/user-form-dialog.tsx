"use client";

import React, { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { userInputSchema } from "@/domain/schemas";
import type { PublicUser, UserRole } from "@/domain/types";
import {
  usersService,
  type UpdateUserInput,
} from "./users.service";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription } from "@/components/ui/alert";

const userFormSchema = userInputSchema.extend({
  password: z.string().optional(),
});

type UserFormValues = z.input<typeof userFormSchema>;

function optionalNumber(val: string): number | undefined {
  if (val.trim() === "") return undefined;
  const n = Number(val);
  return Number.isFinite(n) ? n : undefined;
}

export function UserFormDialog({
  open,
  onOpenChange,
  currentUser,
  editingUser,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentUser: PublicUser;
  editingUser: PublicUser | null;
  onSaved: () => Promise<void> | void;
}) {
  const [error, setError] = useState<string | null>(null);
  const isEditing = Boolean(editingUser);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError: setFieldError,
    formState: { errors, isSubmitting },
  } = useForm<UserFormValues>({
    resolver: zodResolver(userFormSchema),
    defaultValues: {
      name: "",
      email: "",
      phone: "",
      role: "agent",
      active: true,
      employmentDate: "",
      monthlySalesTarget: undefined,
      password: "",
    },
  });

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingUser) {
      reset({
        name: editingUser.name,
        email: editingUser.email,
        phone: editingUser.phone,
        role: editingUser.role,
        active: editingUser.active,
        employmentDate: editingUser.employmentDate ?? "",
        monthlySalesTarget: editingUser.monthlySalesTarget,
        password: "",
      });
    } else {
      reset({
        name: "",
        email: "",
        phone: "",
        role: "agent",
        active: true,
        employmentDate: new Date().toISOString().slice(0, 10),
        monthlySalesTarget: 3_000_000,
        password: "",
      });
    }
  }, [open, editingUser, reset]);

  const role = watch("role");
  const active = watch("active") ?? true;

  const onSubmit = async (values: UserFormValues) => {
    setError(null);
    try {
      if (editingUser) {
        const updatePayload: UpdateUserInput = {
          name: values.name,
          email: values.email,
          phone: values.phone,
          role: values.role,
          active: values.active,
          employmentDate: values.employmentDate,
          monthlySalesTarget: values.monthlySalesTarget,
        };
        await usersService.updateUser(currentUser, editingUser.id, updatePayload);
      } else {
        const pwd = values.password ?? "";
        if (pwd.length < 6) {
          setFieldError("password", {
            message: "Password must be at least 6 characters.",
          });
          return;
        }
        await usersService.createUser(currentUser, {
          ...values,
          password: pwd,
        });
      }
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save user.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {editingUser ? "Edit User Account" : "Create User Account"}
          </DialogTitle>
          <DialogDescription>
            Passwords are hashed locally using Web Crypto PBKDF2.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="usr-name">Full Name</Label>
              <Input id="usr-name" {...register("name")} />
              {errors.name && (
                <p className="text-xs text-destructive">{errors.name.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="usr-phone">Phone</Label>
              <Input id="usr-phone" {...register("phone")} />
              {errors.phone && (
                <p className="text-xs text-destructive">{errors.phone.message}</p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="usr-email">Email</Label>
            <Input id="usr-email" type="email" {...register("email")} />
            {errors.email && (
              <p className="text-xs text-destructive">{errors.email.message}</p>
            )}
          </div>

          {!isEditing && (
            <div className="space-y-1.5">
              <Label htmlFor="usr-password">Initial Password</Label>
              <Input
                id="usr-password"
                type="password"
                {...register("password")}
              />
              {errors.password && (
                <p className="text-xs text-destructive">
                  {errors.password.message}
                </p>
              )}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Role</Label>
              <Select
                value={role}
                onValueChange={(v) =>
                  setValue("role", v as UserRole, { shouldValidate: true })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Admin</SelectItem>
                  <SelectItem value="sales_manager">Sales Manager</SelectItem>
                  <SelectItem value="agent">Agent</SelectItem>
                  <SelectItem value="support">Support</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Account Status</Label>
              <Select
                value={active ? "active" : "inactive"}
                onValueChange={(v) =>
                  setValue("active", v === "active", { shouldValidate: true })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="inactive">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {(role === "agent" || role === "sales_manager") && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="usr-emp-date">Employment Date</Label>
                <Input
                  id="usr-emp-date"
                  type="date"
                  {...register("employmentDate")}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="usr-target">Monthly Target (EGP)</Label>
                <Input
                  id="usr-target"
                  type="number"
                  min={0}
                  {...register("monthlySalesTarget", {
                    setValueAs: optionalNumber,
                  })}
                />
              </div>
            </div>
          )}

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
              {isSubmitting ? "Saving..." : "Save User"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
