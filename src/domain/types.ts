export interface BaseRecord {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export type UserRole = "admin" | "sales_manager" | "agent" | "support";

export interface User extends BaseRecord {
  name: string;
  email: string;
  phone: string;
  avatar?: string;
  role: UserRole;
  passwordHash: string;
  active: boolean;
  employmentDate?: string;
  monthlySalesTarget?: number;
}

export type PublicUser = Omit<User, "passwordHash">;

export type CustomerType =
  | "buyer"
  | "seller"
  | "tenant"
  | "landlord"
  | "investor";

export type PreferredContact = "phone" | "email" | "whatsapp" | "in_person";

export interface Customer extends BaseRecord {
  name: string;
  email: string;
  phone: string;
  altPhone?: string;
  address?: string;
  types: CustomerType[];
  preferredContact: PreferredContact;
  notes: string;
  assignedAgentId?: string;
  active: boolean;
}

export type PropertyType =
  | "apartment"
  | "villa"
  | "house"
  | "commercial"
  | "office"
  | "land"
  | "duplex"
  | "studio";

export type ListingType = "sale" | "rent";

export type RentPeriod = "monthly" | "quarterly" | "yearly";

export type PropertyStatus =
  | "available"
  | "reserved"
  | "sold"
  | "rented"
  | "inactive";

export interface Property extends BaseRecord {
  title: string;
  description: string;
  type: PropertyType;
  listingType: ListingType;
  price: number;
  rentPeriod?: RentPeriod;
  area: number;
  bedrooms?: number;
  bathrooms?: number;
  floor?: number;
  address: string;
  city: string;
  district: string;
  lat?: number;
  lng?: number;
  status: PropertyStatus;
  ownerCustomerId: string;
  assignedAgentId: string;
}

export interface PropertyImage extends BaseRecord {
  propertyId: string;
  blob: Blob;
  mimeType: string;
  fileName: string;
  size: number;
  order: number;
}

export type LeadSource =
  | "website"
  | "facebook"
  | "instagram"
  | "whatsapp"
  | "phone"
  | "walk_in"
  | "referral"
  | "other";

export type Priority = "low" | "medium" | "high" | "urgent";

export type LeadStatus =
  | "new"
  | "contacted"
  | "qualified"
  | "property_matching"
  | "viewing_scheduled"
  | "negotiation"
  | "won"
  | "lost";

export interface Lead extends BaseRecord {
  customerId: string;
  title: string;
  source: LeadSource;
  propertyType?: PropertyType;
  listingType: ListingType;
  minBudget?: number;
  maxBudget?: number;
  preferredLocation?: string;
  bedrooms?: number;
  requirements?: string;
  assignedAgentId?: string;
  priority: Priority;
  status: LeadStatus;
  nextFollowUp?: string;
  lostReason?: string;
  active: boolean;
}

export interface LeadHistory extends BaseRecord {
  leadId: string;
  fromStatus: LeadStatus | null;
  toStatus: LeadStatus;
  userId: string;
  date: string;
  note?: string;
}

export type AppointmentType =
  | "viewing"
  | "meeting"
  | "call"
  | "video"
  | "contract";

export type AppointmentStatus =
  | "scheduled"
  | "confirmed"
  | "completed"
  | "cancelled"
  | "no_show";

export interface Appointment extends BaseRecord {
  customerId: string;
  agentId: string;
  propertyId?: string;
  leadId?: string;
  type: AppointmentType;
  start: string;
  end: string;
  location: string;
  status: AppointmentStatus;
  notes: string;
}

export type DealStatus =
  | "open"
  | "negotiation"
  | "pending_approval"
  | "contract_signed"
  | "completed"
  | "cancelled"
  | "lost";

export interface Deal extends BaseRecord {
  leadId?: string;
  customerId: string;
  propertyId: string;
  agentId: string;
  type: ListingType;
  value: number;
  commissionRate: number;
  commissionAmount: number;
  expectedClose: string;
  actualClose?: string;
  leaseStart?: string;
  leaseEnd?: string;
  status: DealStatus;
  approvedById?: string;
  approvedAt?: string;
  closeReason?: string;
  notes: string;
  /** Tracks whether this specific deal transitioned the property to `reserved`. */
  reservedProperty?: boolean;
  /** Prevents duplicate lease-expiry relist notifications for the same rental deal. */
  leaseRelistPrompted?: boolean;
}

export interface Transaction extends BaseRecord {
  dealId: string;
  /** Unique index key: `primary:<dealId>` for initial sale/rent, `rev:<originalTransactionId>` for reversal. */
  primaryKey: string;
  isReversal: boolean;
  reversedTransactionId?: string;
  value: number;
  commission: number;
  date: string;
  reason?: string;
}

export type InteractionType =
  | "call"
  | "email"
  | "whatsapp"
  | "meeting"
  | "viewing"
  | "note"
  | "inquiry"
  | "complaint";

export interface Interaction extends BaseRecord {
  customerId: string;
  userId: string;
  type: InteractionType;
  date: string;
  description: string;
  outcome: string;
  nextFollowUp?: string;
}

export type TaskStatus = "pending" | "in_progress" | "completed";

export interface Task extends BaseRecord {
  title: string;
  description: string;
  assigneeId: string;
  customerId?: string;
  leadId?: string;
  propertyId?: string;
  dealId?: string;
  dueDate: string;
  priority: Priority;
  status: TaskStatus;
  completedAt?: string;
}

export type NotificationCategory =
  | "appointment"
  | "lease_expiry"
  | "lead"
  | "deal"
  | "task"
  | "system";

export interface Notification extends BaseRecord {
  userId: string;
  title: string;
  message: string;
  category: NotificationCategory;
  entityType?: string;
  entityId?: string;
  read: boolean;
  actionUrl?: string;
}

export type AuditAction =
  | "create"
  | "update"
  | "deactivate"
  | "approve"
  | "complete"
  | "reverse"
  | "assign"
  | "export"
  | "import"
  | "reset"
  | "login"
  | "logout";

export interface AuditLog extends BaseRecord {
  userId: string;
  action: AuditAction;
  entityType: string;
  entityId: string;
  summary: string;
  metadata?: Record<string, string | number | boolean | null>;
}

export interface AppSettings {
  id: "default";
  agencyName: string;
  defaultCommissionRate: number;
  seedVersion: number;
  lastSeededAt: string;
}
