"use client";

import { useEffect, useState } from "react";
import { appointmentsRepo } from "@/data/repositories/appointments.repo";
import { notificationsRepo } from "@/data/repositories/notifications.repo";
import type { Appointment, PublicUser } from "@/domain/types";
import { formatDateTime } from "@/domain/formatters";
import { newId } from "@/lib/crypto";

const REMINDER_WINDOW_MS = 60 * 60 * 1000; // 60 minutes ahead

export function useAppointmentReminders(user: PublicUser | null) {
  const [dueSoon, setDueSoon] = useState<Appointment[]>([]);

  useEffect(() => {
    if (!user) {
      setDueSoon([]);
      return;
    }

    let cancelled = false;

    async function check() {
      if (!user) return;
      try {
        const [appts, existingNotifs] = await Promise.all([
          appointmentsRepo.listAll(),
          notificationsRepo.listByUser(user.id),
        ]);

        const nowMs = Date.now();
        const upcoming = appts.filter((a) => {
          if (a.status !== "scheduled" && a.status !== "confirmed") return false;
          if (user.role === "agent" && a.agentId !== user.id) return false;
          const startMs = new Date(a.start).getTime();
          return startMs >= nowMs - 5 * 60 * 1000 && startMs <= nowMs + REMINDER_WINDOW_MS;
        });

        if (!cancelled) setDueSoon(upcoming);

        // Emit one in-app notification per upcoming appointment for this user
        const notifiedIds = new Set(
          existingNotifs
            .filter((n) => n.category === "appointment" && n.entityId)
            .map((n) => n.entityId!)
        );

        for (const a of upcoming) {
          if (!notifiedIds.has(a.id) && (a.agentId === user.id || user.role !== "agent")) {
            const now = new Date().toISOString();
            await notificationsRepo.create({
              id: newId(),
              createdAt: now,
              updatedAt: now,
              userId: user.id,
              title: "Upcoming Appointment Reminder",
              message: `${a.type.toUpperCase()} at ${a.location} (${formatDateTime(a.start)})`,
              category: "appointment",
              entityType: "appointment",
              entityId: a.id,
              read: false,
              actionUrl: "/appointments",
            });
          }
        }
      } catch {
        // Ignore transient reminder check errors
      }
    }

    void check();
    const timer = window.setInterval(() => void check(), 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [user]);

  return dueSoon;
}
