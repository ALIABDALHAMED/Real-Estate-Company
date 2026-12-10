"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  BellRing,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit2,
  MapPin,
  Plus,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/features/auth/auth-context";
import { appointmentsService } from "@/features/appointments/appointments.service";
import { AppointmentFormDialog } from "@/features/appointments/appointment-form-dialog";
import { useAppointmentReminders } from "@/features/appointments/use-appointment-reminders";
import { customersRepo } from "@/data/repositories/customers.repo";
import { propertiesRepo } from "@/data/repositories/properties.repo";
import { leadsRepo } from "@/data/repositories/leads.repo";
import { usersRepo } from "@/data/repositories/users.repo";
import { toPublicUser } from "@/features/auth/auth.service";
import {
  canCreateAppointment,
  canManageAppointment,
} from "@/domain/permissions";
import { formatDateTime } from "@/domain/formatters";
import type {
  Appointment,
  AppointmentStatus,
  Customer,
  Lead,
  Property,
  PublicUser,
} from "@/domain/types";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { cn } from "@/lib/utils";

type CalendarView = "day" | "week" | "month";

function startOfDay(d: Date): Date {
  const out = new Date(d);
  out.setHours(0, 0, 0, 0);
  return out;
}

function sameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

const STATUS_BADGE: Record<
  AppointmentStatus,
  "secondary" | "success" | "default" | "destructive" | "outline"
> = {
  scheduled: "secondary",
  confirmed: "success",
  completed: "default",
  cancelled: "destructive",
  no_show: "outline",
};

