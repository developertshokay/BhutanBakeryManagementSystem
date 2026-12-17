"use client";

import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Check, CheckCircle2, Clock, Copy, Phone, X } from "lucide-react";
import { useDemo } from "@/demo/store";
import { paymentSummary } from "@/demo/logic";
import { EmptyState, FakeQr, ImagePicker, PaymentBadge, RefImage, StatusBadge, toast } from "@/demo/ui";
import type { Order } from "@/demo/types";
import { formatNu, parseNu, toNuInput } from "@/lib/money";
import { formatDateTime, formatTime } from "@/lib/time";
import { formatBhutanPhone } from "@/lib/phone";
import { cn } from "@/lib/cn";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, FormAlert, Input } from "@/components/ui/form";

const STEPS = ["pending", "confirmed", "preparing", "ready", "completed"] as const;
const STEP_TEXT: Record<(typeof STEPS)[number], string> = {
  pending: "Order received",
  confirmed: "Confirmed by bakery",
  preparing: "Being prepared",
  ready: "Ready",
  completed: "Collected",
};

export default function OrderPage() {
  return (
    <Suspense>
      <OrderView />
    </Suspense>
  );
}

function OrderView() {
  const { id } = useParams<{ id: string }>();
  const isNew = useSearchParams().get("new") === "1";
  const { state } = useDemo();
  const order = state.orders.find((o) => o.id === id);
  if (!order) return <EmptyState title="Order not found" action={<ButtonLink href="/demo/shop/track">Track an order</ButtonLink>} />;

  const pay = paymentSummary(order, state.payments);
  const s = state.settings;
  const cancelled = order.status === "cancelled" || order.status === "rejected";
  const awaitingQuote = order.cake && ["requested", "quoted"].includes(order.cake.quoteStatus);

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {isNew ? (
        <div className="flex items-start gap-3 rounded-2xl bg-ok-soft p-4 text-ok">
          <CheckCircle2 className="mt-0.5 size-6 shrink-0" />
          <div>
            <p className="font-semibold">{order.cake ? "Request sent!" : "Order placed!"}</p>
            <p className="text-sm text-emerald-900/80">
              {order.cake
                ? "The bakery will review your cake idea and send a price. Keep this page to check back."
                : "Keep your order number. You can come back to this page any time to see the status."}
            </p>
          </div>
        </div>
      ) : null}

      <section className="rounded-2xl border border-line bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-muted">Order number</p>
            <p className="flex items-center gap-2 font-mono text-2xl font-semibold tracking-tight">
              {order.orderNo}
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(order.orderNo);
                  toast("Order number copied");
                }}
                className="rounded-md p-1 text-muted hover:bg-black/5"
                aria-label="Copy order number"
              >
                <Copy className="size-4" />
              </button>
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <StatusBadge status={order.status} />
            {order.total > 0 ? <PaymentBadge status={pay.status} /> : null}
          </div>
        </div>
        <p className="mt-3 flex items-center gap-2 text-sm">
          <Clock className="size-4 text-muted" />
          {order.fulfilment === "pickup" ? "Pickup" : "Delivery"}: <strong>{formatDateTime(new Date(order.requiredAt))}</strong>
        </p>
        {order.fulfilment === "delivery" ? <p className="mt-1 pl-6 text-sm text-muted">{order.address}</p> : null}

        {cancelled ? (
          <div className="mt-5">
            <FormAlert>
              This order was {order.status}. {order.cancelReason ? `Reason: ${order.cancelReason}` : ""}
            </FormAlert>
          </div>
        ) : awaitingQuote ? null : (
          <ol className="mt-6 space-y-0">
            {STEPS.map((st, i) => {
              const h = order.history.find((x) => x.status === st);
              const reached = STEPS.indexOf(order.status as (typeof STEPS)[number]) >= i;
              return (
                <li key={st} className="relative flex gap-3 pb-5 last:pb-0">
                  {i < STEPS.length - 1 ? (
                    <span className={cn("absolute left-[11px] top-6 h-[calc(100%-12px)] w-0.5", reached ? "bg-ok" : "bg-line")} />
                  ) : null}
                  <span className={cn("relative z-10 grid size-6 shrink-0 place-items-center rounded-full", reached ? "bg-ok text-white" : "border-2 border-line bg-surface")}>
                    {reached ? <Check className="size-3.5" strokeWidth={3} /> : null}
                  </span>
                  <div className="-mt-0.5">
                    <p className={cn("text-[15px]", reached ? "font-medium" : "text-muted")}>
                      {st === "ready" ? (order.fulfilment === "pickup" ? "Ready for pickup" : "Out for delivery") : st === "completed" && order.fulfilment === "delivery" ? "Delivered" : STEP_TEXT[st]}
                    </p>
                    {h ? <p className="text-xs text-muted">{formatDateTime(new Date(h.at))}</p> : null}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      {order.cake ? <CakeSection order={order} /> : null}

      {!cancelled && order.total > 0 && !(order.cake && order.cake.quoteStatus !== "accepted") ? <PaymentSection order={order} /> : null}

      <section className="rounded-2xl border border-line bg-surface p-5">
        <h2 className="font-semibold">Items</h2>
        <ul className="mt-3 divide-y divide-line text-sm">
          {order.items.map((it, i) => (
            <li key={i} className="flex justify-between gap-3 py-2">
              <span>
                {it.qty} × {it.name}
                {it.variant ? <span className="text-muted"> ({it.variant})</span> : null}
              </span>
              <span className="tabular-nums">{it.unitPrice ? formatNu(it.unitPrice * it.qty) : "—"}</span>
            </li>
          ))}
          {order.deliveryFee ? (
            <li className="flex justify-between py-2">
              <span className="text-muted">Delivery</span>
              <span className="tabular-nums">{formatNu(order.deliveryFee)}</span>
            </li>
          ) : null}
        </ul>
        <div className="mt-2 flex justify-between border-t border-line pt-3 font-semibold">
          <span>Total</span>
          <span className="tabular-nums">{order.total ? formatNu(order.total) : "Awaiting quote"}</span>
        </div>
        {order.instructions ? <p className="mt-3 rounded-xl bg-canvas p-3 text-sm">“{order.instructions}”</p> : null}
      </section>

      <a href={`tel:${s.phone}`} className="flex items-center justify-center gap-2 rounded-2xl border border-line bg-surface p-4 text-sm font-medium hover:bg-canvas">
        <Phone className="size-4" /> Questions? Call {s.name} on {formatBhutanPhone(s.phone)}
      </a>
    </div>
  );
}

function CakeSection({ order }: { order: Order }) {
  const { respondToQuote } = useDemo();
  const c = order.cake!;
  return (
    <section className="rounded-2xl border border-line bg-surface p-5">
      <h2 className="font-semibold">Your custom cake</h2>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        {[
          ["Type", c.cakeType],
          ["Flavour", c.flavour],
          ["Size", c.size],
          ["Tiers", String(c.tiers)],
          ["Theme", c.theme || "—"],
          ["Message", c.message ? `“${c.message}”` : "—"],
          ["Eggless", c.eggless ? "Yes" : "No"],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-muted">{k}</dt>
            <dd className="font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      {c.refImages.length ? (
        <div className="mt-3 flex gap-2">
          {c.refImages.map((src, i) => (
            <RefImage key={i} src={src} className="size-16 rounded-lg" />
          ))}
        </div>
      ) : null}

      {c.quoteStatus === "requested" ? (
        <div className="mt-5 rounded-xl bg-warn-soft p-4 text-sm text-amber-900">
          <p className="font-semibold">Waiting for the bakery&apos;s quote</p>
          <p>They usually reply within a few hours. Check this page again soon.</p>
        </div>
      ) : c.quoteStatus === "quoted" ? (
        <div className="mt-5 rounded-xl border-2 border-brand bg-brand-soft p-4">
          <p className="text-sm text-brand-dark">The bakery&apos;s quote</p>
          <p className="text-3xl font-semibold tabular-nums">{formatNu(c.quoteAmount!)}</p>
          {c.deposit ? <p className="text-sm">Advance to confirm: <strong>{formatNu(c.deposit)}</strong>, balance at pickup.</p> : null}
          {c.quoteNotes ? <p className="mt-2 text-sm text-muted">“{c.quoteNotes}”</p> : null}
          <div className="mt-4 flex gap-2">
            <Button className="flex-1" onClick={() => { respondToQuote(order.id, true); toast("Quote accepted — please pay the advance"); }}>
              <Check className="size-4" /> Accept quote
            </Button>
            <Button variant="secondary" onClick={() => respondToQuote(order.id, false)}>
              <X className="size-4" /> Decline
            </Button>
          </div>
        </div>
      ) : c.quoteStatus === "accepted" ? (
        <p className="mt-4 flex items-center gap-2 text-sm text-ok">
          <CheckCircle2 className="size-4" /> You accepted the quote of {formatNu(c.quoteAmount!)}.
        </p>
      ) : null}
    </section>
  );
}

function PaymentSection({ order }: { order: Order }) {
  const { state, submitPayment } = useDemo();
  const pay = paymentSummary(order, state.payments);
  const qrs = state.qrCodes.filter((q) => q.active);
  const [qrId, setQrId] = useState(qrs[0]?.id);
  const suggested =
    order.cake?.deposit && pay.paid === 0 && pay.pending.length === 0 ? order.cake.deposit : pay.balance - pay.pending.reduce((s, p) => s + p.amount, 0);
  const [amount, setAmount] = useState(toNuInput(Math.max(suggested, 0)));
  const [ref, setRef] = useState("");
  const [shot, setShot] = useState<string | undefined>();
  const [err, setErr] = useState("");
  const qr = qrs.find((q) => q.id === qrId) ?? qrs[0];

  if (pay.status === "paid") {
    return (
      <section className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-5">
        <CheckCircle2 className="size-8 text-ok" />
        <div>
          <p className="font-semibold">Fully paid</p>
          <p className="text-sm text-muted">{formatNu(pay.paid)} received and verified by the bakery.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border border-line bg-surface p-5">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Payment</h2>
        <PaymentBadge status={pay.status} />
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-center text-sm">
        <div className="rounded-xl bg-canvas p-2.5">
          <dt className="text-muted">Total</dt>
          <dd className="font-semibold tabular-nums">{formatNu(order.total)}</dd>
        </div>
        <div className="rounded-xl bg-canvas p-2.5">
          <dt className="text-muted">Paid</dt>
          <dd className="font-semibold tabular-nums">{formatNu(pay.paid)}</dd>
        </div>
        <div className="rounded-xl bg-canvas p-2.5">
          <dt className="text-muted">Balance</dt>
          <dd className="font-semibold tabular-nums">{formatNu(pay.balance)}</dd>
        </div>
      </dl>

      {pay.pending.length ? (
        <div className="mt-4 space-y-2">
          {pay.pending.map((p) => (
            <div key={p.id} className="flex items-center justify-between rounded-xl bg-warn-soft px-3 py-2 text-sm text-amber-900">
              <span>
                {formatNu(p.amount)} · {p.ref} · sent {formatTime(new Date(p.createdAt))}
              </span>
              <span className="font-medium">Waiting for bakery to verify</span>
            </div>
          ))}
        </div>
      ) : null}
      {pay.all.filter((p) => p.status === "rejected").map((p) => (
        <div key={p.id} className="mt-2">
          <FormAlert>
            Payment {p.ref} ({formatNu(p.amount)}) could not be verified: {p.rejectionReason}
          </FormAlert>
        </div>
      ))}

      {qrs.length && pay.balance > 0 ? (
        <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-[200px_1fr]">
          <div>
            {qrs.length > 1 ? (
              <div className="mb-2 flex gap-1">
                {qrs.map((q) => (
                  <button
                    key={q.id}
                    onClick={() => setQrId(q.id)}
                    className={cn("flex-1 rounded-lg px-2 py-1 text-xs font-medium", q.id === qr?.id ? "bg-ink text-white" : "bg-canvas")}
                  >
                    {q.label.split("(")[1]?.replace(")", "") ?? q.label}
                  </button>
                ))}
              </div>
            ) : null}
            <div className="rounded-2xl border border-line p-3">
              {qr?.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qr.image} alt={`${qr.label} QR code`} className="w-full" />
              ) : (
                <FakeQr seed={qr?.id ?? "x"} className="w-full" />
              )}
              <p className="mt-2 text-center text-xs font-medium">{qr?.label}</p>
              <p className="text-center text-xs text-muted">
                {qr?.accountName} · {qr?.accountNo}
              </p>
            </div>
          </div>

          <div className="space-y-4">
            <ol className="list-inside list-decimal space-y-1 text-sm text-muted">
              <li>Open your bank app (mBoB, mPAY, BNB, DK…) and scan the QR code.</li>
              <li>Pay the amount below.</li>
              <li>Enter the JR / transaction number from your receipt.</li>
            </ol>
            <Field id="amt" label="Amount paid (Nu.)">
              <Input id="amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Field id="ref" label="JR / transaction number">
              <Input id="ref" value={ref} onChange={(e) => setRef(e.target.value.toUpperCase())} placeholder="e.g. JR12345678" />
            </Field>
            <div>
              <p className="mb-1.5 text-sm font-medium">Payment screenshot (optional)</p>
              {shot ? (
                <div className="relative inline-block">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={shot} alt="Payment screenshot" className="h-24 rounded-lg border border-line" />
                  <button onClick={() => setShot(undefined)} className="absolute -right-2 -top-2 rounded-full bg-ink p-1 text-white" aria-label="Remove">
                    <X className="size-3" />
                  </button>
                </div>
              ) : (
                <ImagePicker onPick={setShot} label="Upload screenshot" className="h-20 w-full" />
              )}
            </div>
            {err ? <p className="text-sm text-bad">{err}</p> : null}
            <Button
              className="w-full"
              size="lg"
              onClick={() => {
                const a = parseNu(amount);
                if (!a || a <= 0) return setErr("Enter the amount you paid.");
                if (ref.trim().length < 5) return setErr("Enter the JR / transaction number from your bank receipt.");
                setErr("");
                submitPayment(order.id, { amount: a, ref: ref.trim(), screenshot: shot });
                setRef("");
                setShot(undefined);
                toast("Payment details sent to the bakery");
              }}
            >
              I have paid
            </Button>
            <p className="text-xs text-muted">The bakery checks every payment before marking your order as paid. You can also pay cash at pickup.</p>
          </div>
        </div>
      ) : null}
    </section>
  );
}
