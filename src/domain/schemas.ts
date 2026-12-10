import { z } from "zod";

export const userRoleSchema = z.enum([
  "admin",
  "sales_manager",
  "agent",
  "support",
]);

export const customerTypeSchema = z.enum([
  "buyer",
  "seller",
  "tenant",
  "landlord",
  "investor",
]);

export const preferredContactSchema = z.enum([
  "phone",
  "email",
  "whatsapp",
  "in_person",
]);

export const propertyTypeSchema = z.enum([
  "apartment",
  "villa",
  "house",
  "commercial",
  "office",
  "land",
  "duplex",
  "studio",
]);

export const listingTypeSchema = z.enum(["sale", "rent"]);
export const rentPeriodSchema = z.enum(["monthly", "quarterly", "yearly"]);
export const propertyStatusSchema = z.enum([
  "available",
  "reserved",
  "sold",
  "rented",
  "inactive",
]);

export const leadSourceSchema = z.enum([
  "website",
  "facebook",
  "instagram",
  "whatsapp",
  "phone",
  "walk_in",
  "referral",
  "other",
]);

export const prioritySchema = z.enum(["low", "medium", "high", "urgent"]);

export const leadStatusSchema = z.enum([
  "new",
  "contacted",
  "qualified",
  "property_matching",
  "viewing_scheduled",
  "negotiation",
  "won",
  "lost",
]);

export const appointmentTypeSchema = z.enum([
  "viewing",
  "meeting",
  "call",
  "video",
  "contract",
]);

export const appointmentStatusSchema = z.enum([
  "scheduled",
  "confirmed",
  "completed",
  "cancelled",
  "no_show",
]);

export const dealStatusSchema = z.enum([
  "open",
  "negotiation",
  "pending_approval",
  "contract_signed",
  "completed",
  "cancelled",
  "lost",
]);

export const interactionTypeSchema = z.enum([
  "call",
  "email",
  "whatsapp",
  "meeting",
  "viewing",
  "note",
  "inquiry",
  "complaint",
]);

export const taskStatusSchema = z.enum([
  "pending",
  "in_progress",
  "completed",
]);

export const loginSchema = z.object({
  email: z.string().email("Enter a valid email address."),
  password: z.string().min(4, "Password is required."),
});

export const baseRecordSchema = z.object({
  id: z.string().min(1),
  createdAt: z.string().min(1),
  updatedAt: z.string().min(1),
});

export const userInputSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters."),
  email: z.string().trim().email("Valid email is required."),
  phone: z.string().trim().min(7, "Valid phone number is required."),
  avatar: z.string().optional(),
  role: userRoleSchema,
  active: z.boolean().default(true),
  employmentDate: z.string().optional(),
  monthlySalesTarget: z.number().nonnegative().optional(),
});

export const customerInputSchema = z.object({
  name: z.string().trim().min(2, "Customer name is required."),
  email: z.string().trim().email("Valid email is required."),
  phone: z.string().trim().min(7, "Phone number is required."),
  altPhone: z.string().trim().optional(),
  address: z.string().trim().optional(),
  types: z.array(customerTypeSchema).min(1, "Select at least one customer type."),
  preferredContact: preferredContactSchema,
  notes: z.string().default(""),
  assignedAgentId: z.string().optional(),
  active: z.boolean().default(true),
});

export const propertyInputSchema = z
  .object({
    title: z.string().trim().min(3, "Property title is required."),
    description: z.string().trim().min(5, "Description is required."),
    type: propertyTypeSchema,
    listingType: listingTypeSchema,
    price: z.number().positive("Price must be greater than 0 EGP."),
    rentPeriod: rentPeriodSchema.optional(),
    area: z.number().positive("Area (m²) must be greater than 0."),
    bedrooms: z.number().int().nonnegative().optional(),
    bathrooms: z.number().int().nonnegative().optional(),
    floor: z.number().int().optional(),
    address: z.string().trim().min(3, "Address is required."),
    city: z.string().trim().min(2, "City is required."),
    district: z.string().trim().min(2, "District is required."),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    status: propertyStatusSchema.default("available"),
    ownerCustomerId: z.string().min(1, "Owner customer is required."),
    assignedAgentId: z.string().min(1, "Assigned agent is required."),
  })
  .refine(
    (data) => data.listingType !== "rent" || Boolean(data.rentPeriod),
    {
      message: "Rent period is required for rental properties.",
      path: ["rentPeriod"],
    }
  );

