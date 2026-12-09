import { getDb, type RealEstateCrmDB } from "../db";
import { withStorageErrorHandling } from "../storage";
import type { AuditLog, LeadHistory, Transaction } from "@/domain/types";
import { newId } from "@/lib/crypto";

/**
 * Transactions are immutable once recorded: no update or delete methods exist.
 * Corrections must go through `reverseTransaction`.
 */
export const transactionsRepo = {
  async listAll(db: RealEstateCrmDB = getDb()): Promise<Transaction[]> {
    return db.transactions.orderBy("date").reverse().toArray();
  },

  async getById(
    id: string,
    db: RealEstateCrmDB = getDb()
  ): Promise<Transaction | undefined> {
    return db.transactions.get(id);
  },

  async listByDealId(
    dealId: string,
    db: RealEstateCrmDB = getDb()
  ): Promise<Transaction[]> {
    return db.transactions.where("dealId").equals(dealId).toArray();
  },

  /**
   * Fix #3: Uses `rev:<originalTransactionId>` unique primaryKey so a transaction
   * can be reversed only once. Atomically cancels the deal, sets the property
   * Available, returns the linked lead to Negotiation, and logs history + audit.
   */
  async reverseTransaction(
    params: {
      originalTransactionId: string;
      userId: string;
      reason: string;
    },
    db: RealEstateCrmDB = getDb()
  ): Promise<Transaction> {
    const { originalTransactionId, userId, reason } = params;
    const now = new Date().toISOString();

    return withStorageErrorHandling(async () => {
      return db.transaction(
        "rw",
        [
          db.transactions,
          db.deals,
          db.properties,
          db.leads,
          db.leadHistory,
          db.auditLogs,
        ],
        async () => {
          const original = await db.transactions.get(originalTransactionId);
          if (!original) {
            throw new Error("Original transaction not found.");
          }
          if (original.isReversal) {
            throw new Error("Cannot reverse a reversal transaction.");
          }

          const reversalKey = `rev:${original.id}`;
          const existingReversal = await db.transactions
            .where("primaryKey")
            .equals(reversalKey)
            .first();
          if (existingReversal) {
            throw new Error("This transaction has already been reversed.");
          }

          const reversal: Transaction = {
            id: newId(),
            createdAt: now,
            updatedAt: now,
            dealId: original.dealId,
            primaryKey: reversalKey,
            isReversal: true,
            reversedTransactionId: original.id,
            value: -original.value,
            commission: -original.commission,
            date: now,
            reason,
          };
          await db.transactions.add(reversal);

          const deal = await db.deals.get(original.dealId);
          if (!deal) {
            throw new Error("Linked deal not found for transaction.");
          }

          await db.deals.update(deal.id, {
            status: "cancelled",
            closeReason: `Transaction reversed: ${reason}`,
            reservedProperty: false,
            updatedAt: now,
          });

          await db.properties.update(deal.propertyId, {
            status: "available",
            updatedAt: now,
          });

          if (deal.leadId) {
            const lead = await db.leads.get(deal.leadId);
            if (lead) {
              const previousStatus = lead.status;
              await db.leads.update(lead.id, {
                status: "negotiation",
                lostReason: undefined,
                updatedAt: now,
              });
              const history: LeadHistory = {
                id: newId(),
                createdAt: now,
                updatedAt: now,
                leadId: lead.id,
                fromStatus: previousStatus,
                toStatus: "negotiation",
                userId,
                date: now,
                note: `Returned to Negotiation after transaction reversal: ${reason}`,
              };
              await db.leadHistory.add(history);
            }
          }

          const audit: AuditLog = {
            id: newId(),
            createdAt: now,
            updatedAt: now,
            userId,
            action: "reverse",
            entityType: "transaction",
            entityId: original.id,
            summary: `Reversed transaction ${original.id} (reason: ${reason})`,
            metadata: {
              dealId: deal.id,
              reversalTransactionId: reversal.id,
            },
          };
          await db.auditLogs.add(audit);

          return reversal;
        }
      );
    });
  },
};
