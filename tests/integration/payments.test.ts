import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { runInTenant, type Tx } from "@/server/db/tenant";
import { customers, orders, payments } from "@/server/db/schema";
import { expectDbError, makeBakery, resetDb, testDbs } from "./helpers";

const dbs = testDbs();
let A: Awaited<ReturnType<typeof makeBakery>>;
let B: Awaited<ReturnType<typeof makeBakery>>;
let n = 0;

beforeAll(async () => {
  await resetDb(dbs.systemDb);
  A = await makeBakery(dbs.systemDb, "Alpha Bakery");
  B = await makeBakery(dbs.systemDb, "Beta Bakery");
});
afterAll(() => dbs.close());

const inA = <T>(fn: (tx: Tx) => Promise<T>) => runInTenant(dbs.appDb, A.bakeryId, fn);

async function newOrder(total: number) {
  return inA(async (tx) => {
    n++;
    const [c] = await tx
      .insert(customers)
      .values({ bakeryId: A.bakeryId, name: "Pema", phone: `+9751711${String(n).padStart(4, "0")}` })
      .returning();
    const [o] = await tx
      .insert(orders)
      .values({
        bakeryId: A.bakeryId,
        orderNo: `ALB-${n}`,
        publicToken: randomBytes(16).toString("hex"),
        customerId: c.id,
        customerName: c.name,
        customerPhone: c.phone,
        requiredAt: new Date(),
        subtotal: total,
        total,
      })
      .returning();
    return o;
  });
}

const getOrder = (id: string) =>
  inA(async (tx) => (await tx.select().from(orders).where(eq(orders.id, id)))[0]);

const submit = (orderId: string, amount: number) =>
  inA(async (tx) =>
    (
      await tx
        .insert(payments)
        .values({ bakeryId: A.bakeryId, orderId, method: "qr_transfer", amount, referenceNo: "JR123456", submittedByCustomer: true })
        .returning()
    )[0],
  );

const verify = (paymentId: string, verifiedBy: string) =>
  inA((tx) =>
    tx.update(payments).set({ status: "verified", verifiedBy, verifiedAt: new Date() }).where(eq(payments.id, paymentId)),
  );

describe("payment rules (manual verification only)", () => {
  it("new orders always start unpaid, even if the code says otherwise", async () => {
    const o = await inA(async (tx) => {
      const [c] = await tx.insert(customers).values({ bakeryId: A.bakeryId, name: "X", phone: "+97577000001" }).returning();
      return (
        await tx
          .insert(orders)
          .values({
            bakeryId: A.bakeryId, orderNo: "ALB-X", publicToken: "tok-x", customerId: c.id, customerName: "X",
            customerPhone: c.phone, requiredAt: new Date(), total: 5000,
            paymentStatus: "paid", amountPaid: 5000,
          })
          .returning()
      )[0];
    });
    expect(o.paymentStatus).toBe("unpaid");
    expect(o.amountPaid).toBe(0);
  });

  it("entering a JR number only marks the order 'submitted', never paid", async () => {
    const o = await newOrder(100000);
    await submit(o.id, 100000);
    const after = await getOrder(o.id);
    expect(after.paymentStatus).toBe("submitted");
    expect(after.amountPaid).toBe(0);
  });

  it("the app cannot write payment status or amount paid directly", async () => {
    const o = await newOrder(100000);
    await expectDbError(inA((tx) => tx.update(orders).set({ paymentStatus: "paid" }).where(eq(orders.id, o.id))), /permission denied/);
    await expectDbError(inA((tx) => tx.update(orders).set({ amountPaid: 100000 }).where(eq(orders.id, o.id))), /permission denied/);
  });

  it("a payment cannot be 'verified' without a verifier", async () => {
    const o = await newOrder(100000);
    await expect(
      inA((tx) =>
        tx.insert(payments).values({ bakeryId: A.bakeryId, orderId: o.id, method: "cash", amount: 100000, status: "verified" }),
      ),
    ).rejects.toThrow();
  });

  it("only staff of THIS bakery can verify", async () => {
    const o = await newOrder(100000);
    const p = await submit(o.id, 100000);
    await expectDbError(verify(p.id, B.userId), /verified by owner, manager or cashier/);
  });

  it("verified deposits make the order partially paid, then paid", async () => {
    const o = await newOrder(200000); // Nu. 2,000 custom cake
    const deposit = await submit(o.id, 100000);
    await verify(deposit.id, A.userId);
    let after = await getOrder(o.id);
    expect(after.paymentStatus).toBe("partially_paid");
    expect(after.amountPaid).toBe(100000);

    const balance = await submit(o.id, 100000);
    after = await getOrder(o.id);
    expect(after.paymentStatus).toBe("partially_paid"); // unverified balance doesn't count
    await verify(balance.id, A.userId);
    after = await getOrder(o.id);
    expect(after.paymentStatus).toBe("paid");
    expect(after.amountPaid).toBe(200000);
  });

  it("rejected payments do not count", async () => {
    const o = await newOrder(50000);
    const p = await submit(o.id, 50000);
    await inA((tx) => tx.update(payments).set({ status: "rejected", rejectionReason: "JR not found" }).where(eq(payments.id, p.id)));
    expect((await getOrder(o.id)).paymentStatus).toBe("unpaid");
  });

  it("verified payments are frozen; refunds are recorded separately", async () => {
    const o = await newOrder(50000);
    const p = await submit(o.id, 50000);
    await verify(p.id, A.userId);
    await expectDbError(inA((tx) => tx.update(payments).set({ amount: 1 }).where(eq(payments.id, p.id))), /cannot be changed/);
    await expectDbError(inA((tx) => tx.delete(payments).where(eq(payments.id, p.id))), /permission denied/);

    await inA((tx) =>
      tx.insert(payments).values({
        bakeryId: A.bakeryId, orderId: o.id, kind: "refund", method: "cash", amount: 50000,
        status: "verified", verifiedBy: A.userId, verifiedAt: new Date(),
      }),
    );
    const after = await getOrder(o.id);
    expect(after.paymentStatus).toBe("refunded");
    expect(after.amountPaid).toBe(0);
  });

  it("raising the order total re-derives the payment status", async () => {
    const o = await newOrder(50000);
    const p = await submit(o.id, 50000);
    await verify(p.id, A.userId);
    expect((await getOrder(o.id)).paymentStatus).toBe("paid");
    await inA((tx) => tx.update(orders).set({ total: 80000 }).where(eq(orders.id, o.id)));
    const after = await getOrder(o.id);
    expect(after.paymentStatus).toBe("partially_paid");
  });
});
