"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Building2, Info, KeyRound, Loader2, Lock } from "lucide-react";
import { loginSchema } from "@/domain/schemas";
import { DEMO_ACCOUNTS } from "@/data/seed";
import { useAuth } from "@/features/auth/auth-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";

interface LoginFormValues {
  email: string;
  password: string;
}

export default function LoginPage() {
  const router = useRouter();
  const { user, isLoading, dbError, login } = useAuth();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  useEffect(() => {
    if (!isLoading && user) {
      router.replace("/");
    }
  }, [isLoading, user, router]);

  const onSubmit = async (values: LoginFormValues) => {
    setSubmitError(null);
    try {
      await login(values.email, values.password);
      router.replace("/");
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Unable to sign in."
      );
    }
  };

  const fillDemo = (email: string, password: string) => {
    setValue("email", email, { shouldValidate: true });
    setValue("password", password, { shouldValidate: true });
    setSubmitError(null);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="grid w-full max-w-4xl gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <CardTitle className="text-xl">Nile Crest Real Estate CRM</CardTitle>
                <CardDescription>
                  Sign in with a seeded agency account
                </CardDescription>
              </div>
            </div>

            <Alert variant="info">
              <Info className="h-4 w-4" />
              <AlertTitle>Client-Side Demo Notice</AlertTitle>
              <AlertDescription>
                All data and authentication run locally in your browser via
                IndexedDB and Web Crypto (PBKDF2). Demo permissions demonstrate
                workflows only and are not real security.
              </AlertDescription>
            </Alert>
          </CardHeader>

          <CardContent>
            {dbError ? (
              <Alert variant="destructive">
                <AlertTitle>Storage Error</AlertTitle>
                <AlertDescription>{dbError}</AlertDescription>
              </Alert>
            ) : (
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="agent@nilecrest.eg"
                    {...register("email")}
                  />
                  {errors.email && (
                    <p className="text-xs text-destructive">
                      {errors.email.message}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="password">Password</Label>
                  <Input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="••••••••"
                    {...register("password")}
                  />
                  {errors.password && (
                    <p className="text-xs text-destructive">
                      {errors.password.message}
                    </p>
                  )}
                </div>

                {submitError && (
                  <Alert variant="destructive">
                    <AlertDescription>{submitError}</AlertDescription>
                  </Alert>
                )}

                <Button
                  type="submit"
                  className="w-full"
                  disabled={isLoading || isSubmitting}
                >
                  {isSubmitting || isLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Signing in...
                    </>
                  ) : (
                    <>
                      <Lock className="h-4 w-4" />
                      Sign In
                    </>
                  )}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="h-4 w-4 text-primary" />
              Demo Role Accounts
            </CardTitle>
            <CardDescription>
              Click any role to populate credentials (no public registration).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.role}
                type="button"
                onClick={() => fillDemo(acc.email, acc.password)}
                className="flex w-full cursor-pointer flex-col rounded-lg border bg-background p-3 text-left transition-colors hover:border-primary/50 hover:bg-accent/40"
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <span className="text-sm font-medium">{acc.name}</span>
                  <Badge variant="secondary">{acc.label}</Badge>
                </div>
                <span className="mt-1 text-xs text-muted-foreground">
                  {acc.email}
                </span>
                <span className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                  Pass: {acc.password}
                </span>
              </button>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
