"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangle } from "lucide-react";
import { appointmentInputSchema } from "@/domain/schemas";
import { hasAppointmentConflict } from "@/domain/rules";
import type {
  Appointment,
  AppointmentStatus,
  AppointmentType,
  Customer,
  Lead,
  Property,
  PublicUser,
} from "@/domain/types";
import {
  appointmentsService,
  type AppointmentFormInput,
} from "./appointments.service";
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

function toLocalDatetimeInput(iso?: string): string {
  const d = iso ? new Date(iso) : new Date();
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function AppointmentFormDialog({
  open,
  onOpenChange,
  currentUser,
  customers,
  agents,
  properties,
  leads,
  existingAppointments,
  editingAppointment,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentUser: PublicUser;
  customers: Customer[];
  agents: PublicUser[];
  properties: Property[];
  leads: Lead[];
  existingAppointments: Appointment[];
  editingAppointment: Appointment | null;
  onSaved: () => Promise<void> | void;
}) {
  const [error, setError] = useState<string | null>(null);
  const isSupport = currentUser.role === "support";

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<AppointmentFormInput>({
    resolver: zodResolver(appointmentInputSchema),
    defaultValues: {
      customerId: customers[0]?.id ?? "",
      agentId:
        currentUser.role === "agent"
          ? currentUser.id
          : (agents[0]?.id ?? ""),
      propertyId: "",
      leadId: "",
      type: isSupport ? "call" : "viewing",
      start: "",
      end: "",
      location: "",
      status: "scheduled",
      notes: "",
    },
  });

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editingAppointment) {
      reset({
        customerId: editingAppointment.customerId,
        agentId: editingAppointment.agentId,
        propertyId: editingAppointment.propertyId ?? "",
        leadId: editingAppointment.leadId ?? "",
        type: editingAppointment.type,
        start: toLocalDatetimeInput(editingAppointment.start),
        end: toLocalDatetimeInput(editingAppointment.end),
        location: editingAppointment.location,
        status: editingAppointment.status,
        notes: editingAppointment.notes,
      });
    } else {
      const start = new Date();
      start.setHours(start.getHours() + 1, 0, 0, 0);
      const end = new Date(start.getTime() + 60 * 60 * 1000);
      reset({
        customerId: customers[0]?.id ?? "",
        agentId:
          currentUser.role === "agent"
            ? currentUser.id
            : (agents[0]?.id ?? ""),
        propertyId: "",
        leadId: "",
        type: isSupport ? "call" : "viewing",
        start: toLocalDatetimeInput(start.toISOString()),
        end: toLocalDatetimeInput(end.toISOString()),
        location: isSupport ? "Phone Call" : "",
        status: "scheduled",
        notes: "",
      });
    }
  }, [open, editingAppointment, customers, agents, currentUser, isSupport, reset]);

  const customerId = watch("customerId");
  const agentId = watch("agentId");
  const propertyId = watch("propertyId") ?? "";
  const leadId = watch("leadId") ?? "";
  const type = watch("type");
  const status = watch("status") ?? "scheduled";
  const startVal = watch("start");
  const endVal = watch("end");

  const customerLeads = useMemo(
    () => leads.filter((l) => l.customerId === customerId),
    [leads, customerId]
  );

  // Live conflict preview warning
  const liveConflict = useMemo(() => {
    if (!startVal || !endVal || !agentId) return null;
    const s = new Date(startVal).getTime();
    const e = new Date(endVal).getTime();
    if (Number.isNaN(s) || Number.isNaN(e) || e <= s) return null;
    try {
      const check = hasAppointmentConflict(
        {
          id: editingAppointment?.id ?? "__new__",
          agentId,
          propertyId: propertyId || undefined,
          start: new Date(startVal).toISOString(),
          end: new Date(endVal).toISOString(),
          status,
        },
        existingAppointments
      );
      return check.conflict ? check.reason ?? "Time conflict detected." : null;
    } catch {
      return null;
    }
  }, [
    startVal,
    endVal,
    agentId,
    propertyId,
    status,
    editingAppointment?.id,
    existingAppointments,
  ]);

  const onSubmit = async (values: AppointmentFormInput) => {
    setError(null);
    try {
      if (editingAppointment) {
        await appointmentsService.update(
          currentUser,
          editingAppointment.id,
          values
        );
      } else {
        await appointmentsService.create(currentUser, values);
      }
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save appointment."
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {editingAppointment ? "Edit / Reschedule Appointment" : "Schedule Appointment"}
          </DialogTitle>
          <DialogDescription>
            {isSupport
              ? "Support accounts can schedule Call or Meeting follow-ups."
              : "Overlapping active bookings for the same agent or property are blocked."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select
                value={type}
                onValueChange={(v) =>
                  setValue("type", v as AppointmentType, {
                    shouldValidate: true,
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {!isSupport && <SelectItem value="viewing">Viewing</SelectItem>}
                  <SelectItem value="meeting">Meeting</SelectItem>
                  <SelectItem value="call">Call</SelectItem>
                  {!isSupport && <SelectItem value="video">Video</SelectItem>}
                  {!isSupport && (
                    <SelectItem value="contract">Contract Signing</SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Status</Label>
              <Select
                value={status}
                onValueChange={(v) =>
                  setValue("status", v as AppointmentStatus, {
                    shouldValidate: true,
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="scheduled">Scheduled</SelectItem>
                  <SelectItem value="confirmed">Confirmed</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                  <SelectItem value="no_show">No Show</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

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
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Property (optional)</Label>
              <Select
                value={propertyId || "__none__"}
                onValueChange={(v) =>
                  setValue("propertyId", v === "__none__" ? "" : v)
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="None" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">None</SelectItem>
                  {properties.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Lead (optional)</Label>
              <Select
                value={leadId || "__none__"}
                onValueChange={(v) =>
                  setValue("leadId", v === "__none__" ? "" : v)
                }
              >
                <SelectTrigger>
                  <SelectValue placeholder="None" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none__">None</SelectItem>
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
              <Label htmlFor="appt-start">Start</Label>
              <Input
                id="appt-start"
                type="datetime-local"
                {...register("start")}
              />
              {errors.start && (
                <p className="text-xs text-destructive">{errors.start.message}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="appt-end">End</Label>
              <Input id="appt-end" type="datetime-local" {...register("end")} />
              {errors.end && (
                <p className="text-xs text-destructive">{errors.end.message}</p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="appt-loc">Location / Meeting Link</Label>
            <Input
              id="appt-loc"
              placeholder="e.g. Plot 44 South Teseen or Phone Call"
              {...register("location")}
            />
            {errors.location && (
              <p className="text-xs text-destructive">
                {errors.location.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="appt-notes">Notes</Label>
            <Textarea id="appt-notes" {...register("notes")} />
          </div>

          {liveConflict && (
            <Alert variant="warning">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>{liveConflict}</AlertDescription>
            </Alert>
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
              {isSubmitting ? "Saving..." : "Save Appointment"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
