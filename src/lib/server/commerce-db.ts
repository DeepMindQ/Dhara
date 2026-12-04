import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";

// Allocate a sequence within the caller's transaction. Never use count + 1.
export async function allocateDocumentNumber(tx: Prisma.TransactionClient, series: string): Promise<number> {
  if (!/^[A-Z0-9-]{1,40}$/.test(series)) throw new Error("Invalid sequence series");
  const rows = await tx.$queryRaw<{ lastValue: number }[]>`
    INSERT INTO "DocumentSequence" ("series", "lastValue") VALUES (${series}, 1)
    ON CONFLICT ("series") DO UPDATE SET "lastValue" = "DocumentSequence"."lastValue" + 1
    RETURNING "lastValue"
  `;
  return rows[0].lastValue;
}

// M2 primitive only. Caller must persist reservation, allocation and movement
// within the same transaction. Full FEFO, expiry/release, and checkout wiring are M4.
export async function holdBatchUnits(tx: Prisma.TransactionClient, batchId: string, qty: number, now = new Date()): Promise<boolean> {
  if (!Number.isSafeInteger(qty) || qty <= 0 || qty > 2147483647) throw new Error("Invalid quantity");
  const result = await tx.inventoryBatch.updateMany({
    where: { id: batchId, available: { gte: qty }, expiresAt: { gt: now }, quarantined: false, variant: { active: true } },
    data: { available: { decrement: qty }, reserved: { increment: qty } },
  });
  return result.count === 1;
}

export const inCommerceTransaction = <T>(work: (tx: Prisma.TransactionClient) => Promise<T>) =>
  db.$transaction(work, { maxWait: 10000, timeout: 15000 });
