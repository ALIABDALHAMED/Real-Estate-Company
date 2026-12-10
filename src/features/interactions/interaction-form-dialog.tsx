"use client";

import React, { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import type { InteractionType, PublicUser } from "@/domain/types";
import {
  interactionInputSchema,
  interactionsService,
  type InteractionFormInput,
} from "./interactions.service";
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

const INTERACTION_TYPES: Array<{ value: InteractionType; label: string }> = [
  { value: "call", label: "Call" },
  { value: "whatsapp", label: "WhatsApp" },
  { value: "email", label: "Email" },
  { value: "meeting", label: "Meeting" },
  { value: "viewing", label: "Viewing" },
  { value: "inquiry", label: "Inquiry" },
  { value: "complaint", label: "Complaint" },
  { value: "note", label: "Note" },
];

export function InteractionFormDialog({
  open,
  onOpenChange,
  currentUser,
  customerId,
  customerName,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentUser: PublicUser;
  customerId: string;
  customerName: string;
  onSaved: () => Promise<void> | void;
}) {
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<InteractionFormInput>({
    resolver: zodResolver(interactionInputSchema),
    defaultValues: {
      customerId,
      type: "call",
      date: new Date().toISOString().slice(0, 16),
      description: "",
      outcome: "",
      nextFollowUp: "",
    },
  });

  useEffect(() => {
    if (!open) return;
    setError(null);
    reset({
      customerId,
      type: "call",
      date: new Date().toISOString().slice(0, 16),
      description: "",
      outcome: "",
      nextFollowUp: "",
    });
  }, [open, customerId, reset]);

  const type = watch("type");

  const onSubmit = async (values: InteractionFormInput) => {
    setError(null);
    try {
      await interactionsService.create(currentUser, values);
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to log interaction."
      );
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Log Interaction or Complaint</DialogTitle>
          <DialogDescription>
            Record a communication or service complaint for {customerName}.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Type</Label>
              <Select
                value={type}
                onValueChange={(v) =>
                  setValue("type", v as InteractionType, {
                    shouldValidate: true,
                  })
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INTERACTION_TYPES.map((t) => (
                    <SelectItem key={t.value} value={t.value}>
                      {t.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="int-date">Date & Time</Label>
              <Input
                id="int-date"
                type="datetime-local"
                {...register("date")}
              />
              {errors.date && (
                <p className="text-xs text-destructive">{errors.date.message}</p>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="int-desc">Description</Label>
            <Textarea
              id="int-desc"
              placeholder="Summary of conversation, inquiry, or complaint..."
              {...register("description")}
            />
            {errors.description && (
              <p className="text-xs text-destructive">
                {errors.description.message}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="int-outcome">Outcome</Label>
              <Input
                id="int-outcome"
                placeholder="e.g. Scheduled viewing, escalated"
                {...register("outcome")}
              />
              {errors.outcome && (
                <p className="text-xs text-destructive">
                  {errors.outcome.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="int-followup">Next Follow-Up (optional)</Label>
              <Input
                id="int-followup"
                type="datetime-local"
                {...register("nextFollowUp")}
              />
            </div>
          </div>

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
              {isSubmitting ? "Saving..." : "Save Entry"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
