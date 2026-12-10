import { propertiesRepo } from "@/data/repositories/properties.repo";
import { customersRepo } from "@/data/repositories/customers.repo";
import { usersRepo } from "@/data/repositories/users.repo";
import { leadsRepo } from "@/data/repositories/leads.repo";
import { dealsRepo } from "@/data/repositories/deals.repo";
import { appointmentsRepo } from "@/data/repositories/appointments.repo";
import { auditRepo } from "@/data/repositories/audit.repo";
import type { RealEstateCrmDB } from "@/data/db";
import {
  assertAuthenticated,
  assertCanManageProperties,
  canViewAppointment,
  canViewDeal,
  canViewLead,
} from "@/domain/permissions";
import { propertyInputSchema } from "@/domain/schemas";
import type {
  Appointment,
  Customer,
  Deal,
  Lead,
  Property,
  PropertyImage,
  PublicUser,
} from "@/domain/types";
import { newId } from "@/lib/crypto";
import {
  MAX_IMAGES_PER_PROPERTY,
  MAX_IMAGE_BYTES,
  validateImageMimeType,
} from "./image-utils";
import { toPublicUser } from "@/features/auth/auth.service";

export type PropertyFormInput = z.input<typeof propertyInputSchema>;
import type { z } from "zod";

export interface PropertyDetailData {
  property: Property;
  images: PropertyImage[];
  owner: Customer | null;
  agent: PublicUser | null;
  deals: Deal[];
  appointments: Appointment[];
  matchingLeads: Lead[];
}

export function findMatchingLeadsForProperty(
  property: Property,
  leads: Lead[]
): Lead[] {
  if (property.status === "sold" || property.status === "inactive") {
    return [];
  }
  const propLocation = `${property.district} ${property.city}`.toLowerCase();

  return leads.filter((lead) => {
    if (!lead.active || lead.status === "won" || lead.status === "lost") {
      return false;
    }
    if (lead.listingType !== property.listingType) return false;
    if (lead.propertyType && lead.propertyType !== property.type) return false;
    if (
      lead.minBudget !== undefined &&
      property.price < lead.minBudget * 0.85
    ) {
      return false;
    }
    if (
      lead.maxBudget !== undefined &&
      property.price > lead.maxBudget * 1.15
    ) {
      return false;
    }
    if (
      lead.bedrooms !== undefined &&
      property.bedrooms !== undefined &&
      property.bedrooms < lead.bedrooms
    ) {
      return false;
    }
    if (
      lead.preferredLocation &&
      !propLocation.includes(lead.preferredLocation.trim().toLowerCase())
    ) {
      return false;
    }
    return true;
  });
}

