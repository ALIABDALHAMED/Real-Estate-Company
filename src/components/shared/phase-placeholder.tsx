"use client";

import React from "react";
import { AppShell } from "@/components/layout/app-shell";
import type { NavSection } from "@/domain/permissions";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export function PhasePlaceholder({
  section,
  title,
  subtitle,
  phaseLabel,
  description,
}: {
  section: NavSection;
  title: string;
  subtitle: string;
  phaseLabel: string;
  description: string;
}) {
  return (
    <AppShell section={section} title={title} subtitle={subtitle}>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">{title} Module</CardTitle>
          <Badge variant="secondary">{phaseLabel}</Badge>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">{description}</p>
        </CardContent>
      </Card>
    </AppShell>
  );
}
