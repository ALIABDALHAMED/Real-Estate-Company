import type {
  Appointment,
  Customer,
  Deal,
  Lead,
  PublicUser,
  Task,
  UserRole,
} from "./types";

export class AuthorizationError extends Error {
  constructor(message = "You do not have permission to perform this action.") {
    super(message);
    this.name = "AuthorizationError";
  }
}

export type NavSection =
  | "dashboard"
  | "properties"
  | "customers"
  | "leads"
  | "agents"
  | "appointments"
  | "deals"
  | "tasks"
  | "reports"
  | "users"
  | "settings";

export const ROLE_LABELS: Record<UserRole, string> = {
  admin: "Admin",
  sales_manager: "Sales Manager",
  agent: "Agent",
  support: "Support",
};

export function assertAuthenticated(
  user: PublicUser | null | undefined
): asserts user is PublicUser {
  if (!user || !user.active) {
    throw new AuthorizationError("Authentication required.");
  }
}

export function canAccessNav(role: UserRole, section: NavSection): boolean {
  switch (section) {
    case "dashboard":
    case "properties":
    case "customers":
    case "leads":
    case "appointments":
    case "tasks":
      return true;
    case "agents":
      return role === "admin" || role === "sales_manager" || role === "agent";
    case "deals":
      return role !== "support";
    case "reports":
      return role !== "support";
    case "users":
    case "settings":
      return role === "admin";
  }
}

// Users & Settings (Admin only)
export function canManageUsersAndSettings(user: PublicUser): boolean {
  return user.role === "admin";
}

export function assertCanManageUsersAndSettings(user: PublicUser): void {
  if (!canManageUsersAndSettings(user)) {
    throw new AuthorizationError(
      "Only Administrators can manage users and system settings."
    );
  }
}

// Properties
export function canManageProperties(user: PublicUser): boolean {
  return user.role === "admin" || user.role === "sales_manager";
}

export function assertCanManageProperties(user: PublicUser): void {
  if (!canManageProperties(user)) {
    throw new AuthorizationError(
      "Only Admins and Sales Managers can create, edit, or deactivate properties."
    );
  }
}

// Customers
export function canViewCustomer(user: PublicUser, customer: Customer): boolean {
  if (user.role === "agent") {
    return customer.assignedAgentId === user.id;
  }
  return true;
}

export function canCreateCustomer(user: PublicUser): boolean {
  return (
    user.role === "admin" ||
    user.role === "sales_manager" ||
    user.role === "agent"
  );
}

export function canEditCustomerFull(
  user: PublicUser,
  customer: Customer
): boolean {
  if (user.role === "admin" || user.role === "sales_manager") return true;
  if (user.role === "agent") return customer.assignedAgentId === user.id;
  return false;
}

export function canEditCustomerContactDetails(
  user: PublicUser,
  customer: Customer
): boolean {
  if (canEditCustomerFull(user, customer)) return true;
  return user.role === "support";
}

export function canDeactivateCustomer(user: PublicUser): boolean {
  return user.role === "admin" || user.role === "sales_manager";
}

// Leads
export function canViewLead(user: PublicUser, lead: Lead): boolean {
  if (user.role === "agent") {
    return lead.assignedAgentId === user.id;
  }
  return true;
}

export function canCreateLead(user: PublicUser): boolean {
  return (
    user.role === "admin" ||
    user.role === "sales_manager" ||
    user.role === "agent"
  );
}

export function canEditLead(user: PublicUser, lead: Lead): boolean {
  if (user.role === "admin") return true;
  if (user.role === "agent") return lead.assignedAgentId === user.id;
  return false;
}

export function canAssignLead(user: PublicUser): boolean {
  return user.role === "admin" || user.role === "sales_manager";
}

// Appointments
export function canViewAppointment(
  user: PublicUser,
  appointment: Appointment
): boolean {
  if (user.role === "agent") {
    return appointment.agentId === user.id;
  }
  return true;
}

export function canCreateAppointment(user: PublicUser): boolean {
  return (
    user.role === "admin" ||
    user.role === "sales_manager" ||
    user.role === "agent" ||
    user.role === "support"
  );
}

export function canManageAppointment(
  user: PublicUser,
  appointment: Appointment
): boolean {
  if (user.role === "admin" || user.role === "sales_manager") return true;
  if (user.role === "agent") return appointment.agentId === user.id;
  if (user.role === "support") {
    return appointment.type === "call" || appointment.type === "meeting";
  }
  return false;
}

// Deals
export function canViewDeal(user: PublicUser, deal: Deal): boolean {
  if (user.role === "support") return false;
  if (user.role === "agent") return deal.agentId === user.id;
  return true;
}

export function canManageDeal(user: PublicUser, deal?: Deal): boolean {
  if (user.role === "support") return false;
  if (user.role === "admin" || user.role === "sales_manager") return true;
  if (user.role === "agent") {
    return deal ? deal.agentId === user.id : true;
  }
  return false;
}

export function canApproveDeal(user: PublicUser): boolean {
  return user.role === "admin" || user.role === "sales_manager";
}

// Interactions & Complaints
export function canViewCustomerInteractions(
  user: PublicUser,
  customer: Customer
): boolean {
  if (user.role === "agent") return customer.assignedAgentId === user.id;
  return true;
}

export function canCreateInteraction(
  user: PublicUser,
  customer: Customer
): boolean {
  if (user.role === "admin" || user.role === "support") return true;
  if (user.role === "agent") return customer.assignedAgentId === user.id;
  return false; // Sales Manager has view-all per capability table
}

// Tasks
export function canViewTask(
  user: PublicUser,
  task: Task,
  teamUserIds?: Set<string>
): boolean {
  if (user.role === "admin") return true;
  if (user.role === "sales_manager") {
    if (!teamUserIds) return true;
    return teamUserIds.has(task.assigneeId);
  }
  return task.assigneeId === user.id;
}

export function canManageTask(
  user: PublicUser,
  task: Task,
  teamUserIds?: Set<string>
): boolean {
  return canViewTask(user, task, teamUserIds);
}

// Reports
export function getReportScope(
  user: PublicUser
): "all" | "sales_and_performance" | "own_performance" | "none" {
  switch (user.role) {
    case "admin":
      return "all";
    case "sales_manager":
      return "sales_and_performance";
    case "agent":
      return "own_performance";
    case "support":
      return "none";
  }
}
