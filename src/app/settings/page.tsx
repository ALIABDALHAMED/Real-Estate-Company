"use client";

import React, { useEffect, useState } from "react";
import { Info, Moon, Sun } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { useTheme } from "@/components/theme-provider";
import { getStorageEstimate, type StorageEstimateInfo } from "@/data/storage";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const [storage, setStorage] = useState<StorageEstimateInfo | null>(null);

  useEffect(() => {
    void getStorageEstimate().then(setStorage);
  }, []);

  return (
    <AppShell
      section="settings"
      title="Settings"
      subtitle="Appearance, browser storage status, and demo environment info"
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

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Appearance</CardTitle>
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
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">IndexedDB Storage</CardTitle>
                <CardDescription>
                  JSON backup export/import and demo reset arrive in Phase 2.
                </CardDescription>
              </div>
              <Badge variant="secondary">Phase 2</Badge>
            </CardHeader>
            <CardContent className="space-y-1.5 text-sm">
              <div>
                <span className="text-muted-foreground">Usage: </span>
                <span className="font-medium">
                  {storage?.supported
                    ? `${(storage.usageBytes / 1024).toFixed(1)} KB`
                    : "Estimate unavailable"}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground">Persistent storage: </span>
                <span className="font-medium">
                  {storage?.persisted === true
                    ? "Granted"
                    : storage?.persisted === false
                      ? "Best-effort"
                      : "Unknown"}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
