import type {
  Appointment,
  Deal,
  DealStatus,
  Lead,
  LeadStatus,
  Property,
  Task,
} from "./types";

export class BusinessRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BusinessRuleError";
  }
}

export const LEAD_PIPELINE_ORDER: LeadStatus[] = [
  "new",
  "contacted",
  "qualified",
  "property_matching",
  "viewing_scheduled",
  "negotiation",
  "won",
  "lost",
];

export const LEAD_STATUS_LABELS: Record<LeadStatus, string> = {
  new: "New",
  contacted: "Contacted",
  qualified: "Qualified",
  property_matching: "Property Matching",
  viewing_scheduled: "Viewing Scheduled",
  negotiation: "Negotiation",
  won: "Won",
  lost: "Lost",
};

export const DEAL_STATUS_LABELS: Record<DealStatus, string> = {
  open: "Open",
  negotiation: "Negotiation",
  pending_approval: "Pending Approval",
  contract_signed: "Contract Signed",
  completed: "Completed",
  cancelled: "Cancelled",
  lost: "Lost",
};

export const ACTIVE_EXCLUSIVE_DEAL_STATUSES: ReadonlySet<DealStatus> = new Set([
  "pending_approval",
  "contract_signed",
]);

export const UNFINISHED_DEAL_STATUSES: ReadonlySet<DealStatus> = new Set([
  "open",
  "negotiation",
  "pending_approval",
  "contract_signed",
]);

export const MANUAL_LEAD_STAGES: LeadStatus[] = LEAD_PIPELINE_ORDER.filter(
  (s) => s !== "won"
);

export function validateLeadTransition(
  toStatus: LeadStatus,
  lostReason?: string
): void {
  if (toStatus === "won") {
    throw new BusinessRuleError(
      "Leads become Won only through deal completion, not manual stage changes."
    );
  }
  if (toStatus === "lost" && (!lostReason || lostReason.trim().length < 3)) {
    throw new BusinessRuleError(
      "A lost reason is required when marking a lead as Lost."
    );
  }
}

export function validateDealTransition(params: {
  deal: Deal;
  toStatus: DealStatus;
  canApprove: boolean;
  existingDealsForProperty: Deal[];
  property: Property;
}): void {
  const { deal, toStatus, canApprove, existingDealsForProperty, property } =
    params;

  if (deal.status === toStatus) return;

  if (
    deal.status === "completed" ||
    deal.status === "cancelled" ||
    deal.status === "lost"
  ) {
    throw new BusinessRuleError(
      `Cannot transition a deal that is already ${DEAL_STATUS_LABELS[deal.status]}.`
    );
  }

  if (
    (toStatus === "cancelled" || toStatus === "lost") &&
    !UNFINISHED_DEAL_STATUSES.has(deal.status)
  ) {
    throw new BusinessRuleError(
      "Only unfinished deals can be marked Cancelled or Lost."
    );
  }

  if (toStatus === "contract_signed" || toStatus === "completed") {
    if (!canApprove) {
      throw new BusinessRuleError(
        "Only a Sales Manager or Admin can approve or complete a deal."
      );
    }
  }

  if (toStatus === "completed" && deal.status !== "contract_signed") {
    throw new BusinessRuleError(
      "A deal must be in Contract Signed before it can be completed."
    );
  }

  if (toStatus === "contract_signed" && deal.status !== "pending_approval") {
    throw new BusinessRuleError(
      "A deal must pass through Pending Approval before Contract Signed."
    );
  }

  if (ACTIVE_EXCLUSIVE_DEAL_STATUSES.has(toStatus)) {
    const conflicting = existingDealsForProperty.find(
      (other) =>
        other.id !== deal.id && ACTIVE_EXCLUSIVE_DEAL_STATUSES.has(other.status)
    );
    if (conflicting) {
      throw new BusinessRuleError(
        "This property already has an active deal in Pending Approval or Contract Signed."
      );
    }
    if (
      toStatus === "pending_approval" &&
      property.status !== "available" &&
      !(property.status === "reserved" && deal.reservedProperty)
    ) {
      throw new BusinessRuleError(
        `Property must be Available to reserve for approval (current status: ${property.status}).`
      );
    }
  }

  if (deal.type === "rent") {
    if (!deal.leaseStart || !deal.leaseEnd) {
      throw new BusinessRuleError(
        "Rental deals require both lease start and lease end dates."
      );
    }
    if (new Date(deal.leaseEnd) <= new Date(deal.leaseStart)) {
      throw new BusinessRuleError(
        "Lease end date must be after the lease start date."
      );
    }
  }
}

