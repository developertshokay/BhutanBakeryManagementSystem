"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { OrderStatus } from "@/lib/demo-enums";
import { formatOrderNo } from "@/lib/slug";
import { createSeed, DEMO_VERSION } from "./seed";
import { paymentSummary, uid } from "./logic";
import type {
  BakerySettings,
  CakeRequest,
  CartLine,
  Customer,
  DemoState,
  Ingredient,
  Notification,
  Order,
  OrderItem,
  Product,
  QrCode,
  Staff,
  Supplier,
  Task,
} from "./types";

const KEY = "bakery-demo-state";

type Draft = DemoState;
type Ctx = ReturnType<typeof useActions> & { state: DemoState; me: Staff };

const DemoContext = createContext<Ctx | null>(null);
const NowContext = createContext<number>(0);

/** Current time in ms, refreshed every 30 seconds. Use instead of Date.now() during render. */
export function useNow(): number {
  return useContext(NowContext);
}

export function useDemo(): Ctx {
  const ctx = useContext(DemoContext);
  if (!ctx) throw new Error("useDemo outside DemoProvider");
  return ctx;
}

/** Renders only in the browser: demo data lives in localStorage. */
export function DemoProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DemoState | null>(null);

  useEffect(() => {
    let initial: DemoState | null = null;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DemoState;
        if (parsed.version === DEMO_VERSION) initial = parsed;
      }
    } catch {
      /* ignore broken storage */
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loading browser-only storage once
    setState(initial ?? createSeed());
  }, []);

  useEffect(() => {
    if (state) localStorage.setItem(KEY, JSON.stringify(state));
  }, [state]);

  // Keep tabs in sync (e.g. shop in one tab, dashboard in another).
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY && e.newValue) setState(JSON.parse(e.newValue));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  if (!state) {
    return (
      <div className="grid min-h-[60vh] flex-1 place-items-center">
        <div className="size-8 animate-spin rounded-full border-2 border-line border-t-brand" aria-label="Loading" />
      </div>
    );
  }
  return (
    <Inner state={state} setState={setState as (s: DemoState) => void}>
      {children}
    </Inner>
  );
}

