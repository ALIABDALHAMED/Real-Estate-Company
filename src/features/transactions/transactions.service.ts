import { transactionsRepo } from "@/data/repositories/transactions.repo";
import { dealsRepo } from "@/data/repositories/deals.repo";
import type { RealEstateCrmDB } from "@/data/db";
import {
  AuthorizationError,
  assertAuthenticated,
  canApproveDeal,
  canViewDeal,
} from "@/domain/permissions";
import { BusinessRuleError } from "@/domain/rules";
import type { PublicUser, Transaction } from "@/domain/types";

export const transactionsService = {
  async list(
    currentUser: PublicUser | null,
    db?: RealEstateCrmDB
  ): Promise<Transaction[]> {
    assertAuthenticated(currentUser);
    if (currentUser.role === "support") {
      throw new AuthorizationError(
        "Support accounts cannot access financial transactions."
      );
    }

    const [txs, deals] = await Promise.all([
      transactionsRepo.listAll(db),
      dealsRepo.listAll(db),
    ]);

    const visibleDealIds = new Set(
      deals.filter((d) => canViewDeal(currentUser, d)).map((d) => d.id)
    );
    return txs.filter((tx) => visibleDealIds.has(tx.dealId));
  },

  async reverse(
    currentUser: PublicUser | null,
    transactionId: string,
    reason: string,
    db?: RealEstateCrmDB
  ): Promise<Transaction> {
    assertAuthenticated(currentUser);
    if (!canApproveDeal(currentUser)) {
      throw new AuthorizationError(
        "Only Sales Managers and Admins can reverse completed transactions."
      );
    }
    if (!reason || reason.trim().length < 3) {
      throw new BusinessRuleError(
        "A reversal reason (at least 3 characters) is required."
      );
    }

    return transactionsRepo.reverseTransaction(
      {
        originalTransactionId: transactionId,
        userId: currentUser.id,
        reason: reason.trim(),
      },
      db
    );
  },
};
