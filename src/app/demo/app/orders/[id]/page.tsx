"use client";

import Link from "@/demo/nav-shim";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Bike, CakeSlice, MessageSquare, Phone, Plus, Store, Undo2, User } from "lucide-react";
import { useDemo, useNow } from "@/demo/store";
import { RequirePerm } from "@/demo/app/nav";
import { AdvanceButton } from "@/demo/app/order-bits";
import { PaymentItem, RecordPaymentModal, RefundModal } from "@/demo/app/payment-bits";
import { TaskItem } from "@/demo/app/task-bits";
import { QuotePanel } from "@/demo/app/quote-panel";
import { paymentSummary, staffName } from "@/demo/logic";
import { EmptyState, Modal, PaymentBadge, QuoteBadge, RefImage, StatusBadge, toast } from "@/demo/ui";
import { ORDER_STATUS_LABELS, ORDER_TRANSITIONS } from "@/lib/order-status";
import { can } from "@/lib/permissions";
import { formatNu } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { formatBhutanPhone } from "@/lib/phone";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Select, Textarea } from "@/components/ui/form";

export default function OrderDetailPage() {
  return (
    <RequirePerm permission="orders.view">
      <OrderDetail />
    </RequirePerm>
  );
}

function OrderDetail() {
  const { id } = useParams<{ id: string }>();
  const { state, me, assignOrder, setInternalNotes, setOrderStatus } = useDemo();
  const now = useNow();
  const [recording, setRecording] = useState(false);
  const [refunding, setRefunding] = useState(false);
  const [cancelling, setCancelling] = useState<"cancelled" | "rejected" | null>(null);
  const [reason, setReason] = useState("");
  const order = state.orders.find((o) => o.id === id);
  if (!order) return <EmptyState title="Order not found" action={<ButtonLink href="/demo/app/orders">Back to orders</ButtonLink>} />;

  const pay = paymentSummary(order, state.payments);
  const manage = can(me.role, "orders.manage");
  const tasks = state.tasks.filter((t) => t.orderId === order.id);
  const canCancel = ORDER_TRANSITIONS[order.status].includes("cancelled");
  const canReject = ORDER_TRANSITIONS[order.status].includes("rejected");
  const customer = state.customers.find((c) => c.id === order.customerId);
  const late = !["completed", "cancelled", "rejected"].includes(order.status) && new Date(order.requiredAt).getTime() < now;

  return (
    <div>
      <Link href="/demo/app/orders" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Orders
      </Link>

      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-2xl font-semibold tracking-tight">{order.orderNo}</h1>
            <StatusBadge status={order.status} />
            {order.total > 0 ? <PaymentBadge status={pay.status} /> : null}
            {order.cake ? <QuoteBadge status={order.cake.quoteStatus} /> : null}
          </div>
          <p className="mt-1 text-sm text-muted">
            Placed {formatDateTime(new Date(order.createdAt))} · {order.type === "custom_cake" ? "Custom cake" : "Standard order"}
          </p>
        </div>
        {manage ? (
          <div className="flex flex-wrap gap-2">
            {canReject ? (
              <Button variant="secondary" onClick={() => setCancelling("rejected")}>
                Reject
              </Button>
            ) : null}
            {canCancel ? (
              <Button variant="secondary" onClick={() => setCancelling("cancelled")}>
                Cancel order
              </Button>
            ) : null}
            <AdvanceButton order={order} className="h-11 px-4" />
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          {/* When & where */}
          <section className={`rounded-2xl border bg-surface p-5 ${late ? "border-red-200" : "border-line"}`}>
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-xl bg-canvas">
                {order.fulfilment === "delivery" ? <Bike className="size-5" /> : <Store className="size-5" />}
              </span>
              <div>
                <p className="text-sm text-muted">{order.fulfilment === "delivery" ? "Delivery" : "Pickup"}</p>
                <p className={`text-lg font-semibold ${late ? "text-bad" : ""}`}>
                  {formatDateTime(new Date(order.requiredAt))} {late ? "· late" : ""}
                </p>
              </div>
            </div>
            {order.address ? <p className="mt-3 rounded-xl bg-canvas p-3 text-sm">{order.address}</p> : null}
            {order.instructions ? (
              <p className="mt-3 flex gap-2 rounded-xl bg-warn-soft p-3 text-sm text-amber-900">
                <MessageSquare className="mt-0.5 size-4 shrink-0" /> “{order.instructions}”
              </p>
            ) : null}
          </section>

          {/* Custom cake */}
          {order.cake ? (
            <section className="rounded-2xl border border-line bg-surface p-5">
              <h2 className="mb-3 flex items-center gap-2 font-semibold">
                <CakeSlice className="size-5 text-pink-600" /> Custom cake details
              </h2>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
                {[
                  ["Type", order.cake.cakeType],
                  ["Flavour", order.cake.flavour],
                  ["Size", order.cake.size],
                  ["Tiers", String(order.cake.tiers)],
                  ["Eggless", order.cake.eggless ? "Yes ✓" : "No"],
                  ["Theme", order.cake.theme || "—"],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-muted">{k}</dt>
                    <dd className="font-medium">{v}</dd>
                  </div>
                ))}
              </dl>
              {order.cake.message ? (
                <p className="mt-3 rounded-xl bg-canvas p-3 text-sm">
                  Message on cake: <strong>“{order.cake.message}”</strong>
                </p>
              ) : null}
              {order.cake.special ? <p className="mt-2 text-sm text-muted">Requirements: {order.cake.special}</p> : null}
              {order.cake.refImages.length ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {order.cake.refImages.map((src, i) => (
                    <RefImage key={i} src={src} className="size-28 rounded-xl" />
                  ))}
                </div>
              ) : null}
              {can(me.role, "orders.quote") && order.status === "pending" ? <QuotePanel order={order} /> : null}
            </section>
          ) : null}

          {/* Items */}
          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="mb-3 font-semibold">Items</h2>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-line">
                {order.items.map((it, i) => (
                  <tr key={i}>
                    <td className="py-2 pr-2 tabular-nums">{it.qty}×</td>
                    <td className="w-full py-2">
                      {it.name}
                      {it.variant ? <span className="text-muted"> · {it.variant}</span> : null}
                    </td>
                    <td className="whitespace-nowrap py-2 pl-3 text-right tabular-nums">{it.unitPrice ? formatNu(it.unitPrice * it.qty) : "—"}</td>
                  </tr>
                ))}
                {order.deliveryFee ? (
                  <tr>
                    <td />
                    <td className="py-2 text-muted">Delivery fee</td>
                    <td className="whitespace-nowrap py-2 pl-3 text-right tabular-nums">{formatNu(order.deliveryFee)}</td>
                  </tr>
                ) : null}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-line font-semibold">
                  <td />
                  <td className="py-2">Total</td>
                  <td className="whitespace-nowrap py-2 pl-3 text-right tabular-nums">{order.total ? formatNu(order.total) : "Awaiting quote"}</td>
                </tr>
              </tfoot>
            </table>
          </section>

          {/* Payments */}
          {order.total > 0 ? (
            <section className="overflow-hidden rounded-2xl border border-line bg-surface">
              <div className="flex flex-wrap items-center justify-between gap-3 p-5 pb-3">
                <h2 className="font-semibold">Payments</h2>
                {can(me.role, "payments.record") ? (
                  <div className="flex gap-2">
                    {pay.paid > 0 && can(me.role, "payments.refund") ? (
                      <Button size="sm" variant="ghost" onClick={() => setRefunding(true)}>
                        <Undo2 className="size-4" /> Refund
                      </Button>
                    ) : null}
                    {pay.balance > 0 ? (
                      <Button size="sm" variant="secondary" onClick={() => setRecording(true)}>
                        <Plus className="size-4" /> Record payment
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>
              <div className="grid grid-cols-3 gap-2 px-5 pb-4 text-center text-sm">
                <div className="rounded-xl bg-canvas p-2.5">
                  <p className="text-muted">Total</p>
                  <p className="font-semibold tabular-nums">{formatNu(order.total)}</p>
                </div>
                <div className="rounded-xl bg-emerald-50 p-2.5">
                  <p className="text-emerald-800">Verified paid</p>
                  <p className="font-semibold tabular-nums">{formatNu(pay.paid)}</p>
                </div>
                <div className={`rounded-xl p-2.5 ${pay.balance ? "bg-red-50" : "bg-canvas"}`}>
                  <p className={pay.balance ? "text-red-800" : "text-muted"}>Balance</p>
                  <p className="font-semibold tabular-nums">{formatNu(pay.balance)}</p>
                </div>
              </div>
              {order.cake?.deposit && pay.paid < order.cake.deposit ? (
                <p className="mx-5 mb-3 rounded-xl bg-warn-soft px-3 py-2 text-sm text-amber-900">
                  Advance required: {formatNu(order.cake.deposit)} before production starts.
                </p>
              ) : null}
              {pay.all.length ? (
                <div className="divide-y divide-line border-t border-line">
                  {pay.all.map((p) => (
                    <PaymentItem key={p.id} payment={p} />
                  ))}
                </div>
              ) : (
                <p className="border-t border-line px-5 py-4 text-sm text-muted">No payments yet.</p>
              )}
            </section>
          ) : null}

          {/* Tasks */}
          {tasks.length ? (
            <section>
              <h2 className="mb-3 font-semibold">Production tasks</h2>
              <div className="space-y-2">
                {tasks.map((t) => (
                  <TaskItem key={t.id} task={t} />
                ))}
              </div>
            </section>
          ) : null}
        </div>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">Customer</h2>
            <p className="flex items-center gap-2 font-medium">
              <User className="size-4 text-muted" /> {order.customerName}
            </p>
            <a href={`tel:${order.phone}`} className="mt-2 flex items-center gap-2 text-sm text-brand hover:underline">
              <Phone className="size-4" /> {formatBhutanPhone(order.phone)}
            </a>
            {customer && can(me.role, "customers.view") ? (
              <Link href={`/demo/app/customers/${customer.id}`} className="mt-3 block text-sm text-muted hover:text-ink">
                View customer history →
              </Link>
            ) : null}
            {customer?.notes ? <p className="mt-3 rounded-xl bg-canvas p-3 text-xs">{customer.notes}</p> : null}
          </section>

          <section className="rounded-2xl border border-line bg-surface p-5">
            <Field id="assign" label="Assigned baker / staff">
              <Select
                id="assign"
                value={order.assignedTo ?? ""}
                disabled={!manage}
                onChange={(e) => {
                  assignOrder(order.id, e.target.value);
                  toast(`Assigned to ${staffName(state, e.target.value)}`);
                }}
              >
                <option value="">Unassigned</option>
                {state.staff.filter((s) => s.active).map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </Select>
            </Field>
            <div className="mt-4">
              <Field id="inotes" label="Internal notes (staff only)">
                <Textarea
                  id="inotes"
                  defaultValue={order.internalNotes}
                  onBlur={(e) => e.target.value !== (order.internalNotes ?? "") && (setInternalNotes(order.id, e.target.value), toast("Notes saved"))}
                  placeholder="e.g. Customer will bring their own candles"
                />
              </Field>
            </div>
          </section>

          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted">History</h2>
            <ol className="space-y-3">
              {[...order.history].reverse().map((h, i) => (
                <li key={i} className="text-sm">
                  <p className="font-medium">{ORDER_STATUS_LABELS[h.status]}</p>
                  <p className="text-xs text-muted">
                    {formatDateTime(new Date(h.at))} · {h.by ? staffName(state, h.by) : "Customer"}
                  </p>
                  {h.note ? <p className="text-xs text-muted">“{h.note}”</p> : null}
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>

      {recording ? <RecordPaymentModal order={order} balance={pay.balance} open onClose={() => setRecording(false)} /> : null}
      {refunding ? <RefundModal order={order} paid={pay.paid} open onClose={() => setRefunding(false)} /> : null}
      <Modal
        open={cancelling !== null}
        onClose={() => setCancelling(null)}
        title={cancelling === "rejected" ? "Reject this order?" : "Cancel this order?"}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCancelling(null)}>
              Keep order
            </Button>
            <Button
              variant="danger"
              disabled={!reason.trim()}
              onClick={() => {
                setOrderStatus(order.id, cancelling!, reason.trim());
                toast(`Order ${cancelling}`);
                setCancelling(null);
              }}
            >
              {cancelling === "rejected" ? "Reject order" : "Cancel order"}
            </Button>
          </>
        }
      >
        <Field id="why" label="Reason (the customer will see this)">
          <Textarea id="why" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. We are fully booked on that day" />
        </Field>
        {pay.paid > 0 ? <p className="mt-3 text-sm text-amber-800">This order has {formatNu(pay.paid)} paid. Remember to record a refund.</p> : null}
      </Modal>
    </div>
  );
}