function Inner({
  state,
  setState,
  children,
}: {
  state: DemoState;
  setState: (s: DemoState) => void;
  children: ReactNode;
}) {
  const stateRef = useRef(state);
  // Keep the ref in step with renders (e.g. after a cross-tab sync).
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  const actions = useActions(stateRef, setState);
  const me = state.staff.find((s) => s.id === state.viewAs) ?? state.staff[0];
  const value = useMemo(() => ({ ...actions, state, me }), [actions, state, me]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  return (
    <NowContext.Provider value={now}>
      <DemoContext.Provider value={value}>{children}</DemoContext.Provider>
    </NowContext.Provider>
  );
}

function useActions(stateRef: { current: DemoState }, setState: (s: DemoState) => void) {
  /** Applies a change to a copy of the state, immediately. Returns whatever `fn` returns. */
  const update = useCallback(
    <T,>(fn: (d: Draft) => T): T => {
      const d = structuredClone(stateRef.current);
      const result = fn(d);
      stateRef.current = d;
      setState(d);
      return result;
    },
    [stateRef, setState],
  );

  return useMemo(() => {
    const now = () => new Date().toISOString();
    const notify = (d: Draft, n: Omit<Notification, "id" | "at" | "read">) =>
      d.notifications.unshift({ ...n, id: uid("n"), at: now(), read: false });

    function findOrCreateCustomer(d: Draft, name: string, phone: string): Customer {
      let c = d.customers.find((x) => x.phone === phone);
      if (!c) {
        c = { id: uid("cu"), name, phone, notes: "", preferences: "", createdAt: now() };
        d.customers.push(c);
      }
      return c;
    }

    function newOrder(d: Draft, o: Omit<Order, "id" | "orderNo" | "createdAt" | "history" | "status" | "branchId">): Order {
      d.counter += 1;
      const order: Order = {
        ...o,
        id: uid("o"),
        orderNo: formatOrderNo("DS", d.counter),
        createdAt: now(),
        status: "pending",
        history: [{ status: "pending", at: now(), by: null }],
        branchId: "br-main",
      };
      d.orders.push(order);
      d.myOrders.unshift(order.id);
      return order;
    }

    function createOrderTask(d: Draft, o: Order) {
      if (d.tasks.some((t) => t.orderId === o.id)) return;
      d.tasks.push({
        id: uid("t"),
        title: o.cake
          ? `Custom cake: ${o.cake.theme || o.cake.flavour} (${o.orderNo})`
          : `Prepare ${o.orderNo}: ${o.items.map((i) => `${i.qty}× ${i.name}${i.variant ? ` ${i.variant}` : ""}`).join(", ")}`,
        notes: o.cake
          ? `${o.cake.size}, ${o.cake.tiers} tier(s), ${o.cake.flavour}. Message: "${o.cake.message}". ${o.cake.eggless ? "EGGLESS." : ""} ${o.cake.special}`.trim()
          : (o.instructions ?? ""),
        orderId: o.id,
        assignedTo: o.assignedTo,
        dueAt: new Date(new Date(o.requiredAt).getTime() - 3_600_000).toISOString(),
        priority: o.cake ? "high" : "normal",
        status: "pending",
        source: "order",
        createdAt: now(),
      });
    }

    function deductStock(d: Draft, o: Order) {
      if (o.stockDeducted) return;
      for (const it of o.items) {
        const p = d.products.find((x) => x.id === it.productId);
        if (!p) continue;
        const factor = it.variant && /2 lb|Box of 12|500 g/.test(it.variant) ? 2 : it.variant && /3 lb/.test(it.variant) ? 3 : 1;
        for (const r of p.recipe) {
          const ing = d.ingredients.find((x) => x.id === r.ingredientId);
          if (!ing) continue;
          const qty = Math.round(r.qty * it.qty * factor * 100) / 100;
          ing.stock = Math.max(0, Math.round((ing.stock - qty) * 100) / 100);
          d.stockMoves.unshift({ id: uid("sm"), ingredientId: ing.id, type: "usage", qty: -qty, at: now(), note: `Order ${o.orderNo}` });
          if (ing.stock <= ing.lowAt) {
            notify(d, { kind: "stock", title: `Low stock: ${ing.name}`, body: `${ing.stock} ${ing.unit} left`, href: "/demo/app/inventory" });
          }
        }
      }
      o.stockDeducted = true;
    }

    return {
      reset() {
        localStorage.removeItem(KEY);
        stateRef.current = createSeed();
        setState(stateRef.current);
      },
      setViewAs: (staffId: string) => update((d) => void (d.viewAs = staffId)),

      /* ---------------- cart ---------------- */
      addToCart: (productId: string, variantId: string | undefined, qty: number) =>
        update((d) => {
          const key = `${productId}:${variantId ?? ""}`;
          const line = d.cart.find((l) => l.key === key);
          if (line) line.qty += qty;
          else d.cart.push({ key, productId, variantId, qty } satisfies CartLine);
        }),
      setCartQty: (key: string, qty: number) =>
        update((d) => {
          d.cart = qty <= 0 ? d.cart.filter((l) => l.key !== key) : d.cart.map((l) => (l.key === key ? { ...l, qty } : l));
        }),
      clearCart: () => update((d) => void (d.cart = [])),

      /* ---------------- customer side ---------------- */
      placeOrder: (input: {
        name: string;
        phone: string;
        fulfilment: "pickup" | "delivery";
        address?: string;
        requiredAt: string;
        instructions?: string;
      }) =>
        update((d) => {
          const items: OrderItem[] = d.cart.flatMap((l) => {
            const p = d.products.find((x) => x.id === l.productId);
            if (!p) return [];
            const v = p.variants.find((x) => x.id === l.variantId);
            return [{ productId: p.id, name: p.name, variant: v?.name, unitPrice: v?.price ?? p.price, qty: l.qty }];
          });
          const subtotal = items.reduce((s, i) => s + i.unitPrice * i.qty, 0);
          const fee = input.fulfilment === "delivery" ? d.settings.deliveryFee : 0;
          const c = findOrCreateCustomer(d, input.name, input.phone);
          const o = newOrder(d, {
            type: "standard",
            customerId: c.id,
            customerName: input.name,
            phone: input.phone,
            fulfilment: input.fulfilment,
            address: input.address,
            requiredAt: input.requiredAt,
            items,
            deliveryFee: fee,
            discount: 0,
            total: subtotal + fee,
            instructions: input.instructions,
          });
          d.cart = [];
          notify(d, { kind: "order", title: `New order ${o.orderNo}`, body: `${input.name} · ${items.length} item(s)`, href: `/demo/app/orders/${o.id}` });
          return o;
        }),

      submitCakeRequest: (input: {
        name: string;
        phone: string;
        fulfilment: "pickup" | "delivery";
        address?: string;
        requiredAt: string;
        instructions?: string;
        cake: Omit<CakeRequest, "quoteStatus">;
      }) =>
        update((d) => {
          const c = findOrCreateCustomer(d, input.name, input.phone);
          const o = newOrder(d, {
            type: "custom_cake",
            customerId: c.id,
            customerName: input.name,
            phone: input.phone,
            fulfilment: input.fulfilment,
            address: input.address,
            requiredAt: input.requiredAt,
            items: [{ productId: null, name: "Custom cake (awaiting quote)", unitPrice: 0, qty: 1 }],
            deliveryFee: 0,
            discount: 0,
            total: 0,
            instructions: input.instructions,
            cake: { ...input.cake, quoteStatus: "requested" },
          });
          notify(d, { kind: "cake", title: "New custom cake request", body: `${input.name} — ${input.cake.theme || input.cake.flavour}`, href: "/demo/app/custom-cakes" });
          return o;
        }),

      respondToQuote: (orderId: string, accept: boolean) =>
        update((d) => {
          const o = d.orders.find((x) => x.id === orderId);
          if (!o?.cake) return;
          o.cake.quoteStatus = accept ? "accepted" : "declined";
          if (!accept) {
            o.status = "cancelled";
            o.cancelReason = "Customer declined the quote";
            o.history.push({ status: "cancelled", at: now(), by: null, note: "Quote declined" });
          }
          notify(d, {
            kind: "cake",
            title: accept ? `Quote accepted: ${o.orderNo}` : `Quote declined: ${o.orderNo}`,
            body: accept ? "Waiting for the deposit payment." : o.customerName,
            href: `/demo/app/orders/${o.id}`,
          });
        }),

      submitPayment: (orderId: string, input: { amount: number; ref: string; screenshot?: string }) =>
        update((d) => {
          d.payments.push({
            id: uid("pay"),
            orderId,
            kind: "payment",
            method: "qr_transfer",
            amount: input.amount,
            ref: input.ref,
            screenshot: input.screenshot,
            status: "submitted",
            byCustomer: true,
            createdAt: now(),
          });
          const o = d.orders.find((x) => x.id === orderId)!;
          notify(d, { kind: "payment", title: "Payment submitted", body: `${o.orderNo} · ${input.ref}`, href: "/demo/app/payments" });
        }),

      /* ---------------- orders (staff) ---------------- */
      setOrderStatus: (orderId: string, to: OrderStatus, note?: string) =>
        update((d) => {
          const o = d.orders.find((x) => x.id === orderId);
          if (!o) return;
          o.status = to;
          o.history.push({ status: to, at: now(), by: d.viewAs, note });
          if (to === "cancelled" || to === "rejected") {
            o.cancelReason = note;
            if (o.cake && to === "rejected") o.cake.quoteStatus = "rejected";
            d.tasks = d.tasks.filter((t) => t.orderId !== o.id || t.status === "completed");
          }
          if (to === "confirmed") createOrderTask(d, o);
          if (to === "preparing") d.tasks.forEach((t) => t.orderId === o.id && t.status === "pending" && (t.status = "in_progress"));
          if (to === "ready" || to === "completed")
            d.tasks.forEach((t) => {
              if (t.orderId === o.id && t.status !== "completed") {
                t.status = "completed";
                t.completedAt = now();
              }
            });
          if (to === "completed") deductStock(d, o);
        }),
      assignOrder: (orderId: string, staffId: string) =>
        update((d) => {
          const o = d.orders.find((x) => x.id === orderId);
          if (!o) return;
          o.assignedTo = staffId || undefined;
          d.tasks.forEach((t) => t.orderId === orderId && (t.assignedTo = staffId || undefined));
        }),
      setInternalNotes: (orderId: string, notes: string) =>
        update((d) => {
          const o = d.orders.find((x) => x.id === orderId);
          if (o) o.internalNotes = notes;
        }),
      sendQuote: (orderId: string, input: { amount: number; deposit: number; notes: string }) =>
        update((d) => {
          const o = d.orders.find((x) => x.id === orderId);
          if (!o?.cake) return;
          o.cake.quoteAmount = input.amount;
          o.cake.deposit = input.deposit;
          o.cake.quoteNotes = input.notes;
          o.cake.quoteStatus = "quoted";
          o.cake.quotedAt = now();
          o.items = [{ productId: null, name: `Custom cake: ${o.cake.theme || o.cake.flavour}`, unitPrice: input.amount, qty: 1 }];
          o.total = input.amount + o.deliveryFee;
        }),
      createCounterOrder: (input: { name: string; phone: string; items: OrderItem[]; requiredAt: string; paidCash: boolean }) =>
        update((d) => {
          const c = findOrCreateCustomer(d, input.name, input.phone);
          const total = input.items.reduce((s, i) => s + i.unitPrice * i.qty, 0);
          const o = newOrder(d, {
            type: "standard", customerId: c.id, customerName: input.name, phone: input.phone, fulfilment: "pickup",
            requiredAt: input.requiredAt, items: input.items, deliveryFee: 0, discount: 0, total,
          });
          d.myOrders = d.myOrders.filter((id) => id !== o.id);
          o.status = "confirmed";
          o.history.push({ status: "confirmed", at: now(), by: d.viewAs, note: "Walk-in order" });
          createOrderTask(d, o);
          if (input.paidCash) {
            d.payments.push({ id: uid("pay"), orderId: o.id, kind: "payment", method: "cash", amount: total, status: "verified", byCustomer: false, createdAt: now(), verifiedBy: d.viewAs, verifiedAt: now() });
          }
          return o;
        }),

      /* ---------------- payments ---------------- */
      verifyPayment: (paymentId: string) =>
        update((d) => {
          const p = d.payments.find((x) => x.id === paymentId);
          if (!p || p.status !== "submitted") return;
          p.status = "verified";
          p.verifiedBy = d.viewAs;
          p.verifiedAt = now();
          const o = d.orders.find((x) => x.id === p.orderId);
          // A verified cake deposit confirms the cake order.
          if (o?.cake && o.status === "pending" && o.cake.quoteStatus === "accepted") {
            o.status = "confirmed";
            o.history.push({ status: "confirmed", at: now(), by: d.viewAs, note: "Deposit verified" });
            createOrderTask(d, o);
          }
        }),
      rejectPayment: (paymentId: string, reason: string) =>
        update((d) => {
          const p = d.payments.find((x) => x.id === paymentId);
          if (!p || p.status !== "submitted") return;
          p.status = "rejected";
          p.rejectionReason = reason;
        }),
      recordPayment: (orderId: string, input: { amount: number; method: "cash" | "qr_transfer"; ref?: string; note?: string }) =>
        update((d) =>
          void d.payments.push({
            id: uid("pay"), orderId, kind: "payment", method: input.method, amount: input.amount, ref: input.ref, note: input.note,
            status: "verified", byCustomer: false, createdAt: now(), verifiedBy: d.viewAs, verifiedAt: now(),
          }),
        ),
      refund: (orderId: string, amount: number, note: string) =>
        update((d) =>
          void d.payments.push({
            id: uid("pay"), orderId, kind: "refund", method: "cash", amount, note,
            status: "verified", byCustomer: false, createdAt: now(), verifiedBy: d.viewAs, verifiedAt: now(),
          }),
        ),

      /* ---------------- tasks ---------------- */
      saveTask: (t: Partial<Task> & { title: string }) =>
        update((d) => {
          if (t.id) {
            const i = d.tasks.findIndex((x) => x.id === t.id);
            if (i >= 0) d.tasks[i] = { ...d.tasks[i], ...t };
          } else {
            d.tasks.push({
              id: uid("t"), notes: "", dueAt: now(), priority: "normal", status: "pending", source: "manual", createdAt: now(), ...t,
            });
          }
        }),
      setTaskStatus: (id: string, status: Task["status"]) =>
        update((d) => {
          const t = d.tasks.find((x) => x.id === id);
          if (!t) return;
          t.status = status;
          t.completedAt = status === "completed" ? now() : undefined;
        }),
      deleteTask: (id: string) => update((d) => void (d.tasks = d.tasks.filter((t) => t.id !== id))),

      /* ---------------- products ---------------- */
      saveProduct: (p: Product) =>
        update((d) => {
          const i = d.products.findIndex((x) => x.id === p.id);
          if (i >= 0) d.products[i] = p;
          else d.products.push(p);
        }),
      patchProduct: (id: string, patch: Partial<Product>) =>
        update((d) => {
          const p = d.products.find((x) => x.id === id);
          if (p) Object.assign(p, patch);
        }),
      addCategory: (name: string) =>
        update((d) => {
          const c = { id: uid("c"), name, art: "cake" as const };
          d.categories.push(c);
          return c;
        }),
      renameCategory: (id: string, name: string) =>
        update((d) => {
          const c = d.categories.find((x) => x.id === id);
          if (c) c.name = name;
        }),

      /* ---------------- inventory ---------------- */
      addStock: (ingredientId: string, input: { qty: number; cost: number; expiry?: string; note?: string }) =>
        update((d) => {
          const ing = d.ingredients.find((x) => x.id === ingredientId);
          if (!ing) return;
          ing.stock = Math.round((ing.stock + input.qty) * 100) / 100;
          if (input.expiry) ing.expiry = input.expiry;
          if (input.qty > 0 && input.cost > 0) ing.costPerUnit = Math.round(input.cost / input.qty);
          d.stockMoves.unshift({ id: uid("sm"), ingredientId, type: "purchase", qty: input.qty, cost: input.cost, at: now(), note: input.note || "Purchase" });
        }),
      consumeStock: (ingredientId: string, input: { qty: number; type: "usage" | "waste" | "adjust"; note: string }) =>
        update((d) => {
          const ing = d.ingredients.find((x) => x.id === ingredientId);
          if (!ing) return;
          ing.stock = Math.max(0, Math.round((ing.stock - input.qty) * 100) / 100);
          d.stockMoves.unshift({ id: uid("sm"), ingredientId, type: input.type, qty: -input.qty, at: now(), note: input.note });
        }),
      saveIngredient: (ing: Ingredient) =>
        update((d) => {
          const i = d.ingredients.findIndex((x) => x.id === ing.id);
          if (i >= 0) d.ingredients[i] = ing;
          else d.ingredients.push(ing);
        }),
      saveSupplier: (s: Supplier) =>
        update((d) => {
          const i = d.suppliers.findIndex((x) => x.id === s.id);
          if (i >= 0) d.suppliers[i] = s;
          else d.suppliers.push(s);
        }),

      /* ---------------- customers, staff, settings ---------------- */
      patchCustomer: (id: string, patch: Partial<Customer>) =>
        update((d) => {
          const c = d.customers.find((x) => x.id === id);
          if (c) Object.assign(c, patch);
        }),
      saveStaff: (s: Staff) =>
        update((d) => {
          const i = d.staff.findIndex((x) => x.id === s.id);
          if (i >= 0) d.staff[i] = s;
          else d.staff.push(s);
        }),
      saveSettings: (patch: Partial<BakerySettings>) => update((d) => void Object.assign(d.settings, patch)),
      saveQr: (qr: QrCode) =>
        update((d) => {
          const i = d.qrCodes.findIndex((x) => x.id === qr.id);
          if (i >= 0) d.qrCodes[i] = qr;
          else d.qrCodes.push(qr);
        }),
      removeQr: (id: string) => update((d) => void (d.qrCodes = d.qrCodes.filter((q) => q.id !== id))),
      markAllRead: () => update((d) => d.notifications.forEach((n) => (n.read = true))),

      /* ---------------- platform ---------------- */
      setBakeryStatus: (id: string, status: DemoState["platform"]["bakeries"][number]["status"]) =>
        update((d) => {
          const b = d.platform.bakeries.find((x) => x.id === id);
          if (b) b.status = status;
        }),
      registerBakery: (input: { name: string; dzongkhag: string; owner: string; phone: string; planId: string }) =>
        update((d) => {
          d.platform.bakeries.unshift({
            id: uid("pb"),
            name: input.name,
            slug: input.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
            dzongkhag: input.dzongkhag,
            owner: input.owner,
            phone: input.phone,
            status: "active",
            planId: input.planId,
            expiresAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
            joinedAt: now(),
            orders30d: 0,
            revenue30d: 0,
            staff: 1,
          });
        }),
      changePlan: (id: string, planId: string) =>
        update((d) => {
          const b = d.platform.bakeries.find((x) => x.id === id);
          if (b) b.planId = planId;
        }),
      recordSubscriptionPayment: (bakeryId: string, months: number, ref: string) =>
        update((d) => {
          const b = d.platform.bakeries.find((x) => x.id === bakeryId);
          if (!b) return;
          const plan = d.platform.plans.find((p) => p.id === b.planId)!;
          const base = Math.max(Date.now(), new Date(b.expiresAt).getTime());
          b.expiresAt = new Date(base + months * 30 * 86_400_000).toISOString();
          if (b.status === "suspended") b.status = "active";
          d.platform.invoices.unshift({ id: uid("inv"), bakeryId, planId: b.planId, amount: plan.priceMonthly * months, months, status: "paid", ref, issuedAt: now(), paidAt: now() });
        }),
      markInvoicePaid: (id: string, ref: string) =>
        update((d) => {
          const inv = d.platform.invoices.find((x) => x.id === id);
          if (!inv) return;
          inv.status = "paid";
          inv.ref = ref;
          inv.paidAt = now();
        }),
      setTicketStatus: (id: string, status: DemoState["platform"]["tickets"][number]["status"]) =>
        update((d) => {
          const t = d.platform.tickets.find((x) => x.id === id);
          if (t) t.status = status;
        }),
      replyTicket: (id: string, body: string) =>
        update((d) => {
          const t = d.platform.tickets.find((x) => x.id === id);
          if (!t) return;
          t.replies.push({ by: "Support", at: now(), body });
          if (t.status === "open") t.status = "in_progress";
        }),

      paymentSummary,
    };
  }, [update, stateRef, setState]);
}
