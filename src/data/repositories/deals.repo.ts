import { getDb, type RealEstateCrmDB } from "../db";
import { withStorageErrorHandling } from "../storage";
import { shouldReleasePropertyOnDealClose } from "@/domain/rules";
import type {
  AuditLog,
  Deal,
  DealStatus,
  LeadHistory,
  Transaction,
} from "@/domain/types";
import { newId } from "@/lib/crypto";

export const dealsRepo = {
  async listAll(db: RealEstateCrmDB = getDb()): Promise<Deal[]> {
    return db.deals.toArray();
  },

  async listByPropertyId(
    propertyId: string,
    db: RealEstateCrmDB = getDb()
  ): Promise<Deal[]> {
    return db.deals.where("propertyId").equals(propertyId).toArray();
  },

  async getById(id: string, db: RealEstateCrmDB = getDb()): Promise<Deal | undefined> {
    return db.deals.get(id);
  },

  async create(deal: Deal, db: RealEstateCrmDB = getDb()): Promise<Deal> {
    return withStorageErrorHandling(async () => {
      await db.deals.add(deal);
      return deal;
    });
  },

  async update(
    id: string,
    changes: Partial<Deal>,
    db: RealEstateCrmDB = getDb()
  ): Promise<void> {
    return withStorageErrorHandling(async () => {
      await db.deals.update(id, {
        ...changes,
        updatedAt: new Date().toISOString(),
      });
    });
  },

  async transitionStatusWithPropertySync(
    params: {
      dealId: string;
      toStatus: DealStatus;
      userId: string;
      closeReason?: string;
    },
    db: RealEstateCrmDB = getDb()
  ): Promise<void> {
    const { dealId, toStatus, userId, closeReason } = params;
    const now = new Date().toISOString();

    return withStorageErrorHandling(async () => {
      await db.transaction(
        "rw",
        [db.deals, db.properties, db.auditLogs],
        async () => {
          const deal = await db.deals.get(dealId);
          if (!deal) throw new Error("Deal not found.");
          const property = await db.properties.get(deal.propertyId);
          if (!property) throw new Error("Linked property not found.");

          const dealPatch: Partial<Deal> = {
            status: toStatus,
            updatedAt: now,
          };

          if (toStatus === "pending_approval") {
            dealPatch.reservedProperty = true;
            await db.properties.update(property.id, {
              status: "reserved",
              updatedAt: now,
            });
          } else if (toStatus === "contract_signed") {
            dealPatch.approvedById = userId;
            dealPatch.approvedAt = now;
          } else if (toStatus === "cancelled" || toStatus === "lost") {
            dealPatch.closeReason = closeReason;
            // Fix #2: Release property ONLY if this deal reserved it
            if (shouldReleasePropertyOnDealClose(deal, property)) {
              await db.properties.update(property.id, {
                status: "available",
                updatedAt: now,
              });
              dealPatch.reservedProperty = false;
            }
          }

          await db.deals.update(dealId, dealPatch);

          const log: AuditLog = {
            id: newId(),
            createdAt: now,
            updatedAt: now,
            userId,
            action: toStatus === "contract_signed" ? "approve" : "update",
            entityType: "deal",
            entityId: dealId,
            summary: `Deal moved from ${deal.status} to ${toStatus}`,
          };
          await db.auditLogs.add(log);
        }
      );
    });
  },

  async completeDealAtomic(
    params: {
      dealId: string;
      userId: string;
    },
    db: RealEstateCrmDB = getDb()
  ): Promise<Transaction> {
    const { dealId, userId } = params;
    const now = new Date().toISOString();

    return withStorageErrorHandling(async () => {
      return db.transaction(
        "rw",
        [
          db.deals,
          db.transactions,
          db.properties,
          db.leads,
          db.leadHistory,
          db.auditLogs,
        ],
        async () => {
          const deal = await db.deals.get(dealId);
          if (!deal) throw new Error("Deal not found.");

          const tx: Transaction = {
            id: newId(),
            createdAt: now,
            updatedAt: now,
            dealId: deal.id,
            primaryKey: `primary:${deal.id}`,
            isReversal: false,
            value: deal.value,
            commission: deal.commissionAmount,
            date: now,
          };
          await db.transactions.add(tx);

          await db.deals.update(deal.id, {
            status: "completed",
            actualClose: now,
            approvedById: deal.approvedById ?? userId,
            approvedAt: deal.approvedAt ?? now,
            reservedProperty: false,
            updatedAt: now,
          });

          await db.properties.update(deal.propertyId, {
            status: deal.type === "sale" ? "sold" : "rented",
            updatedAt: now,
          });

          if (deal.leadId) {
            const lead = await db.leads.get(deal.leadId);
            if (lead && lead.status !== "won") {
              await db.leads.update(lead.id, {
                status: "won",
                updatedAt: now,
              });
              const history: LeadHistory = {
                id: newId(),
                createdAt: now,
                updatedAt: now,
                leadId: lead.id,
                fromStatus: lead.status,
                toStatus: "won",
                userId,
                date: now,
                note: "Automatically marked Won on deal completion.",
              };
              await db.leadHistory.add(history);
            }
          }

          await db.auditLogs.add({
            id: newId(),
            createdAt: now,
            updatedAt: now,
            userId,
            action: "complete",
            entityType: "deal",
            entityId: deal.id,
            summary: `Completed ${deal.type} deal and recorded transaction ${tx.id}`,
          });

          return tx;
        }
      );
    });
  },
};
