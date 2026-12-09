import { getDb, type RealEstateCrmDB } from "./db";
import { hashPassword } from "@/lib/crypto";
import type {
  Appointment,
  AppSettings,
  AuditLog,
  Customer,
  Deal,
  Interaction,
  Lead,
  LeadHistory,
  Notification,
  Property,
  Task,
  Transaction,
  User,
  UserRole,
} from "@/domain/types";

export interface DemoAccountInfo {
  role: UserRole;
  label: string;
  email: string;
  password: string;
  name: string;
}

export const DEMO_PASSWORD = "Demo@1234";

export const DEMO_ACCOUNTS: DemoAccountInfo[] = [
  {
    role: "admin",
    label: "Admin",
    email: "admin@nilecrest.eg",
    password: DEMO_PASSWORD,
    name: "Karim El-Masry",
  },
  {
    role: "sales_manager",
    label: "Sales Manager",
    email: "manager@nilecrest.eg",
    password: DEMO_PASSWORD,
    name: "Nadia Mansour",
  },
  {
    role: "agent",
    label: "Agent",
    email: "agent@nilecrest.eg",
    password: DEMO_PASSWORD,
    name: "Omar Farouk",
  },
  {
    role: "support",
    label: "Support",
    email: "support@nilecrest.eg",
    password: DEMO_PASSWORD,
    name: "Salma Hassan",
  },
];

// Deterministic UUIDs for cohesive fictional demo relationships
const IDS = {
  users: {
    admin: "10000000-0000-4000-8000-000000000001",
    manager: "10000000-0000-4000-8000-000000000002",
    agent: "10000000-0000-4000-8000-000000000003",
    support: "10000000-0000-4000-8000-000000000004",
  },
  customers: {
    c1: "20000000-0000-4000-8000-000000000001",
    c2: "20000000-0000-4000-8000-000000000002",
    c3: "20000000-0000-4000-8000-000000000003",
    c4: "20000000-0000-4000-8000-000000000004",
    c5: "20000000-0000-4000-8000-000000000005",
    c6: "20000000-0000-4000-8000-000000000006",
  },
  properties: {
    p1: "30000000-0000-4000-8000-000000000001",
    p2: "30000000-0000-4000-8000-000000000002",
    p3: "30000000-0000-4000-8000-000000000003",
    p4: "30000000-0000-4000-8000-000000000004",
    p5: "30000000-0000-4000-8000-000000000005",
    p6: "30000000-0000-4000-8000-000000000006",
  },
  leads: {
    l1: "40000000-0000-4000-8000-000000000001",
    l2: "40000000-0000-4000-8000-000000000002",
    l3: "40000000-0000-4000-8000-000000000003",
    l4: "40000000-0000-4000-8000-000000000004",
    l5: "40000000-0000-4000-8000-000000000005",
  },
  deals: {
    d1: "50000000-0000-4000-8000-000000000001",
    d2: "50000000-0000-4000-8000-000000000002",
    d3: "50000000-0000-4000-8000-000000000003",
  },
  transactions: {
    t1: "60000000-0000-4000-8000-000000000001",
  },
};

function daysOffsetISO(days: number, hour = 11): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}