export const propertiesService = {
  async list(
    currentUser: PublicUser | null,
    db?: RealEstateCrmDB
  ): Promise<Property[]> {
    assertAuthenticated(currentUser);
    return propertiesRepo.listAll(db);
  },

  async listCoverImages(
    currentUser: PublicUser | null,
    propertyIds: string[],
    db?: RealEstateCrmDB
  ): Promise<Map<string, PropertyImage>> {
    assertAuthenticated(currentUser);
    const map = new Map<string, PropertyImage>();
    await Promise.all(
      propertyIds.map(async (id) => {
        const imgs = await propertiesRepo.listImages(id, db);
        if (imgs[0]) map.set(id, imgs[0]);
      })
    );
    return map;
  },

  async getDetail(
    currentUser: PublicUser | null,
    id: string,
    db?: RealEstateCrmDB
  ): Promise<PropertyDetailData> {
    assertAuthenticated(currentUser);
    const property = await propertiesRepo.getById(id, db);
    if (!property) {
      throw new Error("Property not found.");
    }

    const [images, owner, agentUser, allDeals, allAppointments, allLeads] =
      await Promise.all([
        propertiesRepo.listImages(id, db),
        customersRepo.getById(property.ownerCustomerId, db),
        usersRepo.getById(property.assignedAgentId, db),
        dealsRepo.listByPropertyId(id, db),
        appointmentsRepo.listAll(db),
        leadsRepo.listAll(db),
      ]);

    const visibleLeads = allLeads.filter((l) => canViewLead(currentUser, l));
    const matchingLeads = findMatchingLeadsForProperty(property, visibleLeads);

    return {
      property,
      images,
      owner: owner ?? null,
      agent: agentUser ? toPublicUser(agentUser) : null,
      deals: allDeals.filter((d) => canViewDeal(currentUser, d)),
      appointments: allAppointments.filter(
        (a) => a.propertyId === id && canViewAppointment(currentUser, a)
      ),
      matchingLeads,
    };
  },

  async create(
    currentUser: PublicUser | null,
    rawInput: PropertyFormInput,
    db?: RealEstateCrmDB
  ): Promise<Property> {
    assertAuthenticated(currentUser);
    assertCanManageProperties(currentUser);

    const parsed = propertyInputSchema.parse(rawInput);
    const now = new Date().toISOString();
    const property: Property = {
      id: newId(),
      createdAt: now,
      updatedAt: now,
      ...parsed,
      rentPeriod:
        parsed.listingType === "rent" ? parsed.rentPeriod : undefined,
    };

    await propertiesRepo.create(property, db);
    await auditRepo.add(
      {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        userId: currentUser.id,
        action: "create",
        entityType: "property",
        entityId: property.id,
        summary: `Created property ${property.title}`,
      },
      db
    );
    return property;
  },

  async update(
    currentUser: PublicUser | null,
    id: string,
    rawInput: PropertyFormInput,
    db?: RealEstateCrmDB
  ): Promise<void> {
    assertAuthenticated(currentUser);
    assertCanManageProperties(currentUser);

    const existing = await propertiesRepo.getById(id, db);
    if (!existing) throw new Error("Property not found.");

    const parsed = propertyInputSchema.parse(rawInput);
    const now = new Date().toISOString();

    await propertiesRepo.update(
      id,
      {
        ...parsed,
        rentPeriod:
          parsed.listingType === "rent" ? parsed.rentPeriod : undefined,
      },
      db
    );

    await auditRepo.add(
      {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        userId: currentUser.id,
        action: "update",
        entityType: "property",
        entityId: id,
        summary: `Updated property ${parsed.title}`,
      },
      db
    );
  },

  async deactivate(
    currentUser: PublicUser | null,
    id: string,
    db?: RealEstateCrmDB
  ): Promise<void> {
    assertAuthenticated(currentUser);
    assertCanManageProperties(currentUser);

    const existing = await propertiesRepo.getById(id, db);
    if (!existing) throw new Error("Property not found.");

    const now = new Date().toISOString();
    await propertiesRepo.update(id, { status: "inactive" }, db);
    await auditRepo.add(
      {
        id: newId(),
        createdAt: now,
        updatedAt: now,
        userId: currentUser.id,
        action: "deactivate",
        entityType: "property",
        entityId: id,
        summary: `Deactivated property ${existing.title}`,
      },
      db
    );
  },

  async addImage(
    currentUser: PublicUser | null,
    propertyId: string,
    payload: { blob: Blob; mimeType: string; fileName: string; size: number },
    db?: RealEstateCrmDB
  ): Promise<PropertyImage> {
    assertAuthenticated(currentUser);
    assertCanManageProperties(currentUser);
    validateImageMimeType(payload.mimeType);
    if (payload.size > MAX_IMAGE_BYTES) {
      throw new Error("Image exceeds the 1.5 MB size limit.");
    }

    const existingImages = await propertiesRepo.listImages(propertyId, db);
    if (existingImages.length >= MAX_IMAGES_PER_PROPERTY) {
      throw new Error(
        `Maximum ${MAX_IMAGES_PER_PROPERTY} images allowed per property.`
      );
    }

    const now = new Date().toISOString();
    const maxOrder = existingImages.reduce(
      (max, img) => Math.max(max, img.order),
      -1
    );
    const image: PropertyImage = {
      id: newId(),
      createdAt: now,
      updatedAt: now,
      propertyId,
      blob: payload.blob,
      mimeType: payload.mimeType,
      fileName: payload.fileName,
      size: payload.size,
      order: maxOrder + 1,
    };
    return propertiesRepo.addImage(image, db);
  },

  async deleteImage(
    currentUser: PublicUser | null,
    imageId: string,
    db?: RealEstateCrmDB
  ): Promise<void> {
    assertAuthenticated(currentUser);
    assertCanManageProperties(currentUser);
    await propertiesRepo.deleteImage(imageId, db);
  },

  async moveImage(
    currentUser: PublicUser | null,
    propertyId: string,
    imageId: string,
    direction: "left" | "right",
    db?: RealEstateCrmDB
  ): Promise<void> {
    assertAuthenticated(currentUser);
    assertCanManageProperties(currentUser);
    const images = await propertiesRepo.listImages(propertyId, db);
    const idx = images.findIndex((i) => i.id === imageId);
    if (idx === -1) return;
    const swapIdx = direction === "left" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= images.length) return;

    const current = images[idx]!;
    const target = images[swapIdx]!;
    await propertiesRepo.reorderImages(
      [
        { id: current.id, order: target.order },
        { id: target.id, order: current.order },
      ],
      db
    );
  },
};
