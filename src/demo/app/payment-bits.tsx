"use client";

import Link from "@/demo/nav-shim";
import { useState } from "react";
import { Banknote, Check, ImageIcon, QrCode, Undo2, X } from "lucide-react";
import { can } from "@/lib/permissions";
import { formatNu, parseNu, toNuInput } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input, Select } from "@/components/ui/form";
import { useDemo } from "../store";
import { staffName } from "../logic";
import { Modal, ProductArt, Tag, toast } from "../ui";
import type { Order, Payment } from "../types";

export function PaymentItem({ payment, order, showOrder }: { payment: Payment; order?: Order; showOrder?: boolean }) {
  const { state, me, verifyPayment, rejectPayment } = useDemo();
  const [shotOpen, setShotOpen] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("JR number not found in bank statement");
  const canVerify = can(me.role, "payments.verify");
  const p = payment;
  const refund = p.kind === "refund";

  return (
    <div className="flex flex-wrap items-center gap-3 px-4 py-3">
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", refund ? "bg-stone-100 text-stone-600" : p.method === "cash" ? "bg-emerald-50 text-emerald-700" : "bg-sky-50 text-sky-700")}>
        {refund ? <Undo2 className="size-5" /> : p.method === "cash" ? <Banknote className="size-5" /> : <QrCode className="size-5" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-sm">
          <strong className="tabular-nums">{refund ? "−" : ""}{formatNu(p.amount)}</strong>
          <span className="text-muted">{refund ? "Refund" : p.method === "cash" ? "Cash" : "QR transfer"}</span>
          {p.ref ? <span className="rounded bg-canvas px-1.5 py-0.5 font-mono text-xs">{p.ref}</span> : null}
          {showOrder && order ? (
            <Link href={`/demo/app/orders/${order.id}`} className="font-mono text-xs text-brand hover:underline">
              {order.orderNo}
            </Link>
          ) : null}
        </p>
        <p className="text-xs text-muted">
          {showOrder && order ? `${order.customerName} · ` : ""}
          {p.byCustomer ? "Sent by customer" : `Recorded by ${staffName(state, p.verifiedBy)}`} · {formatDateTime(new Date(p.createdAt))}
        </p>
        {p.status === "verified" && p.byCustomer ? (
          <p className="text-xs text-ok">Verified by {staffName(state, p.verifiedBy)} · {formatDateTime(new Date(p.verifiedAt!))}</p>
        ) : null}
        {p.status === "rejected" ? <p className="text-xs text-bad">Rejected: {p.rejectionReason}</p> : null}
        {p.note ? <p className="text-xs text-muted">Note: {p.note}</p> : null}
      </div>
      {p.screenshot ? (
        <button onClick={() => setShotOpen(true)} className="flex items-center gap-1 rounded-lg border border-line px-2 py-1 text-xs hover:bg-canvas">
          <ImageIcon className="size-3.5" /> Screenshot
        </button>
      ) : null}
      {p.status === "submitted" ? (
        canVerify ? (
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => setRejecting(true)}>
              <X className="size-4" /> Reject
            </Button>
            <Button
              size="sm"
              onClick={() => {
                verifyPayment(p.id);
                toast(`Payment ${p.ref ?? ""} verified`);
              }}
            >
              <Check className="size-4" /> Verify
            </Button>
          </div>
        ) : (
          <Tag tone="warn">Awaiting verification</Tag>
        )
      ) : p.status === "verified" ? (
        <Tag tone="ok">Verified</Tag>
      ) : (
        <Tag tone="bad">Rejected</Tag>
      )}

      <Modal open={shotOpen} onClose={() => setShotOpen(false)} title={`Payment screenshot · ${p.ref ?? ""}`}>
        {p.screenshot === "sample" ? <SampleReceipt payment={p} /> : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.screenshot} alt="Payment screenshot" className="mx-auto max-h-[70vh] rounded-xl" />
        )}
        <p className="mt-3 text-center text-xs text-muted">Check this JR number and amount in your bank app before verifying.</p>
      </Modal>
      <Modal
        open={rejecting}
        onClose={() => setRejecting(false)}
        title="Reject payment"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRejecting(false)}>Cancel</Button>
            <Button
              variant="danger"
              onClick={() => {
                rejectPayment(p.id, reason);
                setRejecting(false);
                toast("Payment rejected. The customer will see the reason.");
              }}
            >
              Reject payment
            </Button>
          </>
        }
      >
        <Field id="reason" label="Reason (shown to the customer)">
          <Select id="reason" value={reason} onChange={(e) => setReason(e.target.value)}>
            <option>JR number not found in bank statement</option>
            <option>Amount received is different</option>
            <option>Screenshot is unclear or doesn&apos;t match</option>
            <option>Duplicate payment entry</option>
          </Select>
        </Field>
      </Modal>
    </div>
  );
}

