export class StorageQuotaError extends Error {
  constructor(
    message = "Browser storage quota exceeded. Export a backup and free space by removing unused property images."
  ) {
    super(message);
    this.name = "StorageQuotaError";
  }
}

export interface StorageEstimateInfo {
  supported: boolean;
  usageBytes: number;
  quotaBytes: number;
  percentUsed: number;
  persisted: boolean | null;
}

export function isQuotaExceededError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const e = err as { name?: string; message?: string };
  return (
    e.name === "QuotaExceededError" ||
    e.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    Boolean(e.message?.toLowerCase().includes("quota"))
  );
}

export async function withStorageErrorHandling<T>(
  operation: () => Promise<T>
): Promise<T> {
  try {
    return await operation();
  } catch (err) {
    if (isQuotaExceededError(err)) {
      throw new StorageQuotaError();
    }
    throw err;
  }
}

export async function requestPersistentStorage(): Promise<boolean | null> {
  if (
    typeof navigator === "undefined" ||
    !navigator.storage ||
    typeof navigator.storage.persist !== "function"
  ) {
    return null;
  }
  try {
    const already =
      typeof navigator.storage.persisted === "function"
        ? await navigator.storage.persisted()
        : false;
    if (already) return true;
    return await navigator.storage.persist();
  } catch {
    return null;
  }
}

export async function getStorageEstimate(): Promise<StorageEstimateInfo> {
  if (
    typeof navigator === "undefined" ||
    !navigator.storage ||
    typeof navigator.storage.estimate !== "function"
  ) {
    return {
      supported: false,
      usageBytes: 0,
      quotaBytes: 0,
      percentUsed: 0,
      persisted: null,
    };
  }
  const estimate = await navigator.storage.estimate();
  const usageBytes = estimate.usage ?? 0;
  const quotaBytes = estimate.quota ?? 0;
  const percentUsed =
    quotaBytes > 0 ? Math.min(100, (usageBytes / quotaBytes) * 100) : 0;
  let persisted: boolean | null = null;
  if (typeof navigator.storage.persisted === "function") {
    persisted = await navigator.storage.persisted().catch(() => null);
  }
  return {
    supported: true,
    usageBytes,
    quotaBytes,
    percentUsed,
    persisted,
  };
}
