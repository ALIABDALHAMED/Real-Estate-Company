import React from "react";
import { AlertCircle, Inbox, Loader2, ShieldAlert } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

export function LoadingState({ message = "Loading data..." }: { message?: string }) {
  return (
    <div className="flex min-h-[240px] flex-col items-center justify-center gap-3 text-muted-foreground">
      <Loader2 className="h-6 w-6 animate-spin text-primary" />
      <p className="text-sm">{message}</p>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className="border-dashed">
      <CardContent className="flex flex-col items-center justify-center py-12 text-center">
        <div className="mb-3 rounded-full bg-muted p-3 text-muted-foreground">
          <Inbox className="h-6 w-6" />
        </div>
        <h3 className="text-base font-semibold">{title}</h3>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">
          {description}
        </p>
        {action && <div className="mt-4">{action}</div>}
      </CardContent>
    </Card>
  );
}

export function ErrorState({
  title = "Something went wrong",
  message,
  action,
}: {
  title?: string;
  message: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className="border-destructive/40">
      <CardContent className="flex flex-col items-center justify-center py-10 text-center">
        <div className="mb-3 rounded-full bg-red-100 p-3 text-red-700 dark:bg-red-950/60 dark:text-red-300">
          <AlertCircle className="h-6 w-6" />
        </div>
        <h3 className="text-base font-semibold">{title}</h3>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">{message}</p>
        {action && <div className="mt-4">{action}</div>}
      </CardContent>
    </Card>
  );
}

export function AccessDeniedState({
  message = "Your current role does not have permission to view this section.",
}: {
  message?: string;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center justify-center py-12 text-center">
        <div className="mb-3 rounded-full bg-amber-100 p-3 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
          <ShieldAlert className="h-6 w-6" />
        </div>
        <h3 className="text-base font-semibold">Access Restricted</h3>
        <p className="mt-1 max-w-md text-sm text-muted-foreground">{message}</p>
      </CardContent>
    </Card>
  );
}
