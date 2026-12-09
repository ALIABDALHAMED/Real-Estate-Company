import { getDb, type RealEstateCrmDB } from "../db";
import { withStorageErrorHandling } from "../storage";
import type { Property, PropertyImage } from "@/domain/types";

export const propertiesRepo = {
  async listAll(db: RealEstateCrmDB = getDb()): Promise<Property[]> {
    return db.properties.toArray();
  },

  async getById(
    id: string,
    db: RealEstateCrmDB = getDb()
  ): Promise<Property | undefined> {
    return db.properties.get(id);
  },

  async create(
    property: Property,
    db: RealEstateCrmDB = getDb()
  ): Promise<Property> {
    return withStorageErrorHandling(async () => {
      await db.properties.add(property);
      return property;
    });
  },

  async update(
    id: string,
    changes: Partial<Property>,
    db: RealEstateCrmDB = getDb()
  ): Promise<void> {
    return withStorageErrorHandling(async () => {
      await db.properties.update(id, {
        ...changes,
        updatedAt: new Date().toISOString(),
      });
    });
  },

  async listImages(
    propertyId: string,
    db: RealEstateCrmDB = getDb()
  ): Promise<PropertyImage[]> {
    return db.propertyImages
      .where("propertyId")
      .equals(propertyId)
      .sortBy("order");
  },

  async addImage(
    image: PropertyImage,
    db: RealEstateCrmDB = getDb()
  ): Promise<PropertyImage> {
    return withStorageErrorHandling(async () => {
      await db.propertyImages.add(image);
      return image;
    });
  },

  async deleteImage(
    imageId: string,
    db: RealEstateCrmDB = getDb()
  ): Promise<void> {
    await db.propertyImages.delete(imageId);
  },

  async reorderImages(
    updates: Array<{ id: string; order: number }>,
    db: RealEstateCrmDB = getDb()
  ): Promise<void> {
    await db.transaction("rw", db.propertyImages, async () => {
      const now = new Date().toISOString();
      for (const item of updates) {
        await db.propertyImages.update(item.id, {
          order: item.order,
          updatedAt: now,
        });
      }
    });
  },
};
