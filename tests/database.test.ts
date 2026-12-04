// Database concurrency tests — the atomic primitives that guard money and
// stock: invoice-number sequences (Counter), FEFO batch allocation
// (planAndReserveBatches), webhook-event idempotency and the negative-stock
// CHECK constraint. Run against a disposable local PostgreSQL only.
import { test, expect } from "bun:test";
import { randomUUID } from "node:crypto";

const LOCAL_DB = /^postgresql:\/\/[^@]+@(?:127\.0\.0\.1|localhost):543\d\/dhara[a-z0-9_]*(?:\?[^\/]*)?$/;
if (!LOCAL_DB.test(process.env.DATABASE_URL ?? "")) {
  throw new Error("Use an isolated local PostgreSQL test database only.");
}

const { db } = await import("../src/lib/db");
const { nextInvoiceNo } = await import("../src/lib/server/orders");
const { planAndReserveBatches, InsufficientStockError } = await import("../src/lib/server/inventory");
type Allocation = Awaited<ReturnType<typeof planAndReserveBatches>>;

const tx = <T>(work: Parameters<typeof db.$transaction>[0]) =>
  db.$transaction(work, { maxWait: 10000, timeout: 20000 }) as Promise<T>;

const immediate = async <T>(p: { then: Promise<T>["then"] }) => p as unknown as Promise<T>;

// nextInvoiceNo returns INV-YYYYMM-<base36>; compare the numeric sequence.
const num = (inv: string) => parseInt(inv.slice(inv.lastIndexOf("-") + 1), 36);

test("25 concurrent invoice numbers are unique, ordered and rollback-safe", async () => {
  const before = await db.counter.findUnique({ where: { key: "invoice" } });
  const numbers = await Promise.all(
    Array.from({ length: 25 }, () => tx<string>((t) => nextInvoiceNo(t)))
  );
  const nums = numbers.map(num).sort((a, b) => a - b);
  expect(new Set(nums).size).toBe(25); // unique
  expect(nums.every((n, i) => i === 0 || n === nums[i - 1] + 1)).toBe(true); // gapless
  if (before) expect(nums[0]).toBe((before.n ?? 0) + 1); // continues the sequence
  // A rolled-back transaction must not consume a number.
  const current = nums[nums.length - 1];
  await expect(
    tx(async (t) => {
      const inv = await nextInvoiceNo(t);
      if (num(inv) !== current + 1) throw new Error(`unexpected number ${inv}`);
      throw new Error("rollback");
    })
  ).rejects.toThrow("rollback");
  const afterRollback = await tx<string>((t) => nextInvoiceNo(t));
  expect(num(afterRollback)).toBe(current + 1);
}, 60000);

