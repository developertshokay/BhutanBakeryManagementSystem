"use client";

import NextLink from "next/link";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { OrderStatus } from "@/lib/demo-enums";
import { formatOrderNo } from "@/lib/slug";
import { createSeed, DEMO_VERSION } from "./seed";
import { paymentSummary, uid } from "./logic";
import { BasesProvider, DEMO_BASES, type Bases } from "./nav-shim";
import { toast } from "./ui";
import type { LiveResult } from "./live-types";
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
type Actions = ReturnType<typeof useActions>;
type Ctx = Actions & { state: DemoState; me: Staff; live: LiveInfo | null };

/** Browser-only data that is never sent to the dashboard: the shopping cart and this browser's orders. */
export type LocalBits = Pick<DemoState, "cart" | "myOrders">;

/** Connects the screens to the real backend instead of the sample data. */
export type LiveBackend = {
  kind: "bakery" | "shop" | "admin";
  bases: Bases;
  /** localStorage key for the cart and "my orders" (shop only). */
  localKey?: string;
  load: (local: LocalBits) => Promise<LiveResult>;
  call: (name: string, args: unknown[], createdId: string | undefined, extra: unknown, local: LocalBits) => Promise<LiveResult>;
  trackOrder?: (orderNo: string, phone: string) => Promise<LiveResult>;
  logout?: () => Promise<void>;
};

export type LiveInfo = {
  kind: LiveBackend["kind"];
  /** Track order (shop): adds the order to this browser and returns its token, or an error message. */
  trackOrder?: (orderNo: string, phone: string) => Promise<{ token?: string; error?: string }>;
  logout?: () => Promise<void>;
};

/** Which store actions run on the server, per part of the app. Everything else is browser-only. */
const LIVE_ACTIONS: Record<LiveBackend["kind"], ReadonlySet<string>> = {
  bakery: new Set([
    "setOrderStatus", "assignOrder", "setInternalNotes", "sendQuote", "createCounterOrder",
    "verifyPayment", "rejectPayment", "recordPayment", "refund",
    "saveTask", "setTaskStatus", "deleteTask",
    "saveProduct", "patchProduct", "addCategory", "renameCategory",
    "addStock", "consumeStock", "saveIngredient", "saveSupplier",
    "patchCustomer", "saveStaff", "saveSettings", "saveQr", "removeQr", "markAllRead",
  ]),
  shop: new Set(["placeOrder", "submitCakeRequest", "respondToQuote", "submitPayment"]),
  admin: new Set(["setBakeryStatus", "registerBakery", "changePlan", "recordSubscriptionPayment", "markInvoicePaid", "setTicketStatus", "replyTicket"]),
};
/** Browser-only actions that stay available in the live app. */
const LOCAL_ACTIONS = new Set(["addToCart", "setCartQty", "clearCart", "paymentSummary"]);

const NOBODY: Staff = { id: "", name: "Guest", phone: "", role: "baker", active: true, branchId: "" };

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

function Spinner() {
  return (
    <div className="grid min-h-[60vh] flex-1 place-items-center">
      <div className="size-8 animate-spin rounded-full border-2 border-line border-t-brand" aria-label="Loading" />
    </div>
  );
}

function readLocal(key?: string): LocalBits {
  if (!key) return { cart: [], myOrders: [] };
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "{}") as Partial<LocalBits>;
    return { cart: Array.isArray(v.cart) ? v.cart : [], myOrders: Array.isArray(v.myOrders) ? v.myOrders : [] };
  } catch {
    return { cart: [], myOrders: [] };
  }
}

/**
 * Renders only in the browser.
 * - Without `live`: sample data kept in localStorage (the clickable demo).
 * - With `live`: data comes from the database through server actions.
 */
export function DemoProvider({ children, live }: { children: ReactNode; live?: LiveBackend }) {
  const [state, setState] = useState<DemoState | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    if (live) {
      let cancelled = false;
      const local = readLocal(live.localKey);
      live
        .load(local)
        .then((r) => {
          if (cancelled) return;
          if (r.state) setState({ ...r.state, ...local });
          else setFailed(r.error ?? "Could not load.");
        })
        .catch(() => !cancelled && setFailed("Couldn't reach the server. Check your connection and reload."));
      return () => {
        cancelled = true;
      };
    }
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
  }, [live]);

  // Save: the whole demo, or (live) only the browser-only bits.
  useEffect(() => {
    if (!state) return;
    if (!live) localStorage.setItem(KEY, JSON.stringify(state));
    else if (live.localKey) localStorage.setItem(live.localKey, JSON.stringify({ cart: state.cart, myOrders: state.myOrders }));
  }, [state, live]);

  // Demo only: keep tabs in sync (e.g. shop in one tab, dashboard in another).
  useEffect(() => {
    if (live) return;
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY && e.newValue) setState(JSON.parse(e.newValue));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [live]);

  if (failed) {
    return (
      <div className="grid min-h-[60vh] flex-1 place-items-center px-6 text-center">
        <div>
          <p className="font-medium">{failed}</p>
          {live?.kind !== "shop" ? (
            <NextLink href="/login" className="mt-3 inline-block text-sm text-brand underline">
              Go to log in
            </NextLink>
          ) : null}
        </div>
      </div>
    );
  }
  if (!state) return <Spinner />;
  return (
    <BasesProvider value={live?.bases ?? DEMO_BASES}>
      <Inner state={state} setState={setState as (s: DemoState) => void} live={live}>
        {children}
      </Inner>
    </BasesProvider>
  );
}

