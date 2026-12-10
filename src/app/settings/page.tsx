"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  Info,
  Moon,
  RotateCcw,
  Sun,
  Upload,
} from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useAuth } from "@/features/auth/auth-context";
import { useTheme } from "@/components/theme-provider";
import {
  getStorageEstimate,
  requestPersistentStorage,
  type StorageEstimateInfo,
} from "@/data/storage";
import {
  exportBackupJson,
  importBackupJson,
  resetDemoDataAuthorized,
  validateAndDecodeBackup,
} from "@/data/backup";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function SettingsPage() {
  const router = useRouter();
  const { user, refreshUser } = useAuth();
  const { theme, setTheme } = useTheme();
  const [storage, setStorage] = useState<StorageEstimateInfo | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [pendingImportJson, setPendingImportJson] = useState<{
    fileName: string;
    rawJson: string;
    summary: string;
  } | null>(null);
  const [importing, setImporting] = useState(false);

  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const refreshStorage = useCallback(async () => {
    const info = await getStorageEstimate();
    setStorage(info);
  }, []);

  useEffect(() => {
    void refreshStorage();
  }, [refreshStorage]);

  const handleExport = async () => {
    if (!user || user.role !== "admin") return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const json = await exportBackupJson(user);
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `nile-crest-crm-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg("JSON backup exported (including property images).");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Export failed.");
    }
  };

  const handlePickImportFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !user || user.role !== "admin") return;
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const rawJson = await file.text();
      const decoded = validateAndDecodeBackup(rawJson);
      setPendingImportJson({
        fileName: file.name,
        rawJson,
        summary: `${decoded.properties.length} properties, ${decoded.customers.length} customers, ${decoded.leads.length} leads, ${decoded.deals.length} deals, and ${decoded.propertyImages.length} images`,
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Backup validation failed."
      );
    }
  };

  const handleConfirmImport = async () => {
    if (!user || user.role !== "admin" || !pendingImportJson) return;
    setImporting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await importBackupJson(user, pendingImportJson.rawJson);
      setPendingImportJson(null);
      await refreshUser();
      router.replace("/login");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Import failed.");
      setPendingImportJson(null);
    } finally {
      setImporting(false);
    }
  };

  const handleConfirmReset = async () => {
    if (!user || user.role !== "admin") return;
    setResetting(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await resetDemoDataAuthorized(user);
      setResetOpen(false);
      await refreshUser();
      router.replace("/login");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Reset failed.");
      setResetOpen(false);
    } finally {
      setResetting(false);
    }
  };

  return (
    <AppShell
      section="settings"
      title="Settings"
      subtitle="Appearance, IndexedDB storage, JSON backup export/import, and demo reset"
    >
      <div className="space-y-6">
        <Alert variant="warning">
          <Info className="h-4 w-4" />
          <AlertTitle>Single-Browser Demo Limitation</AlertTitle>
          <AlertDescription>
            This application is a single-browser demo deployed as a static site.
            All CRM records, user accounts, and images are stored locally in
            your browser&apos;s IndexedDB and are not shared between devices or
            users. Client-side login and role permissions demonstrate workflows
            only and are not real security.
          </AlertDescription>
        </Alert>

        {statusMsg && (
          <Alert variant="info">
            <CheckCircle2 className="h-4 w-4" />
            <AlertDescription>{statusMsg}</AlertDescription>
          </Alert>
        )}

        {errorMsg && (
          <Alert variant="destructive">
            <AlertDescription>{errorMsg}</AlertDescription>
          </Alert>
        )}

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Theme</CardTitle>
              <CardDescription>
                Choose light or dark mode for this browser.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex gap-3">
              <Button
                variant={theme === "light" ? "default" : "outline"}
                onClick={() => setTheme("light")}
              >
                <Sun className="h-4 w-4" />
                Light
              </Button>
              <Button
                variant={theme === "dark" ? "default" : "outline"}
                onClick={() => setTheme("dark")}
              >
                <Moon className="h-4 w-4" />
                Dark
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <HardDrive className="h-4 w-4" />
                IndexedDB Storage
              </CardTitle>
              <CardDescription>
                Browser persistence status and estimated quota usage.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-muted-foreground">Used</span>
                  <span className="font-medium">
                    {storage?.supported
                      ? `${formatBytes(storage.usageBytes)} / ${formatBytes(storage.quotaBytes)}`
                      : "Unavailable"}
                  </span>
                </div>
                {storage?.supported && (
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{
                        width: `${Math.max(1, storage.percentUsed)}%`,
                      }}
                    />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground">
                  Persistent storage:{" "}
                  <strong className="text-foreground">
                    {storage?.persisted === true
                      ? "Granted"
                      : storage?.persisted === false
                        ? "Best-effort"
                        : "Unknown"}
                  </strong>
                </span>
                {storage?.persisted === false && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={async () => {
                      await requestPersistentStorage();
                      await refreshStorage();
                    }}
                  >
                    Request Persistence
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {user?.role === "admin" && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Database className="h-4 w-4" />
                Backup & Demo Reset
              </CardTitle>
              <CardDescription>
                Export all records and Base64-encoded property images as JSON, or
                import a validated backup atomically. Importing or resetting logs
                you out so you can sign in with the restored accounts.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Button onClick={handleExport}>
                <Download className="h-4 w-4" />
                Export JSON Backup
              </Button>

              <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-4 py-2 text-sm font-medium shadow-xs hover:bg-accent hover:text-accent-foreground">
                <Upload className="h-4 w-4" />
                Import JSON Backup
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handlePickImportFile}
                  className="hidden"
                />
              </label>

              <Button variant="destructive" onClick={() => setResetOpen(true)}>
                <RotateCcw className="h-4 w-4" />
                Reset Demo Data
              </Button>
            </CardContent>
          </Card>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(pendingImportJson)}
        onOpenChange={(open) => {
          if (!open) setPendingImportJson(null);
        }}
        title="Overwrite All Data with Backup?"
        description={
          pendingImportJson
            ? `Validated "${pendingImportJson.fileName}" (${pendingImportJson.summary}). Confirming will replace all current IndexedDB records in one transaction.`
            : ""
        }
        confirmLabel="Restore Backup"
        destructive
        isBusy={importing}
        onConfirm={handleConfirmImport}
      />

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Reset to Fictional Demo Data?"
        description="This will erase all current records and uploaded images in IndexedDB and re-seed the initial Egyptian agency dataset."
        confirmLabel="Reset Demo Data"
        destructive
        isBusy={resetting}
        onConfirm={handleConfirmReset}
      />
    </AppShell>
  );
}