test("FEFO allocation cannot oversell; expired and recalled batches are never served", async () => {
  const key = randomUUID().slice(0, 8);
  const product = await db.product.create({
    data: {
      slug: `test-${key}`,
      name: "Test only",
      category: "oils",
      image: "",
      packs: JSON.stringify([{ id: "p1", label: "Test 1 L", sub: "t", price: 100 }]),
    },
  });
  const day = 86400000;
  const now = Date.now();
  const mk = (code: string, bestBefore: Date | null, qty: number, status = "active") =>
    db.productBatch.create({
      data: {
        productId: product.id,
        packId: "p1",
        packLabel: "Test 1 L",
        sku: `T-${key}-${code}`,
        batchCode: `${key}-${code}`,
        mfgDate: new Date(now - 30 * day),
        bestBefore,
        qty,
        status,
      },
    });
  // FEFO: earliest best-before first.
  const early = await mk("EARLY", new Date(now + 90 * day), 10);
  const late = await mk("LATE", new Date(now + 200 * day), 10);
  const expired = await mk("EXP", new Date(now - 5 * day), 10);
  const recalled = await mk("RECALL", new Date(now + 90 * day), 10, "recalled");
  try {
    // 1) single allocation takes the earliest best-before batch
    const [alloc] = await tx<Allocation>((t) =>
      planAndReserveBatches(t, [{ productId: product.id, packId: "p1", qty: 1 }], 14)
    );
    expect(alloc.slices).toHaveLength(1);
    expect(alloc.slices[0].batchId).toBe(early.id);
    expect(alloc.totalQty).toBe(1);

    // 2) 25 concurrent 1-unit reservations against the remaining 9 early units
    //    + 10 late units: exactly 19 succeed, 6 conflicts, zero oversell.
    const results = await Promise.allSettled(
      Array.from({ length: 25 }, () =>
        tx((t) => planAndReserveBatches(t, [{ productId: product.id, packId: "p1", qty: 1 }], 14))
      )
    );
    const ok = results.filter((r) => r.status === "fulfilled").length;
    const conflicts = results.filter(
      (r) => r.status === "rejected" && (r.reason instanceof InsufficientStockError || /stock/i.test(String(r.reason)))
    ).length;
    expect(ok).toBe(19);
    expect(conflicts).toBe(6);
    const earlyRow = await db.productBatch.findUniqueOrThrow({ where: { id: early.id } });
    const lateRow = await db.productBatch.findUniqueOrThrow({ where: { id: late.id } });
    expect([earlyRow.qty, lateRow.qty]).toEqual([0, 0]);
    expect(expired.qty).toBe(10); // untouched: past best-before
    expect(recalled.qty).toBe(10); // untouched: recalled

    // 3) a rolled-back reservation returns units to the batch
    const rollbackBatch = await mk("RB", new Date(now + 150 * day), 5);
    await expect(
      tx(async (t) => {
        await planAndReserveBatches(t, [{ productId: product.id, packId: "p1", qty: 5 }], 14);
        throw new Error("rollback");
      })
    ).rejects.toThrow("rollback");
    const rollbackRow = await db.productBatch.findUniqueOrThrow({ where: { id: rollbackBatch.id } });
    expect(rollbackRow.qty).toBe(5); // decrement rolled back — units restored

    // 4) requesting more than everything sellable fails with a clean error
    await expect(
      tx((t) => planAndReserveBatches(t, [{ productId: product.id, packId: "p1", qty: 50 }], 14))
    ).rejects.toBeInstanceOf(InsufficientStockError);
  } finally {
    await db.orderItem.deleteMany({ where: { batchId: { in: [early.id, late.id, expired.id, recalled.id] } } });
    await db.productBatch.deleteMany({ where: { productId: product.id } });
    await db.product.delete({ where: { id: product.id } });
  }
}, 60000);

test("webhook event ids are unique — duplicate delivery is rejected by the primary key", async () => {
  const id = `evt_test_${randomUUID().slice(0, 12)}`;
  try {
    await db.webhookEvent.create({ data: { id, type: "payment.captured", payload: "{}" } });
    await expect(
      immediate(db.webhookEvent.create({ data: { id, type: "payment.captured", payload: "{}" } }))
    ).rejects.toThrow();
  } finally {
    await db.webhookEvent.deleteMany({ where: { id } });
  }
});

test("the database refuses negative batch quantities (CHECK constraint)", async () => {
  const key = randomUUID().slice(0, 8);
  const product = await db.product.create({
    data: {
      slug: `test-${key}`,
      name: "Test only",
      category: "oils",
      image: "",
      packs: JSON.stringify([{ id: "p1", label: "T", sub: "t", price: 1 }]),
    },
  });
  const batch = await db.productBatch.create({
    data: {
      productId: product.id,
      packId: "p1",
      packLabel: "T",
      sku: `T-${key}`,
      batchCode: `${key}-B`,
      qty: 3,
    },
  });
  try {
    await expect(
      immediate(db.productBatch.update({ where: { id: batch.id }, data: { qty: -1 } }))
    ).rejects.toThrow();
    // normal updates still work
    await db.productBatch.update({ where: { id: batch.id }, data: { qty: 0 } });
  } finally {
    await db.productBatch.deleteMany({ where: { productId: product.id } });
    await db.product.delete({ where: { id: product.id } });
  }
});
