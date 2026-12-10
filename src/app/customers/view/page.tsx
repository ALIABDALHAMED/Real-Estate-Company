"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, Mail, MapPin, MessageSquarePlus, Phone } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/features/auth/auth-context";
import {
  customersService,
  type CustomerProfileData,
} from "@/features/customers/customers.service";
import { InteractionFormDialog } from "@/features/interactions/interaction-form-dialog";
import { usersRepo } from "@/data/repositories/users.repo";
import { canCreateInteraction } from "@/domain/permissions";
import { formatDate, formatDateTime, formatEGP } from "@/domain/formatters";
import { DEAL_STATUS_LABELS, LEAD_STATUS_LABELS } from "@/domain/rules";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/shared/page-state";

function CustomerProfileView() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id") ?? "";
  const { user } = useAuth();

  const [profile, setProfile] = useState<CustomerProfileData | null>(null);
  const [agentName, setAgentName] = useState<string>("Unassigned");
  const [userMap, setUserMap] = useState<Map<string, string>>(new Map());
  const [timelineFilter, setTimelineFilter] = useState<"all" | "complaints">("all");
  const [interactionOpen, setInteractionOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    if (!id) {
      setError("Missing customer ID.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [data, allUsers] = await Promise.all([
        customersService.getProfile(user, id),
        usersRepo.listAll(),
      ]);
      setProfile(data);
      const uMap = new Map(allUsers.map((u) => [u.id, u.name]));
      setUserMap(uMap);
      setAgentName(
        data.customer.assignedAgentId
          ? uMap.get(data.customer.assignedAgentId) ?? "Unassigned"
          : "Unassigned"
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load customer.");
    } finally {
      setLoading(false);
    }
  }, [user, id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <LoadingState message="Loading customer profile..." />;
  if (error || !profile) {
    return (
      <ErrorState
        message={error ?? "Customer not found."}
        action={
          <Button asChild variant="outline">
            <Link href="/customers">Back to Customers</Link>
          </Button>
        }
      />
    );
  }

  const { customer, leads, deals, appointments, interactions } = profile;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Button asChild variant="outline" size="sm">
          <Link href="/customers">
            <ArrowLeft className="h-4 w-4" />
            All Customers
          </Link>
        </Button>
        <Badge variant={customer.active ? "success" : "outline"}>
          {customer.active ? "Active" : "Inactive"}
        </Badge>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-xl">{customer.name}</CardTitle>
              <CardDescription>
                Assigned Agent: {agentName} · Preferred:{" "}
                <span className="capitalize">{customer.preferredContact.replace("_", " ")}</span>
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {customer.types.map((t) => (
                <Badge key={t} variant="secondary" className="capitalize">
                  {t}
                </Badge>
              ))}
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm sm:grid-cols-3">
          <div className="flex items-center gap-2 text-muted-foreground">
            <Phone className="h-4 w-4 shrink-0" />
            <span>
              {customer.phone}
              {customer.altPhone ? ` / ${customer.altPhone}` : ""}
            </span>
          </div>
          <div className="flex items-center gap-2 text-muted-foreground">
            <Mail className="h-4 w-4 shrink-0" />
            <span>{customer.email}</span>
          </div>
          <div className="flex items-center gap-2 text-muted-foreground">
            <MapPin className="h-4 w-4 shrink-0" />
            <span>{customer.address || "No address provided"}</span>
          </div>
          {customer.notes && (
            <div className="rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground sm:col-span-3">
              <strong className="text-foreground">Notes:</strong> {customer.notes}
            </div>
          )}
        </CardContent>
      </Card>

      <Tabs defaultValue="timeline">
        <TabsList>
          <TabsTrigger value="timeline">
            Timeline ({interactions.length})
          </TabsTrigger>
          <TabsTrigger value="leads">Leads ({leads.length})</TabsTrigger>
          {user?.role !== "support" && (
            <TabsTrigger value="deals">Deals ({deals.length})</TabsTrigger>
          )}
          <TabsTrigger value="appointments">
            Appointments ({appointments.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="timeline" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <Button
                size="sm"
                variant={timelineFilter === "all" ? "default" : "outline"}
                onClick={() => setTimelineFilter("all")}
              >
                All ({interactions.length})
              </Button>
              <Button
                size="sm"
                variant={timelineFilter === "complaints" ? "default" : "outline"}
                onClick={() => setTimelineFilter("complaints")}
              >
                Complaints (
                {interactions.filter((i) => i.type === "complaint").length})
              </Button>
            </div>
            {user && canCreateInteraction(user, customer) && (
              <Button size="sm" onClick={() => setInteractionOpen(true)}>
                <MessageSquarePlus className="h-4 w-4" />
                Log Interaction / Complaint
              </Button>
            )}
          </div>

          {interactions.filter(
            (i) => timelineFilter === "all" || i.type === "complaint"
          ).length === 0 ? (
            <EmptyState
              title="No interactions logged"
              description="Customer calls, viewings, notes, and complaints appear here."
            />
          ) : (
            <div className="space-y-3">
              {interactions
                .filter(
                  (i) => timelineFilter === "all" || i.type === "complaint"
                )
                .map((item) => (
                  <Card key={item.id}>
                    <CardContent className="p-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={
                              item.type === "complaint"
                                ? "destructive"
                                : "secondary"
                            }
                            className="capitalize"
                          >
                            {item.type}
                          </Badge>
                          <span className="text-xs text-muted-foreground">
                            by {userMap.get(item.userId) ?? "Staff"}
                          </span>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {formatDateTime(item.date)}
                        </span>
                      </div>
                      <p className="mt-2 text-sm">{item.description}</p>
                      <div className="mt-1 flex flex-wrap gap-4 text-xs text-muted-foreground">
                        <span>Outcome: {item.outcome}</span>
                        {item.nextFollowUp && (
                          <span>
                            Next follow-up: {formatDateTime(item.nextFollowUp)}
                          </span>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="leads">
          {leads.length === 0 ? (
            <EmptyState
              title="No leads for this customer"
              description="Leads linked to this customer will appear here."
            />
          ) : (
            <div className="space-y-3">
              {leads.map((l) => (
                <Card key={l.id}>
                  <CardContent className="flex items-center justify-between gap-3 p-4">
                    <div>
                      <Link
                        href={`/leads/view?id=${l.id}`}
                        className="font-medium text-primary hover:underline"
                      >
                        {l.title}
                      </Link>
                      <div className="text-xs text-muted-foreground">
                        Source: {l.source} · {l.listingType.toUpperCase()}
                      </div>
                    </div>
                    <Badge variant="outline">
                      {LEAD_STATUS_LABELS[l.status]}
                    </Badge>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {user?.role !== "support" && (
          <TabsContent value="deals">
            {deals.length === 0 ? (
              <EmptyState
                title="No deals for this customer"
                description="Active or closed deals involving this customer appear here."
              />
            ) : (
              <div className="space-y-3">
                {deals.map((d) => (
                  <Card key={d.id}>
                    <CardContent className="flex items-center justify-between gap-3 p-4">
                      <div>
                        <div className="font-medium">
                          {d.type === "sale" ? "Sale Deal" : "Rental Deal"} ·{" "}
                          {formatEGP(d.value)}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          Commission: {formatEGP(d.commissionAmount)} · Expected{" "}
                          {formatDate(d.expectedClose)}
                        </div>
                      </div>
                      <Badge variant="outline">
                        {DEAL_STATUS_LABELS[d.status]}
                      </Badge>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        )}

        <TabsContent value="appointments">
          {appointments.length === 0 ? (
            <EmptyState
              title="No appointments scheduled"
              description="Upcoming and past appointments for this customer appear here."
            />
          ) : (
            <div className="space-y-3">
              {appointments.map((a) => (
                <Card key={a.id}>
                  <CardContent className="flex items-center justify-between gap-3 p-4">
                    <div>
                      <div className="font-medium capitalize">
                        {a.type} — {a.location}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {formatDateTime(a.start)}
                      </div>
                    </div>
                    <Badge variant="outline" className="capitalize">
                      {a.status.replace("_", " ")}
                    </Badge>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {user && (
        <InteractionFormDialog
          open={interactionOpen}
          onOpenChange={setInteractionOpen}
          currentUser={user}
          customerId={customer.id}
          customerName={customer.name}
          onSaved={load}
        />
      )}
    </div>
  );
}

export default function CustomerViewPage() {
  return (
    <AppShell
      section="customers"
      title="Customer Profile"
      subtitle="Contact details, timeline, leads, deals, and appointments"
    >
      <Suspense fallback={<LoadingState message="Loading customer..." />}>
        <CustomerProfileView />
      </Suspense>
    </AppShell>
  );
}