/**
 * Determines if cancelling or losing `deal` should release `property` back to `available`.
 * Fix #2: Only releases the property if THIS deal was the one that reserved it.
 */
export function shouldReleasePropertyOnDealClose(
  deal: Pick<Deal, "reservedProperty">,
  property: Pick<Property, "status">
): boolean {
  return Boolean(deal.reservedProperty) && property.status === "reserved";
}

export function calculateCommissionAmount(
  value: number,
  commissionRatePercent: number
): number {
  if (!Number.isFinite(value) || !Number.isFinite(commissionRatePercent)) {
    return 0;
  }
  return Math.round((value * commissionRatePercent) / 100);
}

export function calculateLeadConversionRate(leads: Pick<Lead, "status">[]): number {
  let won = 0;
  let lost = 0;
  for (const lead of leads) {
    if (lead.status === "won") won += 1;
    else if (lead.status === "lost") lost += 1;
  }
  const closed = won + lost;
  if (closed === 0) return 0;
  return (won / closed) * 100;
}

export function isTaskOverdue(
  task: Pick<Task, "status" | "dueDate">,
  referenceDate: Date = new Date()
): boolean {
  if (task.status === "completed") return false;
  const due = new Date(task.dueDate);
  if (Number.isNaN(due.getTime())) return false;
  return due.getTime() < referenceDate.getTime();
}

export function hasAppointmentConflict(
  candidate: Pick<Appointment, "id" | "agentId" | "propertyId" | "start" | "end" | "status">,
  existing: Appointment[]
): { conflict: boolean; reason?: string } {
  if (
    candidate.status === "cancelled" ||
    candidate.status === "no_show" ||
    candidate.status === "completed"
  ) {
    return { conflict: false };
  }

  const candStart = new Date(candidate.start).getTime();
  const candEnd = new Date(candidate.end).getTime();
  if (Number.isNaN(candStart) || Number.isNaN(candEnd) || candEnd <= candStart) {
    throw new BusinessRuleError(
      "Appointment end time must be after start time."
    );
  }

  const activeStatuses = new Set(["scheduled", "confirmed"]);

  for (const other of existing) {
    if (other.id === candidate.id) continue;
    if (!activeStatuses.has(other.status)) continue;

    const otherStart = new Date(other.start).getTime();
    const otherEnd = new Date(other.end).getTime();
    const overlaps = candStart < otherEnd && candEnd > otherStart;
    if (!overlaps) continue;

    if (other.agentId === candidate.agentId) {
      return {
        conflict: true,
        reason: "The assigned agent already has an overlapping active appointment.",
      };
    }

    if (
      candidate.propertyId &&
      other.propertyId &&
      other.propertyId === candidate.propertyId
    ) {
      return {
        conflict: true,
        reason: "This property already has an overlapping active appointment.",
      };
    }
  }

  return { conflict: false };
}

export function isRentalLeaseExpired(
  deal: Pick<Deal, "type" | "status" | "leaseEnd" | "leaseRelistPrompted">,
  referenceDate: Date = new Date()
): boolean {
  if (deal.type !== "rent" || deal.status !== "completed" || !deal.leaseEnd) {
    return false;
  }
  if (deal.leaseRelistPrompted) return false;
  const end = new Date(deal.leaseEnd);
  return !Number.isNaN(end.getTime()) && end.getTime() <= referenceDate.getTime();
}