function Inner({
  state,
  setState,
  live,
  children,
}: {
  state: DemoState;
  setState: (s: DemoState) => void;
  live?: LiveBackend;
  children: ReactNode;
}) {
  const stateRef = useRef(state);
  // Keep the ref in step with renders (e.g. after a cross-tab sync).
  useEffect(() => {
    stateRef.current = state;
  }, [state]);
  const local = useActions(stateRef, setState);
  const sync = useLiveSync(live, stateRef, setState);
  const actions = useMemo(() => (live && sync ? wrapLive(local, live, sync) : local), [local, live, sync]);
  const liveInfo = useMemo<LiveInfo | null>(
    () =>
      live
        ? {
            kind: live.kind,
            logout: live.logout,
            trackOrder: live.trackOrder
              ? async (orderNo, phone) => {
                  const r = await live.trackOrder!(orderNo, phone);
                  if (!r.token) return { error: r.error };
                  const d = { ...stateRef.current, myOrders: [r.token, ...stateRef.current.myOrders.filter((t) => t !== r.token)] };
                  stateRef.current = d;
                  setState(d);
                  await sync?.refresh();
                  return { token: r.token };
                }
              : undefined,
          }
        : null,
    [live, sync, setState],
  );
  const me = state.staff.find((s) => s.id === state.viewAs) ?? state.staff[0] ?? NOBODY;
  const value = useMemo(() => ({ ...actions, state, me, live: liveInfo }), [actions, state, me, liveInfo]);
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

type Sync = {
  /** The latest state (including changes not yet rendered). */
  current: () => DemoState;
  send: (name: string, args: unknown[], createdId: string | undefined, extra: unknown) => void;
  refresh: () => Promise<void>;
};

/** Sends actions to the server one at a time, and applies the database's answer. */
function useLiveSync(live: LiveBackend | undefined, stateRef: { current: DemoState }, setState: (s: DemoState) => void): Sync | null {
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);

  const sync = useMemo<Sync | null>(() => {
    if (!live) return null;
    const localBits = (): LocalBits => ({ cart: stateRef.current.cart, myOrders: stateRef.current.myOrders });
    const apply = (server: DemoState) => {
      // Only the latest answer is applied, so a slow reply never undoes a newer change on screen.
      if (pending.current > 0) return;
      const d = { ...server, ...localBits() };
      stateRef.current = d;
      setState(d);
    };
    return {
      current: () => stateRef.current,
      send(name, args, createdId, extra) {
        pending.current += 1;
        queue.current = queue.current.then(async () => {
          let r: LiveResult;
          try {
            r = await live.call(name, args, createdId, extra, localBits());
          } catch {
            r = { error: "Couldn't reach the server. Your last change was not saved." };
          }
          pending.current -= 1;
          if (r.error) toast(r.error, { tone: "error" });
          if (r.notice) toast(r.notice, { tone: "info" });
          if (r.state) apply(r.state);
          else if (r.error && pending.current === 0) {
            const again = await live.load(localBits()).catch(() => null);
            if (again?.state) apply(again.state);
          }
        });
      },
      async refresh() {
        if (pending.current > 0) return;
        const r = await live.load(localBits()).catch(() => null);
        if (r?.state) apply(r.state);
      },
    };
  }, [live, stateRef, setState]);

  // Pick up changes made elsewhere (new orders from customers, other staff, other tabs).
  useEffect(() => {
    if (!sync) return;
    const t = setInterval(() => void sync.refresh(), 15_000);
    const onFocus = () => void sync.refresh();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
    };
  }, [sync]);

  return sync;
}

/**
 * In the live app every action first updates the screen (instantly, using the same rules as the demo)
 * and is then sent to the server, whose answer replaces the screen's data.
 * Records created in the browser carry their id to the server, so links keep working.
 */
function wrapLive(local: Actions, live: LiveBackend, sync: Sync): Actions {
  const allowed = LIVE_ACTIONS[live.kind];
  const out: Record<string, unknown> = {};
  for (const [name, fn] of Object.entries(local)) {
    if (LOCAL_ACTIONS.has(name)) {
      out[name] = fn;
    } else if (allowed.has(name)) {
      out[name] = (...args: unknown[]) => {
        const extra = name === "placeOrder" ? { cart: sync.current().cart.map(({ productId, variantId, qty }) => ({ productId, variantId, qty })) } : undefined;
        const result = (fn as (...a: unknown[]) => unknown)(...args);
        const createdId = result && typeof result === "object" && "id" in result ? String((result as { id: string }).id) : undefined;
        sync.send(name, args, createdId, extra);
        return result;
      };
    } else {
      // Demo-only actions (reset, "viewing as"...) do nothing in the real app.
      out[name] = () => undefined;
    }
  }
  return out as Actions;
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
      // counter < 0: the real number is given by the server (public ordering page).
      if (d.counter >= 0) d.counter += 1;
      const order: Order = {
        ...o,
        id: uid("o"),
        orderNo: d.counter < 0 ? "Saving…" : formatOrderNo(d.settings.orderPrefix ?? "DS", d.counter),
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
            return { id: t.id };
          }
          const task: Task = { id: uid("t"), notes: "", dueAt: now(), priority: "normal", status: "pending", source: "manual", createdAt: now(), ...t };
          d.tasks.push(task);
          return { id: task.id };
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
      // The temporary password (new staff only) is used by the server, not by the demo.
      saveStaff: (s: Staff, _tempPassword?: string) =>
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
