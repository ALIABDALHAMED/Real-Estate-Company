"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  MapPin,
  Trash2,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/features/auth/auth-context";
import {
  propertiesService,
  type PropertyDetailData,
} from "@/features/properties/properties.service";
import { compressPropertyImage } from "@/features/properties/image-utils";
import { canManageProperties } from "@/domain/permissions";
import { formatDate, formatDateTime, formatEGP } from "@/domain/formatters";
import { DEAL_STATUS_LABELS, LEAD_STATUS_LABELS } from "@/domain/rules";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from "@/components/shared/page-state";

function PropertyDetailView() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id") ?? "";
  const { user } = useAuth();

  const [detail, setDetail] = useState<PropertyDetailData | null>(null);
  const [imageUrls, setImageUrls] = useState<Array<{ id: string; url: string; fileName: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    if (!id) {
      setError("Missing property ID.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await propertiesService.getDetail(user, id);
      setDetail(data);
      const urls = data.images.map((img) => ({
        id: img.id,
        url: URL.createObjectURL(img.blob),
        fileName: img.fileName,
      }));
      setImageUrls((prev) => {
        prev.forEach((u) => URL.revokeObjectURL(u.url));
        return urls;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load property.");
    } finally {
      setLoading(false);
    }
  }, [user, id]);

  useEffect(() => {
    void load();
    return () => {
      setImageUrls((prev) => {
        prev.forEach((u) => URL.revokeObjectURL(u.url));
        return [];
      });
    };
  }, [load]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!user || !detail || files.length === 0) return;

    setUploading(true);
    setUploadError(null);
    try {
      for (const file of files) {
        const compressed = await compressPropertyImage(file);
        await propertiesService.addImage(user, detail.property.id, compressed);
      }
      await load();
    } catch (err) {
      setUploadError(
        err instanceof Error ? err.message : "Image upload failed."
      );
    } finally {
      setUploading(false);
    }
  };

  if (loading) return <LoadingState message="Loading property details..." />;
  if (error || !detail) {
    return (
      <ErrorState
        message={error ?? "Property not found."}
        action={
          <Button asChild variant="outline">
            <Link href="/properties">Back to Properties</Link>
          </Button>
        }
      />
    );
  }

  const { property, owner, agent, deals, appointments, matchingLeads } = detail;
  const canManage = user ? canManageProperties(user) : false;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Button asChild variant="outline" size="sm">
          <Link href="/properties">
            <ArrowLeft className="h-4 w-4" />
            All Properties
          </Link>
        </Button>
        <div className="flex gap-2">
          <Badge variant="secondary" className="uppercase">
            {property.listingType}
          </Badge>
          <Badge variant="outline" className="capitalize">
            {property.status}
          </Badge>
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle className="text-xl">{property.title}</CardTitle>
              <CardDescription className="mt-1 flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5" />
                {property.address}, {property.district}, {property.city}
              </CardDescription>
            </div>
            <div className="text-left sm:text-right">
              <div className="text-2xl font-semibold text-primary">
                {formatEGP(property.price)}
              </div>
              {property.listingType === "rent" && property.rentPeriod && (
                <div className="text-xs text-muted-foreground capitalize">
                  per {property.rentPeriod}
                </div>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {property.description}
          </p>
          <div className="grid gap-3 rounded-lg bg-muted/40 p-4 text-sm sm:grid-cols-3 lg:grid-cols-6">
            <div>
              <span className="text-xs text-muted-foreground">Type</span>
              <div className="font-medium capitalize">{property.type}</div>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">Area</span>
              <div className="font-medium">{property.area} m²</div>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">Bedrooms</span>
              <div className="font-medium">{property.bedrooms ?? "—"}</div>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">Bathrooms</span>
              <div className="font-medium">{property.bathrooms ?? "—"}</div>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">Floor</span>
              <div className="font-medium">{property.floor ?? "—"}</div>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">Agent</span>
              <div className="font-medium">{agent?.name ?? "—"}</div>
            </div>
          </div>
          {owner && (
            <div className="text-xs text-muted-foreground">
              Owner:{" "}
              <Link
                href={`/customers/view?id=${owner.id}`}
                className="font-medium text-primary hover:underline"
              >
                {owner.name}
              </Link>{" "}
              ({owner.phone})
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle className="text-base">
              Property Images ({imageUrls.length}/10)
            </CardTitle>
            <CardDescription>
              JPEG, PNG, or WebP compressed locally in browser IndexedDB.
            </CardDescription>
          </div>
          {canManage && (
            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-medium text-primary-foreground hover:bg-primary/90">
              <ImagePlus className="h-4 w-4" />
              {uploading ? "Compressing..." : "Upload Images"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                disabled={uploading}
                onChange={handleUpload}
                className="hidden"
              />
            </label>
          )}
        </CardHeader>
        <CardContent className="space-y-3">
          {uploadError && (
            <Alert variant="destructive">
              <AlertDescription>{uploadError}</AlertDescription>
            </Alert>
          )}

          {imageUrls.length === 0 ? (
            <EmptyState
              title="No images uploaded"
              description="Upload JPEG, PNG, or WebP images to build this property's gallery."
            />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {imageUrls.map((img, idx) => (
                <div
                  key={img.id}
                  className="overflow-hidden rounded-lg border bg-background"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img.url}
                    alt={img.fileName}
                    className="h-44 w-full object-cover"
                  />
                  {canManage && (
                    <div className="flex items-center justify-between px-2.5 py-1.5">
                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={idx === 0}
                          onClick={async () => {
                            await propertiesService.moveImage(
                              user,
                              property.id,
                              img.id,
                              "left"
                            );
                            await load();
                          }}
                          title="Move left"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          disabled={idx === imageUrls.length - 1}
                          onClick={async () => {
                            await propertiesService.moveImage(
                              user,
                              property.id,
                              img.id,
                              "right"
                            );
                            await load();
                          }}
                          title="Move right"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </Button>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={async () => {
                          await propertiesService.deleteImage(user, img.id);
                          await load();
                        }}
                        title="Remove image"
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Matching Leads ({matchingLeads.length})
            </CardTitle>
            <CardDescription>
              Active leads matching listing type, location, and budget range.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {matchingLeads.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No matching active leads right now.
              </p>
            ) : (
              matchingLeads.map((l) => (
                <div
                  key={l.id}
                  className="flex items-center justify-between rounded-lg border p-3"
                >
                  <div>
                    <Link
                      href={`/leads/view?id=${l.id}`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      {l.title}
                    </Link>
                    <div className="text-xs text-muted-foreground">
                      Budget:{" "}
                      {l.minBudget ? formatEGP(l.minBudget) : "—"} –{" "}
                      {l.maxBudget ? formatEGP(l.maxBudget) : "—"}
                    </div>
                  </div>
                  <Badge variant="outline">
                    {LEAD_STATUS_LABELS[l.status]}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Property History</CardTitle>
            <CardDescription>
              Deals and scheduled viewings for this property.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {user?.role !== "support" && deals.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-medium uppercase text-muted-foreground">
                  Deals
                </div>
                {deals.map((d) => (
                  <div
                    key={d.id}
                    className="flex items-center justify-between rounded-lg border p-2.5"
                  >
                    <div>
                      <div className="font-medium">{formatEGP(d.value)}</div>
                      <div className="text-xs text-muted-foreground">
                        Expected {formatDate(d.expectedClose)}
                      </div>
                    </div>
                    <Badge variant="outline">
                      {DEAL_STATUS_LABELS[d.status]}
                    </Badge>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs font-medium uppercase text-muted-foreground">
                Appointments
              </div>
              {appointments.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No appointments recorded.
                </p>
              ) : (
                appointments.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-center justify-between rounded-lg border p-2.5"
                  >
                    <div>
                      <div className="font-medium capitalize">{a.type}</div>
                      <div className="text-xs text-muted-foreground">
                        {formatDateTime(a.start)}
                      </div>
                    </div>
                    <Badge variant="secondary" className="capitalize">
                      {a.status.replace("_", " ")}
                    </Badge>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function PropertyViewPage() {
  return (
    <AppShell
      section="properties"
      title="Property Details"
      subtitle="Specs, gallery, history, and matching leads"
    >
      <Suspense fallback={<LoadingState message="Loading property..." />}>
        <PropertyDetailView />
      </Suspense>
    </AppShell>
  );
}