export const leadInputSchema = z
  .object({
    customerId: z.string().min(1, "Customer is required."),
    title: z.string().trim().min(3, "Lead title is required."),
    source: leadSourceSchema,
    propertyType: propertyTypeSchema.optional(),
    listingType: listingTypeSchema,
    minBudget: z.number().nonnegative().optional(),
    maxBudget: z.number().nonnegative().optional(),
    preferredLocation: z.string().trim().optional(),
    bedrooms: z.number().int().nonnegative().optional(),
    requirements: z.string().trim().optional(),
    assignedAgentId: z.string().optional(),
    priority: prioritySchema.default("medium"),
    status: leadStatusSchema.default("new"),
    nextFollowUp: z.string().optional(),
    lostReason: z.string().trim().optional(),
    active: z.boolean().default(true),
  })
  .refine(
    (data) =>
      data.minBudget === undefined ||
      data.maxBudget === undefined ||
      data.maxBudget >= data.minBudget,
    {
      message: "Max budget must be greater than or equal to min budget.",
      path: ["maxBudget"],
    }
  )
  .refine(
    (data) =>
      data.status !== "lost" ||
      (data.lostReason !== undefined && data.lostReason.trim().length >= 3),
    {
      message: "Lost reason is required when lead status is Lost.",
      path: ["lostReason"],
    }
  );

export const dealInputSchema = z
  .object({
    leadId: z.string().optional(),
    customerId: z.string().min(1, "Customer is required."),
    propertyId: z.string().min(1, "Property is required."),
    agentId: z.string().min(1, "Agent is required."),
    type: listingTypeSchema,
    value: z.number().positive("Deal value must be greater than 0 EGP."),
    commissionRate: z.number().min(0).max(50),
    expectedClose: z.string().min(1, "Expected close date is required."),
    leaseStart: z.string().optional(),
    leaseEnd: z.string().optional(),
    notes: z.string().default(""),
  })
  .refine(
    (data) =>
      data.type !== "rent" ||
      (Boolean(data.leaseStart) &&
        Boolean(data.leaseEnd) &&
        new Date(data.leaseEnd!) > new Date(data.leaseStart!)),
    {
      message: "Rentals require valid lease start and end dates (end after start).",
      path: ["leaseEnd"],
    }
  );

export const appointmentInputSchema = z
  .object({
    customerId: z.string().min(1, "Customer is required."),
    agentId: z.string().min(1, "Agent is required."),
    propertyId: z.string().optional(),
    leadId: z.string().optional(),
    type: appointmentTypeSchema,
    start: z.string().min(1, "Start time is required."),
    end: z.string().min(1, "End time is required."),
    location: z.string().trim().min(2, "Location is required."),
    status: appointmentStatusSchema.default("scheduled"),
    notes: z.string().default(""),
  })
  .refine(
    (data) => new Date(data.end).getTime() > new Date(data.start).getTime(),
    {
      message: "End time must be after start time.",
      path: ["end"],
    }
  );

export const taskInputSchema = z.object({
  title: z.string().trim().min(2, "Task title is required."),
  description: z.string().default(""),
  assigneeId: z.string().min(1, "Assignee is required."),
  customerId: z.string().optional(),
  leadId: z.string().optional(),
  propertyId: z.string().optional(),
  dealId: z.string().optional(),
  dueDate: z.string().min(1, "Due date is required."),
  priority: prioritySchema.default("medium"),
  status: taskStatusSchema.default("pending"),
});