export async function seedDatabase(db: RealEstateCrmDB = getDb()): Promise<void> {
  const now = new Date().toISOString();
  const passwordHash = await hashPassword(DEMO_PASSWORD);

  const users: User[] = [
    {
      id: IDS.users.admin,
      createdAt: daysOffsetISO(-180),
      updatedAt: now,
      name: "Karim El-Masry",
      email: "admin@nilecrest.eg",
      phone: "+20 100 555 0101",
      role: "admin",
      passwordHash,
      active: true,
    },
    {
      id: IDS.users.manager,
      createdAt: daysOffsetISO(-150),
      updatedAt: now,
      name: "Nadia Mansour",
      email: "manager@nilecrest.eg",
      phone: "+20 100 555 0102",
      role: "sales_manager",
      passwordHash,
      active: true,
      employmentDate: "2023-03-01",
      monthlySalesTarget: 6_000_000,
    },
    {
      id: IDS.users.agent,
      createdAt: daysOffsetISO(-120),
      updatedAt: now,
      name: "Omar Farouk",
      email: "agent@nilecrest.eg",
      phone: "+20 101 555 0103",
      role: "agent",
      passwordHash,
      active: true,
      employmentDate: "2024-01-15",
      monthlySalesTarget: 4_000_000,
    },
    {
      id: IDS.users.support,
      createdAt: daysOffsetISO(-90),
      updatedAt: now,
      name: "Salma Hassan",
      email: "support@nilecrest.eg",
      phone: "+20 102 555 0104",
      role: "support",
      passwordHash,
      active: true,
    },
  ];

  const customers: Customer[] = [
    {
      id: IDS.customers.c1,
      createdAt: daysOffsetISO(-60),
      updatedAt: now,
      name: "Tarek El-Shazly",
      email: "tarek.shazly@example.eg",
      phone: "+20 100 412 8890",
      address: "14 Street 9, Maadi, Cairo",
      types: ["seller", "landlord"],
      preferredContact: "phone",
      notes: "Owns residential units in Maadi and New Cairo.",
      assignedAgentId: IDS.users.agent,
      active: true,
    },
    {
      id: IDS.customers.c2,
      createdAt: daysOffsetISO(-45),
      updatedAt: now,
      name: "Mariam Nabil",
      email: "mariam.nabil@example.eg",
      phone: "+20 111 723 4410",
      address: "Beverly Hills, Sheikh Zayed, Giza",
      types: ["buyer", "investor"],
      preferredContact: "whatsapp",
      notes: "Interested in 5th Settlement villas and duplexes.",
      assignedAgentId: IDS.users.agent,
      active: true,
    },
    {
      id: IDS.customers.c3,
      createdAt: daysOffsetISO(-35),
      updatedAt: now,
      name: "Hossam Abdel-Aziz",
      email: "hossam.aziz@example.eg",
      phone: "+20 122 390 1188",
      address: "Zamalek, Cairo",
      types: ["tenant"],
      preferredContact: "email",
      notes: "Corporate relocation — seeking furnished Zamalek or Maadi apartment.",
      assignedAgentId: IDS.users.agent,
      active: true,
    },
    {
      id: IDS.customers.c4,
      createdAt: daysOffsetISO(-25),
      updatedAt: now,
      name: "Dina El-Gamal",
      email: "dina.gamal@example.eg",
      phone: "+20 109 884 2201",
      address: "Fifth Settlement, New Cairo",
      types: ["seller"],
      preferredContact: "phone",
      notes: "Selling corner villa in Katameya Heights.",
      assignedAgentId: IDS.users.manager,
      active: true,
    },
    {
      id: IDS.customers.c5,
      createdAt: daysOffsetISO(-15),
      updatedAt: now,
      name: "Youssef Shawky",
      email: "youssef.shawky@example.eg",
      phone: "+20 106 530 7742",
      address: "Heliopolis, Cairo",
      types: ["buyer"],
      preferredContact: "whatsapp",
      notes: "Looking for modern office space in New Cairo.",
      assignedAgentId: IDS.users.agent,
      active: true,
    },
    {
      id: IDS.customers.c6,
      createdAt: daysOffsetISO(-10),
      updatedAt: now,
      name: "Nourhan Adel",
      email: "nourhan.adel@example.eg",
      phone: "+20 114 205 6611",
      address: "Smouha, Alexandria",
      types: ["investor", "landlord"],
      preferredContact: "in_person",
      notes: "Portfolio focused on North Coast seasonal rentals.",
      assignedAgentId: IDS.users.manager,
      active: true,
    },
  ];

  const properties: Property[] = [
    {
      id: IDS.properties.p1,
      createdAt: daysOffsetISO(-55),
      updatedAt: now,
      title: "Sunlit 3BR Apartment in Sarayat El-Maadi",
      description:
        "Refurbished corner apartment with open garden view, marble reception, and private underground parking.",
      type: "apartment",
      listingType: "sale",
      price: 7_800_000,
      area: 215,
      bedrooms: 3,
      bathrooms: 3,
      floor: 4,
      address: "22 Road 216, Sarayat El-Maadi",
      city: "Cairo",
      district: "Maadi",
      lat: 29.9602,
      lng: 31.2569,
      status: "available",
      ownerCustomerId: IDS.customers.c1,
      assignedAgentId: IDS.users.agent,
    },
    {
      id: IDS.properties.p2,
      createdAt: daysOffsetISO(-42),
      updatedAt: now,
      title: "Corner Standalone Villa in Katameya Heights",
      description:
        "Golf-view standalone villa with landscaped garden, private pool, and nanny quarters.",
      type: "villa",
      listingType: "sale",
      price: 28_500_000,
      area: 540,
      bedrooms: 5,
      bathrooms: 6,
      address: "Parcel 18, Katameya Heights",
      city: "Cairo",
      district: "New Cairo",
      lat: 30.0055,
      lng: 31.4258,
      status: "reserved",
      ownerCustomerId: IDS.customers.c4,
      assignedAgentId: IDS.users.agent,
    },
    {
      id: IDS.properties.p3,
      createdAt: daysOffsetISO(-34),
      updatedAt: now,
      title: "Nile-View Furnished Suite in Zamalek",
      description:
        "Fully furnished modern residence overlooking the Nile, ideal for diplomatic or executive lease.",
      type: "apartment",
      listingType: "rent",
      price: 65_000,
      rentPeriod: "monthly",
      area: 175,
      bedrooms: 2,
      bathrooms: 2,
      floor: 7,
      address: "11 Brazil Street, Zamalek",
      city: "Cairo",
      district: "Zamalek",
      status: "available",
      ownerCustomerId: IDS.customers.c1,
      assignedAgentId: IDS.users.agent,
    },
    {
      id: IDS.properties.p4,
      createdAt: daysOffsetISO(-28),
      updatedAt: now,
      title: "Grade-A Office Space on South Teseen",
      description:
        "Core-and-shell commercial office floor with high-speed fiber infrastructure and 4 parking slots.",
      type: "office",
      listingType: "sale",
      price: 12_400_000,
      area: 190,
      bathrooms: 2,
      floor: 3,
      address: "Plot 44, South Teseen Street",
      city: "Cairo",
      district: "New Cairo",
      status: "available",
      ownerCustomerId: IDS.customers.c4,
      assignedAgentId: IDS.users.agent,
    },
    {
      id: IDS.properties.p5,
      createdAt: daysOffsetISO(-50),
      updatedAt: now,
      title: "Garden Duplex in Allegria, Sheikh Zayed",
      description:
        "Spacious duplex featuring double-height living room and private 120m² terrace.",
      type: "duplex",
      listingType: "sale",
      price: 14_200_000,
      area: 310,
      bedrooms: 4,
      bathrooms: 4,
      floor: 1,
      address: "Allegria Compound, Sheikh Zayed",
      city: "Giza",
      district: "Sheikh Zayed",
      status: "sold",
      ownerCustomerId: IDS.customers.c6,
      assignedAgentId: IDS.users.agent,
    },
    {
      id: IDS.properties.p6,
      createdAt: daysOffsetISO(-18),
      updatedAt: now,
      title: "Sea-Front Chalet in Marassi",
      description:
        "Bright summer chalet steps from the lagoon, turnkey finish with central AC.",
      type: "house",
      listingType: "rent",
      price: 420_000,
      rentPeriod: "yearly",
      area: 160,
      bedrooms: 3,
      bathrooms: 2,
      address: "Sidi Abdel Rahman, Marassi",
      city: "Matrouh",
      district: "North Coast",
      status: "available",
      ownerCustomerId: IDS.customers.c6,
      assignedAgentId: IDS.users.manager,
    },
  ];

  const leads: Lead[] = [
    {
      id: IDS.leads.l1,
      createdAt: daysOffsetISO(-40),
      updatedAt: now,
      customerId: IDS.customers.c2,
      title: "Katameya Heights Villa Acquisition",
      source: "referral",
      propertyType: "villa",
      listingType: "sale",
      minBudget: 24_000_000,
      maxBudget: 32_000_000,
      preferredLocation: "New Cairo",
      bedrooms: 5,
      requirements: "Golf view or corner plot with private pool.",
      assignedAgentId: IDS.users.agent,
      priority: "urgent",
      status: "negotiation",
      nextFollowUp: daysOffsetISO(1, 14),
      active: true,
    },
    {
      id: IDS.leads.l2,
      createdAt: daysOffsetISO(-22),
      updatedAt: now,
      customerId: IDS.customers.c3,
      title: "Executive Lease in Zamalek",
      source: "website",
      propertyType: "apartment",
      listingType: "rent",
      minBudget: 50_000,
      maxBudget: 75_000,
      preferredLocation: "Zamalek",
      bedrooms: 2,
      requirements: "12-month corporate lease starting next month.",
      assignedAgentId: IDS.users.agent,
      priority: "high",
      status: "viewing_scheduled",
      nextFollowUp: daysOffsetISO(2, 12),
      active: true,
    },
    {
      id: IDS.leads.l3,
      createdAt: daysOffsetISO(-14),
      updatedAt: now,
      customerId: IDS.customers.c5,
      title: "South Teseen Commercial Office",
      source: "instagram",
      propertyType: "office",
      listingType: "sale",
      minBudget: 10_000_000,
      maxBudget: 14_000_000,
      preferredLocation: "New Cairo",
      requirements: "Must include at least 3 dedicated parking spots.",
      assignedAgentId: IDS.users.agent,
      priority: "medium",
      status: "qualified",
      nextFollowUp: daysOffsetISO(3, 10),
      active: true,
    },
    {
      id: IDS.leads.l4,
      createdAt: daysOffsetISO(-48),
      updatedAt: daysOffsetISO(-12),
      customerId: IDS.customers.c2,
      title: "Sheikh Zayed Garden Duplex",
      source: "facebook",
      propertyType: "duplex",
      listingType: "sale",
      minBudget: 12_000_000,
      maxBudget: 15_500_000,
      preferredLocation: "Sheikh Zayed",
      bedrooms: 4,
      assignedAgentId: IDS.users.agent,
      priority: "high",
      status: "won",
      active: true,
    },
    {
      id: IDS.leads.l5,
      createdAt: daysOffsetISO(-20),
      updatedAt: daysOffsetISO(-4),
      customerId: IDS.customers.c5,
      title: "Maadi Retail Showroom Inquiry",
      source: "walk_in",
      propertyType: "commercial",
      listingType: "rent",
      minBudget: 90_000,
      maxBudget: 130_000,
      preferredLocation: "Maadi",
      assignedAgentId: IDS.users.agent,
      priority: "low",
      status: "lost",
      lostReason: "Client postponed retail branch expansion until Q4.",
      active: true,
    },
  ];

  const leadHistory: LeadHistory[] = [
    {
      id: "41000000-0000-4000-8000-000000000001",
      createdAt: daysOffsetISO(-40),
      updatedAt: daysOffsetISO(-40),
      leadId: IDS.leads.l1,
      fromStatus: null,
      toStatus: "new",
      userId: IDS.users.manager,
      date: daysOffsetISO(-40),
      note: "Lead created from referral.",
    },
    {
      id: "41000000-0000-4000-8000-000000000002",
      createdAt: daysOffsetISO(-30),
      updatedAt: daysOffsetISO(-30),
      leadId: IDS.leads.l1,
      fromStatus: "new",
      toStatus: "negotiation",
      userId: IDS.users.agent,
      date: daysOffsetISO(-30),
      note: "Completed villa tour and submitted formal offer.",
    },
    {
      id: "41000000-0000-4000-8000-000000000003",
      createdAt: daysOffsetISO(-48),
      updatedAt: daysOffsetISO(-48),
      leadId: IDS.leads.l4,
      fromStatus: null,
      toStatus: "new",
      userId: IDS.users.agent,
      date: daysOffsetISO(-48),
    },
    {
      id: "41000000-0000-4000-8000-000000000004",
      createdAt: daysOffsetISO(-12),
      updatedAt: daysOffsetISO(-12),
      leadId: IDS.leads.l4,
      fromStatus: "negotiation",
      toStatus: "won",
      userId: IDS.users.manager,
      date: daysOffsetISO(-12),
      note: "Closed Allegria Duplex sale.",
    },
    {
      id: "41000000-0000-4000-8000-000000000005",
      createdAt: daysOffsetISO(-4),
      updatedAt: daysOffsetISO(-4),
      leadId: IDS.leads.l5,
      fromStatus: "contacted",
      toStatus: "lost",
      userId: IDS.users.agent,
      date: daysOffsetISO(-4),
      note: "Client postponed retail branch expansion until Q4.",
    },
  ];

  const appointments: Appointment[] = [
    {
      id: "70000000-0000-4000-8000-000000000001",
      createdAt: daysOffsetISO(-2),
      updatedAt: now,
      customerId: IDS.customers.c3,
      agentId: IDS.users.agent,
      propertyId: IDS.properties.p3,
      leadId: IDS.leads.l2,
      type: "viewing",
      start: daysOffsetISO(1, 11),
      end: daysOffsetISO(1, 12),
      location: "11 Brazil Street, Zamalek",
      status: "confirmed",
      notes: "Bring landlord lease terms and building maintenance schedule.",
    },
    {
      id: "70000000-0000-4000-8000-000000000002",
      createdAt: daysOffsetISO(-1),
      updatedAt: now,
      customerId: IDS.customers.c5,
      agentId: IDS.users.agent,
      propertyId: IDS.properties.p4,
      leadId: IDS.leads.l3,
      type: "viewing",
      start: daysOffsetISO(2, 14),
      end: daysOffsetISO(2, 15),
      location: "Plot 44, South Teseen Street, New Cairo",
      status: "scheduled",
      notes: "First site inspection with client operations director.",
    },
  ];

  const deals: Deal[] = [
    {
      id: IDS.deals.d1,
      createdAt: daysOffsetISO(-25),
      updatedAt: daysOffsetISO(-12),
      leadId: IDS.leads.l4,
      customerId: IDS.customers.c2,
      propertyId: IDS.properties.p5,
      agentId: IDS.users.agent,
      type: "sale",
      value: 14_200_000,
      commissionRate: 2.5,
      commissionAmount: 355_000,
      expectedClose: daysOffsetISO(-12),
      actualClose: daysOffsetISO(-12),
      status: "completed",
      approvedById: IDS.users.manager,
      approvedAt: daysOffsetISO(-13),
      notes: "Standard 2.5% agency commission collected on transfer.",
      reservedProperty: false,
    },
    {
      id: IDS.deals.d2,
      createdAt: daysOffsetISO(-8),
      updatedAt: now,
      leadId: IDS.leads.l1,
      customerId: IDS.customers.c2,
      propertyId: IDS.properties.p2,
      agentId: IDS.users.agent,
      type: "sale",
      value: 28_000_000,
      commissionRate: 2.5,
      commissionAmount: 700_000,
      expectedClose: daysOffsetISO(10),
      status: "pending_approval",
      notes: "Awaiting Sales Manager approval of payment installment schedule.",
      reservedProperty: true,
    },
    {
      id: IDS.deals.d3,
      createdAt: daysOffsetISO(-5),
      updatedAt: now,
      leadId: IDS.leads.l2,
      customerId: IDS.customers.c3,
      propertyId: IDS.properties.p3,
      agentId: IDS.users.agent,
      type: "rent",
      value: 780_000, // 12 months * 65,000 EGP total contract value
      commissionRate: 8.33,
      commissionAmount: 65_000,
      expectedClose: daysOffsetISO(7),
      leaseStart: daysOffsetISO(15),
      leaseEnd: daysOffsetISO(380),
      status: "negotiation",
      notes: "12-month lease draft under review; 1 month commission.",
      reservedProperty: false,
    },
  ];

  const transactions: Transaction[] = [
    {
      id: IDS.transactions.t1,
      createdAt: daysOffsetISO(-12),
      updatedAt: daysOffsetISO(-12),
      dealId: IDS.deals.d1,
      primaryKey: `primary:${IDS.deals.d1}`,
      isReversal: false,
      value: 14_200_000,
      commission: 355_000,
      date: daysOffsetISO(-12),
    },
  ];

  const interactions: Interaction[] = [
    {
      id: "80000000-0000-4000-8000-000000000001",
      createdAt: daysOffsetISO(-5),
      updatedAt: daysOffsetISO(-5),
      customerId: IDS.customers.c2,
      userId: IDS.users.agent,
      type: "call",
      date: daysOffsetISO(-5),
      description: "Reviewed down-payment milestone for Katameya Heights villa.",
      outcome: "Client confirmed 25% deposit readiness.",
      nextFollowUp: daysOffsetISO(1),
    },
    {
      id: "80000000-0000-4000-8000-000000000002",
      createdAt: daysOffsetISO(-3),
      updatedAt: daysOffsetISO(-3),
      customerId: IDS.customers.c3,
      userId: IDS.users.support,
      type: "complaint",
      date: daysOffsetISO(-3),
      description:
        "Client requested updated floor plan and parking permit confirmation before viewing.",
      outcome: "Escalated to listing agent Omar; documents attached.",
    },
  ];

  const tasks: Task[] = [
    {
      id: "90000000-0000-4000-8000-000000000001",
      createdAt: daysOffsetISO(-4),
      updatedAt: now,
      title: "Prepare Katameya Heights Reservation Contract",
      description: "Verify title deed copy and submit for manager sign-off.",
      assigneeId: IDS.users.agent,
      customerId: IDS.customers.c2,
      propertyId: IDS.properties.p2,
      dealId: IDS.deals.d2,
      dueDate: daysOffsetISO(-1), // Intentionally overdue to demonstrate dynamic overdue badge
      priority: "urgent",
      status: "in_progress",
    },
    {
      id: "90000000-0000-4000-8000-000000000002",
      createdAt: daysOffsetISO(-2),
      updatedAt: now,
      title: "Confirm Zamalek Viewing Keys with Owner",
      description: "Call Tarek El-Shazly to confirm concierge key handoff.",
      assigneeId: IDS.users.support,
      customerId: IDS.customers.c1,
      propertyId: IDS.properties.p3,
      dueDate: daysOffsetISO(1),
      priority: "high",
      status: "pending",
    },
  ];

  const notifications: Notification[] = [
    {
      id: "a0000000-0000-4000-8000-000000000001",
      createdAt: daysOffsetISO(-1),
      updatedAt: daysOffsetISO(-1),
      userId: IDS.users.manager,
      title: "Deal Awaiting Approval",
      message:
        "Corner Standalone Villa in Katameya Heights (28,000,000 EGP) is Pending Approval.",
      category: "deal",
      entityType: "deal",
      entityId: IDS.deals.d2,
      read: false,
      actionUrl: `/deals/view?id=${IDS.deals.d2}`,
    },
    {
      id: "a0000000-0000-4000-8000-000000000002",
      createdAt: daysOffsetISO(-1),
      updatedAt: daysOffsetISO(-1),
      userId: IDS.users.agent,
      title: "Upcoming Zamalek Viewing",
      message: "Viewing with Hossam Abdel-Aziz scheduled tomorrow at 11:00.",
      category: "appointment",
      entityType: "appointment",
      entityId: "70000000-0000-4000-8000-000000000001",
      read: false,
      actionUrl: "/appointments",
    },
  ];

  const auditLogs: AuditLog[] = [
    {
      id: "b0000000-0000-4000-8000-000000000001",
      createdAt: daysOffsetISO(-12),
      updatedAt: daysOffsetISO(-12),
      userId: IDS.users.manager,
      action: "complete",
      entityType: "deal",
      entityId: IDS.deals.d1,
      summary: "Completed Allegria Duplex sale (EGP 14,200,000).",
    },
    {
      id: "b0000000-0000-4000-8000-000000000002",
      createdAt: daysOffsetISO(-8),
      updatedAt: daysOffsetISO(-8),
      userId: IDS.users.agent,
      action: "update",
      entityType: "deal",
      entityId: IDS.deals.d2,
      summary: "Moved Katameya Heights deal to Pending Approval and reserved property.",
    },
  ];

  const appSettings: AppSettings = {
    id: "default",
    agencyName: "Nile Crest Real Estate",
    defaultCommissionRate: 2.5,
    seedVersion: 1,
    lastSeededAt: now,
  };

  await db.transaction(
    "rw",
    [
      db.users,
      db.customers,
      db.properties,
      db.leads,
      db.leadHistory,
      db.appointments,
      db.deals,
      db.transactions,
      db.interactions,
      db.tasks,
      db.notifications,
      db.auditLogs,
      db.appSettings,
    ],
    async () => {
      await db.users.bulkAdd(users);
      await db.customers.bulkAdd(customers);
      await db.properties.bulkAdd(properties);
      await db.leads.bulkAdd(leads);
      await db.leadHistory.bulkAdd(leadHistory);
      await db.appointments.bulkAdd(appointments);
      await db.deals.bulkAdd(deals);
      await db.transactions.bulkAdd(transactions);
      await db.interactions.bulkAdd(interactions);
      await db.tasks.bulkAdd(tasks);
      await db.notifications.bulkAdd(notifications);
      await db.auditLogs.bulkAdd(auditLogs);
      await db.appSettings.put(appSettings);
    }
  );
}

export async function seedDatabaseIfEmpty(
  db: RealEstateCrmDB = getDb()
): Promise<boolean> {
  const userCount = await db.users.count();
  if (userCount > 0) return false;
  await seedDatabase(db);
  return true;
}

export async function resetToDemoData(
  db: RealEstateCrmDB = getDb()
): Promise<void> {
  await db.transaction(
    "rw",
    [
      db.users,
      db.customers,
      db.properties,
      db.propertyImages,
      db.leads,
      db.leadHistory,
      db.appointments,
      db.deals,
      db.transactions,
      db.interactions,
      db.tasks,
      db.notifications,
      db.auditLogs,
      db.appSettings,
    ],
    async () => {
      await Promise.all([
        db.users.clear(),
        db.customers.clear(),
        db.properties.clear(),
        db.propertyImages.clear(),
        db.leads.clear(),
        db.leadHistory.clear(),
        db.appointments.clear(),
        db.deals.clear(),
        db.transactions.clear(),
        db.interactions.clear(),
        db.tasks.clear(),
        db.notifications.clear(),
        db.auditLogs.clear(),
        db.appSettings.clear(),
      ]);
    }
  );
  await seedDatabase(db);
}