/** A fake bank receipt used for seeded demo payments. */
function SampleReceipt({ payment }: { payment: Payment }) {
  return (
    <div className="mx-auto w-64 overflow-hidden rounded-2xl border border-line shadow-sm">
      <ProductArt art="custom" hue={205} className="h-16" iconClass="size-8" />
      <div className="space-y-2 p-4 text-sm">
        <p className="text-center font-semibold text-ok">Transfer successful</p>
        <p className="text-center text-2xl font-semibold">{formatNu(payment.amount)}</p>
        <div className="space-y-1 border-t border-dashed border-line pt-2 text-xs">
          <p className="flex justify-between"><span className="text-muted">To</span> Druk Sweets</p>
          <p className="flex justify-between"><span className="text-muted">JR No.</span> <span className="font-mono">{payment.ref}</span></p>
          <p className="flex justify-between"><span className="text-muted">Date</span> {formatDateTime(new Date(payment.createdAt))}</p>
        </div>
        <p className="text-center text-[10px] text-muted">Sample receipt (demo)</p>
      </div>
    </div>
  );
}

export function RecordPaymentModal({ order, balance, open, onClose }: { order: Order; balance: number; open: boolean; onClose: () => void }) {
  const { recordPayment } = useDemo();
  const [method, setMethod] = useState<"cash" | "qr_transfer">("cash");
  const [amount, setAmount] = useState(toNuInput(balance));
  const [ref, setRef] = useState("");
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Record a payment"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            onClick={() => {
              const a = parseNu(amount);
              if (!a) return setErr("Enter an amount");
              if (method === "qr_transfer" && ref.trim().length < 5) return setErr("Enter the JR number you checked in the bank app");
              recordPayment(order.id, { amount: a, method, ref: ref.trim() || undefined, note: note || undefined });
              toast(`${formatNu(a)} recorded`);
              onClose();
            }}
          >
            Record payment
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <FormAlert tone="warn">Only record money you have actually received. It counts as verified immediately.</FormAlert>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ["cash", Banknote, "Cash"],
              ["qr_transfer", QrCode, "QR / bank transfer"],
            ] as const
          ).map(([v, Icon, l]) => (
            <button key={v} type="button" onClick={() => setMethod(v)} className={cn("flex items-center gap-2 rounded-xl border p-3 text-sm", method === v ? "border-brand bg-brand-soft ring-1 ring-brand" : "border-line")}>
              <Icon className="size-5" /> {l}
            </button>
          ))}
        </div>
        <Field id="r-amt" label="Amount (Nu.)" hint={`Balance due: ${formatNu(balance)}`}>
          <Input id="r-amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        {method === "qr_transfer" ? (
          <Field id="r-ref" label="JR / transaction number">
            <Input id="r-ref" value={ref} onChange={(e) => setRef(e.target.value.toUpperCase())} />
          </Field>
        ) : null}
        <Field id="r-note" label="Note (optional)">
          <Input id="r-note" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {err ? <p className="text-sm text-bad">{err}</p> : null}
      </div>
    </Modal>
  );
}

export function RefundModal({ order, paid, open, onClose }: { order: Order; paid: number; open: boolean; onClose: () => void }) {
  const { refund } = useDemo();
  const [amount, setAmount] = useState(toNuInput(paid));
  const [note, setNote] = useState("");
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Record a refund"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            variant="danger"
            onClick={() => {
              const a = parseNu(amount);
              if (!a || a > paid) return;
              refund(order.id, a, note || "Refund");
              toast("Refund recorded");
              onClose();
            }}
          >
            Record refund
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field id="rf-amt" label="Amount refunded (Nu.)" hint={`Up to ${formatNu(paid)} paid so far`}>
          <Input id="rf-amt" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </Field>
        <Field id="rf-note" label="Reason">
          <Input id="rf-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Order cancelled by customer" />
        </Field>
      </div>
    </Modal>
  );
}