export default function AppointmentsPage() {
  const { user } = useAuth();
  const dueSoon = useAppointmentReminders(user);

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [agents, setAgents] = useState<PublicUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [view, setView] = useState<CalendarView>("week");
  const [cursorDate, setCursorDate] = useState<Date>(() => startOfDay(new Date()));
  const [statusFilter, setStatusFilter] = useState("all");

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingAppt, setEditingAppt] = useState<Appointment | null>(null);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [appts, custs, props, lds, usrs] = await Promise.all([
        appointmentsService.list(user),
        customersRepo.listAll(),
        propertiesRepo.listAll(),
        leadsRepo.listAll(),
        usersRepo.listAll(),
      ]);
      setAppointments(appts);
      setCustomers(custs.filter((c) => c.active));
      setProperties(props.filter((p) => p.status !== "inactive"));
      setLeads(lds.filter((l) => l.active));
      setAgents(
        usrs
          .filter(
            (u) => u.active && (u.role === "agent" || u.role === "sales_manager")
          )
          .map(toPublicUser)
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load appointments."
      );
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const customerMap = useMemo(
    () => new Map(customers.map((c) => [c.id, c.name])),
    [customers]
  );
  const agentMap = useMemo(
    () => new Map(agents.map((a) => [a.id, a.name])),
    [agents]
  );
  const propertyMap = useMemo(
    () => new Map(properties.map((p) => [p.id, p.title])),
    [properties]
  );

  const visibleAppointments = useMemo(() => {
    return appointments.filter((a) =>
      statusFilter === "all" ? true : a.status === statusFilter
    );
  }, [appointments, statusFilter]);

  const navigate = (dir: -1 | 1) => {
    const next = new Date(cursorDate);
    if (view === "day") next.setDate(next.getDate() + dir);
    else if (view === "week") next.setDate(next.getDate() + dir * 7);
    else next.setMonth(next.getMonth() + dir);
    setCursorDate(startOfDay(next));
  };

  const daysToShow = useMemo(() => {
    if (view === "day") return [cursorDate];
    if (view === "week") {
      const d = new Date(cursorDate);
      const dayOfWeek = d.getDay(); // 0=Sun
      d.setDate(d.getDate() - dayOfWeek);
      return Array.from({ length: 7 }, (_, i) => {
        const item = new Date(d);
        item.setDate(d.getDate() + i);
        return item;
      });
    }
    // Month grid
    const year = cursorDate.getFullYear();
    const month = cursorDate.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = first.getDay();
    const startCell = new Date(year, month, 1 - startOffset);
    return Array.from({ length: 35 }, (_, i) => {
      const item = new Date(startCell);
      item.setDate(startCell.getDate() + i);
      return item;
    });
  }, [view, cursorDate]);

  const rangeLabel = useMemo(() => {
    if (view === "day") {
      return cursorDate.toLocaleDateString("en-GB", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      });
    }
    if (view === "week") {
      const first = daysToShow[0]!;
      const last = daysToShow[6]!;
      return `${first.toLocaleDateString("en-GB", { day: "numeric", month: "short" })} – ${last.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`;
    }
    return cursorDate.toLocaleDateString("en-GB", {
      month: "long",
      year: "numeric",
    });
  }, [view, cursorDate, daysToShow]);

  return (
    <AppShell
      section="appointments"
      title="Appointments"
      subtitle="Day, week, and month calendar with agent/property conflict prevention"
      actions={
        user &&
        canCreateAppointment(user) && (
          <Button
            onClick={() => {
              setEditingAppt(null);
              setDialogOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Schedule Appointment
          </Button>
        )
      }
    >
      {loading ? (
        <LoadingState message="Loading calendar..." />
      ) : error ? (
        <ErrorState message={error} />
      ) : (
        <div className="space-y-4">
          {dueSoon.length > 0 && (
            <Alert variant="info">
              <BellRing className="h-4 w-4" />
              <AlertTitle>
                In-App Reminder ({dueSoon.length} starting within 60 minutes)
              </AlertTitle>
              <AlertDescription>
                {dueSoon
                  .map(
                    (a) =>
                      `${a.type.toUpperCase()} with ${customerMap.get(a.customerId) ?? "Customer"} at ${formatDateTime(a.start)}`
                  )
                  .join(" · ")}
              </AlertDescription>
            </Alert>
          )}

          {actionError && (
            <Alert variant="destructive">
              <AlertDescription>{actionError}</AlertDescription>
            </Alert>
          )}

          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => navigate(-1)}
                  aria-label="Previous"
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCursorDate(startOfDay(new Date()))}
                >
                  Today
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  onClick={() => navigate(1)}
                  aria-label="Next"
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
                <span className="ml-2 text-sm font-semibold">{rangeLabel}</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-40">
                    <SelectValue placeholder="All statuses" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All statuses</SelectItem>
                    <SelectItem value="scheduled">Scheduled</SelectItem>
                    <SelectItem value="confirmed">Confirmed</SelectItem>
                    <SelectItem value="completed">Completed</SelectItem>
                    <SelectItem value="cancelled">Cancelled</SelectItem>
                    <SelectItem value="no_show">No Show</SelectItem>
                  </SelectContent>
                </Select>

                <div className="flex rounded-lg border bg-background p-0.5">
                  {(["day", "week", "month"] as CalendarView[]).map((mode) => (
                    <Button
                      key={mode}
                      size="sm"
                      variant={view === mode ? "default" : "ghost"}
                      className="capitalize"
                      onClick={() => setView(mode)}
                    >
                      {mode}
                    </Button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {view === "month" ? (
            <div className="grid grid-cols-7 gap-2">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div
                  key={d}
                  className="px-2 text-center text-xs font-medium text-muted-foreground"
                >
                  {d}
                </div>
              ))}
              {daysToShow.map((day) => {
                const dayAppts = visibleAppointments.filter((a) =>
                  sameLocalDay(new Date(a.start), day)
                );
                const isCurrentMonth =
                  day.getMonth() === cursorDate.getMonth();
                const isToday = sameLocalDay(day, new Date());

                return (
                  <Card
                    key={day.toISOString()}
                    className={cn(
                      "min-h-[110px]",
                      !isCurrentMonth && "opacity-50",
                      isToday && "border-primary"
                    )}
                  >
                    <CardContent className="p-2">
                      <div className="mb-1 text-right text-xs font-semibold">
                        {day.getDate()}
                      </div>
                      <div className="space-y-1">
                        {dayAppts.slice(0, 3).map((a) => (
                          <button
                            key={a.id}
                            type="button"
                            onClick={() => {
                              if (user && canManageAppointment(user, a)) {
                                setEditingAppt(a);
                                setDialogOpen(true);
                              }
                            }}
                            className="block w-full cursor-pointer truncate rounded bg-primary/10 px-1.5 py-0.5 text-left text-[11px] font-medium text-primary hover:bg-primary/20"
                          >
                            {new Date(a.start).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}{" "}
                            {customerMap.get(a.customerId) ?? a.type}
                          </button>
                        ))}
                        {dayAppts.length > 3 && (
                          <div className="text-[10px] text-muted-foreground">
                            +{dayAppts.length - 3} more
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          ) : (
            <div
              className={cn(
                "grid gap-4",
                view === "week" ? "md:grid-cols-2 xl:grid-cols-7" : "grid-cols-1"
              )}
            >
              {daysToShow.map((day) => {
                const dayAppts = visibleAppointments.filter((a) =>
                  sameLocalDay(new Date(a.start), day)
                );
                const isToday = sameLocalDay(day, new Date());

                return (
                  <Card
                    key={day.toISOString()}
                    className={cn(isToday && "border-primary")}
                  >
                    <CardHeader className="p-3 pb-2">
                      <CardTitle className="flex items-center justify-between text-xs font-semibold">
                        <span>
                          {day.toLocaleDateString("en-GB", {
                            weekday: "short",
                            day: "numeric",
                            month: "short",
                          })}
                        </span>
                        <Badge variant="secondary">{dayAppts.length}</Badge>
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-2 p-3 pt-0">
                      {dayAppts.length === 0 ? (
                        <p className="py-4 text-center text-xs text-muted-foreground">
                          No bookings
                        </p>
                      ) : (
                        dayAppts.map((a) => {
                          const manageable =
                            user && canManageAppointment(user, a);
                          return (
                            <div
                              key={a.id}
                              className="space-y-1.5 rounded-lg border bg-background p-2.5 text-xs"
                            >
                              <div className="flex items-center justify-between gap-1">
                                <Badge
                                  variant={STATUS_BADGE[a.status]}
                                  className="capitalize"
                                >
                                  {a.status.replace("_", " ")}
                                </Badge>
                                {manageable && (
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-6 w-6"
                                    onClick={() => {
                                      setEditingAppt(a);
                                      setDialogOpen(true);
                                    }}
                                    title="Edit / Reschedule"
                                  >
                                    <Edit2 className="h-3.5 w-3.5" />
                                  </Button>
                                )}
                              </div>
                              <div className="font-medium capitalize">
                                {a.type}:{" "}
                                {customerMap.get(a.customerId) ?? "Customer"}
                              </div>
                              <div className="flex items-center gap-1 text-muted-foreground">
                                <Clock className="h-3 w-3 shrink-0" />
                                <span>
                                  {new Date(a.start).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}{" "}
                                  –{" "}
                                  {new Date(a.end).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                </span>
                              </div>
                              <div className="flex items-center gap-1 text-muted-foreground">
                                <MapPin className="h-3 w-3 shrink-0" />
                                <span className="truncate">{a.location}</span>
                              </div>
                              {a.propertyId && (
                                <div className="truncate text-[11px] text-primary">
                                  {propertyMap.get(a.propertyId)}
                                </div>
                              )}
                              <div className="text-[11px] text-muted-foreground">
                                Agent: {agentMap.get(a.agentId) ?? "—"}
                              </div>
                              {manageable &&
                                (a.status === "scheduled" ||
                                  a.status === "confirmed") && (
                                  <div className="flex gap-1 pt-1">
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="h-6 px-2 text-[11px]"
                                      onClick={async () => {
                                        setActionError(null);
                                        try {
                                          await appointmentsService.updateStatus(
                                            user,
                                            a.id,
                                            "completed"
                                          );
                                          await loadData();
                                        } catch (err) {
                                          setActionError(
                                            err instanceof Error
                                              ? err.message
                                              : "Update failed."
                                          );
                                        }
                                      }}
                                    >
                                      Complete
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-6 px-2 text-[11px] text-destructive"
                                      onClick={async () => {
                                        setActionError(null);
                                        try {
                                          await appointmentsService.updateStatus(
                                            user,
                                            a.id,
                                            "cancelled"
                                          );
                                          await loadData();
                                        } catch (err) {
                                          setActionError(
                                            err instanceof Error
                                              ? err.message
                                              : "Cancel failed."
                                          );
                                        }
                                      }}
                                    >
                                      Cancel
                                    </Button>
                                  </div>
                                )}
                            </div>
                          );
                        })
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}

          {visibleAppointments.length === 0 && (
            <EmptyState
              title="No appointments in view"
              description="Schedule a property viewing, call, or client meeting."
              action={
                <CalendarIcon className="h-5 w-5 text-muted-foreground" />
              }
            />
          )}
        </div>
      )}

      {user && (
        <AppointmentFormDialog
          open={dialogOpen}
          onOpenChange={setDialogOpen}
          currentUser={user}
          customers={customers}
          agents={agents}
          properties={properties}
          leads={leads}
          existingAppointments={appointments}
          editingAppointment={editingAppt}
          onSaved={loadData}
        />
      )}
    </AppShell>
  );
}