export const backupFileSchema = z.object({
  version: z.literal(1),
  exportedAt: z.string().min(1),
  appName: z.string().min(1),
  data: z.object({
    users: z.array(
      baseRecordSchema
        .extend({
          name: z.string().min(1),
          email: z.string().email(),
          phone: z.string().min(1),
          role: userRoleSchema,
          passwordHash: z.string().min(1),
          active: z.boolean(),
        })
        .passthrough()
    ),
    customers: z.array(
      baseRecordSchema
        .extend({
          name: z.string().min(1),
          email: z.string().email(),
          phone: z.string().min(1),
          types: z.array(customerTypeSchema),
          preferredContact: preferredContactSchema,
          active: z.boolean(),
        })
        .passthrough()
    ),
    properties: z.array(
      baseRecordSchema
        .extend({
          title: z.string().min(1),
          type: propertyTypeSchema,
          listingType: listingTypeSchema,
          price: z.number().nonnegative(),
          area: z.number().positive(),
          status: propertyStatusSchema,
          ownerCustomerId: z.string().min(1),
          assignedAgentId: z.string().min(1),
        })
        .passthrough()
    ),
    propertyImages: z.array(
      baseRecordSchema.extend({
        propertyId: z.string().min(1),
        mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
        fileName: z.string().min(1),
        size: z.number().nonnegative(),
        order: z.number().int().nonnegative(),
        base64: z.string().min(1),
      })
    ),
    leads: z.array(
      baseRecordSchema
        .extend({
          customerId: z.string().min(1),
          title: z.string().min(1),
          source: leadSourceSchema,
          listingType: listingTypeSchema,
          priority: prioritySchema,
          status: leadStatusSchema,
          active: z.boolean(),
        })
        .passthrough()
    ),
    leadHistory: z.array(
      baseRecordSchema
        .extend({
          leadId: z.string().min(1),
          fromStatus: leadStatusSchema.nullable(),
          toStatus: leadStatusSchema,
          userId: z.string().min(1),
          date: z.string().min(1),
        })
        .passthrough()
    ),
    appointments: z.array(
      baseRecordSchema
        .extend({
          customerId: z.string().min(1),
          agentId: z.string().min(1),
          type: appointmentTypeSchema,
          start: z.string().min(1),
          end: z.string().min(1),
          status: appointmentStatusSchema,
        })
        .passthrough()
    ),
    deals: z.array(
      baseRecordSchema
        .extend({
          customerId: z.string().min(1),
          propertyId: z.string().min(1),
          agentId: z.string().min(1),
          type: listingTypeSchema,
          value: z.number().nonnegative(),
          commissionAmount: z.number().nonnegative(),
          status: dealStatusSchema,
        })
        .passthrough()
    ),
    transactions: z.array(
      baseRecordSchema
        .extend({
          dealId: z.string().min(1),
          primaryKey: z.string().min(1),
          isReversal: z.boolean(),
          value: z.number(),
          commission: z.number(),
          date: z.string().min(1),
        })
        .passthrough()
    ),
    interactions: z.array(
      baseRecordSchema
        .extend({
          customerId: z.string().min(1),
          userId: z.string().min(1),
          type: interactionTypeSchema,
          date: z.string().min(1),
        })
        .passthrough()
    ),
    tasks: z.array(
      baseRecordSchema
        .extend({
          title: z.string().min(1),
          assigneeId: z.string().min(1),
          dueDate: z.string().min(1),
          priority: prioritySchema,
          status: taskStatusSchema,
        })
        .passthrough()
    ),
    notifications: z.array(
      baseRecordSchema
        .extend({
          userId: z.string().min(1),
          title: z.string().min(1),
          read: z.boolean(),
        })
        .passthrough()
    ),
    auditLogs: z.array(
      baseRecordSchema
        .extend({
          userId: z.string().min(1),
          action: z.string().min(1),
          entityType: z.string().min(1),
          entityId: z.string().min(1),
        })
        .passthrough()
    ),
    appSettings: z.array(
      z.object({
        id: z.literal("default"),
        agencyName: z.string().min(1),
        defaultCommissionRate: z.number(),
        seedVersion: z.number(),
        lastSeededAt: z.string().min(1),
      })
    ),
  }),
});
