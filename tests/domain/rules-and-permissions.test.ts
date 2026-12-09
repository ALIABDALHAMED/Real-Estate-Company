import { describe, expect, it } from "vitest";
import {
  canAccessNav,
  canApproveDeal,
  canCreateInteraction,
  canEditCustomerContactDetails,
  canEditCustomerFull,
  canManageProperties,
  canViewDeal,
  getReportScope,
} from "@/domain/permissions";
import {
  calculateCommissionAmount,
  calculateLeadConversionRate,
  hasAppointmentConflict,
  isTaskOverdue,
  shouldReleasePropertyOnDealClose,
  validateDealTransition,
  validateLeadTransition,
} from "@/domain/rules";
import type {
  Appointment,
  Customer,
  Deal,
  Property,
  PublicUser,
} from "@/domain/types";

const makeUser = (role: PublicUser["role"], id = "u1"): PublicUser => ({
  id,
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  name: role,
  email: `${role}@nilecrest.eg`,
  phone: "+201000000000",
  role,
  active: true,
});

const sampleCustomer = (assignedAgentId: string): Customer => ({
  id: "c1",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  name: "Client",
  email: "client@example.eg",
  phone: "+201001112233",
  types: ["buyer"],
  preferredContact: "phone",
  notes: "",
  assignedAgentId,
  active: true,
});

const sampleProperty = (
  status: Property["status"] = "available"
): Property => ({
  id: "p1",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  title: "Maadi Flat",
  description: "Nice flat",
  type: "apartment",
  listingType: "sale",
  price: 5_000_000,
  area: 180,
  address: "Maadi",
  city: "Cairo",
  district: "Maadi",
  status,
  ownerCustomerId: "c1",
  assignedAgentId: "agent-1",
});

const sampleDeal = (overrides: Partial<Deal> = {}): Deal => ({
  id: "d1",
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  customerId: "c1",
  propertyId: "p1",
  agentId: "agent-1",
  type: "sale",
  value: 5_000_000,
  commissionRate: 2.5,
  commissionAmount: 125_000,
  expectedClose: "2026-12-30",
  status: "open",
  notes: "",
  ...overrides,
});

describe("Permissions matrix", () => {
  it("restricts Users, Settings, Deals, and Reports by role", () => {
    expect(canAccessNav("admin", "users")).toBe(true);
    expect(canAccessNav("sales_manager", "users")).toBe(false);
    expect(canAccessNav("support", "deals")).toBe(false);
    expect(canAccessNav("support", "reports")).toBe(false);
    expect(getReportScope(makeUser("admin"))).toBe("all");
    expect(getReportScope(makeUser("sales_manager"))).toBe(
      "sales_and_performance"
    );
    expect(getReportScope(makeUser("agent"))).toBe("own_performance");
    expect(getReportScope(makeUser("support"))).toBe("none");
  });

  it("enforces property, customer, deal, and interaction rules", () => {
    const agent = makeUser("agent", "agent-1");
    const otherAgent = makeUser("agent", "agent-2");
    const support = makeUser("support", "sup-1");
    const manager = makeUser("sales_manager", "mgr-1");

    expect(canManageProperties(manager)).toBe(true);
    expect(canManageProperties(agent)).toBe(false);

    const ownCust = sampleCustomer("agent-1");
    expect(canEditCustomerFull(agent, ownCust)).toBe(true);
    expect(canEditCustomerFull(otherAgent, ownCust)).toBe(false);
    expect(canEditCustomerFull(support, ownCust)).toBe(false);
    expect(canEditCustomerContactDetails(support, ownCust)).toBe(true);

    expect(canCreateInteraction(support, ownCust)).toBe(true);
    expect(canCreateInteraction(manager, ownCust)).toBe(false);

    const deal = sampleDeal({ agentId: "agent-1" });
    expect(canViewDeal(agent, deal)).toBe(true);
    expect(canViewDeal(otherAgent, deal)).toBe(false);
    expect(canViewDeal(support, deal)).toBe(false);
    expect(canApproveDeal(agent)).toBe(false);
    expect(canApproveDeal(manager)).toBe(true);
  });
});

describe("Business rules", () => {
  it("requires lostReason when marking a lead Lost", () => {
    expect(() => validateLeadTransition("lost", "")).toThrow();
    expect(() =>
      validateLeadTransition("lost", "Budget mismatch")
    ).not.toThrow();
  });

  it("enforces deal exclusivity and manager approval", () => {
    const deal = sampleDeal({ status: "pending_approval" });
    const prop = sampleProperty("reserved");

    expect(() =>
      validateDealTransition({
        deal,
        toStatus: "contract_signed",
        canApprove: false,
        existingDealsForProperty: [deal],
        property: prop,
      })
    ).toThrow();

    expect(() =>
      validateDealTransition({
        deal,
        toStatus: "contract_signed",
        canApprove: true,
        existingDealsForProperty: [deal],
        property: prop,
      })
    ).not.toThrow();
  });

  it("releases property only if the cancelled/lost deal reserved it (Fix #2)", () => {
    const reservedProp = sampleProperty("reserved");
    expect(
      shouldReleasePropertyOnDealClose(
        sampleDeal({ reservedProperty: true }),
        reservedProp
      )
    ).toBe(true);
    expect(
      shouldReleasePropertyOnDealClose(
        sampleDeal({ reservedProperty: false }),
        reservedProp
      )
    ).toBe(false);
    expect(
      shouldReleasePropertyOnDealClose(
        sampleDeal({ reservedProperty: true }),
        sampleProperty("available")
      )
    ).toBe(false);
  });

  it("computes conversion rate, commission, overdue tasks, and appointment conflicts", () => {
    expect(calculateLeadConversionRate([])).toBe(0);
    expect(
      calculateLeadConversionRate([
        { status: "new" },
        { status: "won" },
        { status: "lost" },
      ])
    ).toBe(50);

    expect(calculateCommissionAmount(10_000_000, 2.5)).toBe(250_000);

    expect(
      isTaskOverdue(
        { status: "pending", dueDate: "2026-01-01T10:00:00Z" },
        new Date("2026-02-01T10:00:00Z")
      )
    ).toBe(true);
    expect(
      isTaskOverdue(
        { status: "completed", dueDate: "2026-01-01T10:00:00Z" },
        new Date("2026-02-01T10:00:00Z")
      )
    ).toBe(false);

    const existing: Appointment[] = [
      {
        id: "a1",
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
        customerId: "c1",
        agentId: "agent-1",
        propertyId: "p1",
        type: "viewing",
        start: "2026-12-15T10:00:00Z",
        end: "2026-12-15T11:00:00Z",
        location: "Maadi",
        status: "confirmed",
        notes: "",
      },
    ];

    expect(
      hasAppointmentConflict(
        {
          id: "a2",
          agentId: "agent-1",
          propertyId: "p2",
          start: "2026-12-15T10:30:00Z",
          end: "2026-12-15T11:30:00Z",
          status: "scheduled",
        },
        existing
      ).conflict
    ).toBe(true);

    expect(
      hasAppointmentConflict(
        {
          id: "a3",
          agentId: "agent-2",
          propertyId: "p1",
          start: "2026-12-15T10:30:00Z",
          end: "2026-12-15T11:30:00Z",
          status: "scheduled",
        },
        existing
      ).conflict
    ).toBe(true);
  });
});
