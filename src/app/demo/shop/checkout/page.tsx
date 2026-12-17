"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Bike, Store } from "lucide-react";
import { useDemo } from "@/demo/store";
import { cartLines, cartTotal } from "@/demo/shop/cart";
import { WhenPicker } from "@/demo/shop/when-picker";
import { EmptyState, ProductThumb } from "@/demo/ui";
import { formatNu } from "@/lib/money";
import { fromBhutanLocal } from "@/lib/time";
import { normalizeBhutanPhone } from "@/lib/phone";
import { cn } from "@/lib/cn";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";

export default function Checkout() {
  const { state, placeOrder } = useDemo();
  const router = useRouter();
  const s = state.settings;
  const lines = cartLines(state);
  const [fulfilment, setFulfilment] = useState<"pickup" | "delivery">(s.pickup ? "pickup" : "delivery");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  if (lines.length === 0) {
    return (
      <EmptyState
        title="Your cart is empty"
        body="Add something from the menu first."
        action={<ButtonLink href="/demo/shop">Browse the menu</ButtonLink>}
      />
    );
  }

  const subtotal = cartTotal(state);
  const fee = fulfilment === "delivery" ? s.deliveryFee : 0;

  function submit() {
    const e: Record<string, string> = {};
    const p = normalizeBhutanPhone(phone);
    if (!name.trim()) e.name = "Enter your name";
    if (!p) e.phone = "Enter a valid Bhutan phone number, e.g. 17123456";
    if (!date || !time) e.when = "Choose a day and time";
    if (fulfilment === "delivery" && !address.trim()) e.address = "Enter the delivery address";
    setErrors(e);
    if (Object.keys(e).length) return;
    const o = placeOrder({
      name: name.trim(),
      phone: p!,
      fulfilment,
      address: fulfilment === "delivery" ? address.trim() : undefined,
      requiredAt: fromBhutanLocal(date, time).toISOString(),
      instructions: notes.trim() || undefined,
    });
    router.push(`/demo/shop/order/${o.id}?new=1`);
  }

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/demo/shop" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Back to menu
      </Link>
      <h1 className="text-2xl font-semibold tracking-tight">Checkout</h1>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_300px]">
        <div className="space-y-6">
          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="mb-3 font-semibold">1. Pickup or delivery?</h2>
            <div className="grid grid-cols-2 gap-3">
              {(
                [
                  ["pickup", Store, "Pickup", s.address.split(",")[0], s.pickup],
                  ["delivery", Bike, "Delivery", `${formatNu(s.deliveryFee)} · ${s.deliveryArea}`, s.delivery],
                ] as const
              ).map(([val, Icon, label, sub, enabled]) =>
                enabled ? (
                  <button
                    type="button"
                    key={val}
                    onClick={() => setFulfilment(val)}
                    className={cn(
                      "rounded-xl border p-4 text-left",
                      fulfilment === val ? "border-brand bg-brand-soft ring-1 ring-brand" : "border-line",
                    )}
                  >
                    <Icon className="mb-2 size-5" />
                    <p className="font-medium">{label}</p>
                    <p className="text-xs text-muted">{sub}</p>
                  </button>
                ) : null,
              )}
            </div>
            {fulfilment === "delivery" ? (
              <div className="mt-4">
                <Field id="address" label="Delivery address" error={errors.address}>
                  <Textarea id="address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Area, building, landmark" />
                </Field>
              </div>
            ) : null}
          </section>

          <section className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="mb-3 font-semibold">2. When?</h2>
            <WhenPicker
              settings={s}
              leadHours={s.minLeadHours}
              date={date}
              time={time}
              onChange={(d, t) => {
                setDate(d);
                setTime(t);
              }}
              error={errors.when}
            />
          </section>

          <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
            <h2 className="font-semibold">3. Your details</h2>
            <Field id="name" label="Name" error={errors.name}>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            </Field>
            <Field id="phone" label="Mobile number" error={errors.phone} hint="We'll call this number if there's a question about your order.">
              <Input id="phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="17123456" />
            </Field>
            <Field id="notes" label="Instructions (optional)">
              <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Write 'Happy Birthday Tashi' on the cake" />
            </Field>
          </section>
        </div>

        <aside className="h-fit rounded-2xl border border-line bg-surface p-5 lg:sticky lg:top-32">
          <h2 className="font-semibold">Order summary</h2>
          <ul className="mt-3 space-y-3">
            {lines.map((l) => (
              <li key={l.key} className="flex items-center gap-3 text-sm">
                <ProductThumb product={l.product} className="size-10 shrink-0 rounded-lg" />
                <span className="flex-1">
                  {l.qty} × {l.product.name}
                  {l.variant ? <span className="text-muted"> ({l.variant.name})</span> : null}
                </span>
                <span className="tabular-nums">{formatNu(l.total)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-4 space-y-1.5 border-t border-line pt-4 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted">Subtotal</dt>
              <dd className="tabular-nums">{formatNu(subtotal)}</dd>
            </div>
            {fee ? (
              <div className="flex justify-between">
                <dt className="text-muted">Delivery</dt>
                <dd className="tabular-nums">{formatNu(fee)}</dd>
              </div>
            ) : null}
            <div className="flex justify-between pt-1 text-base font-semibold">
              <dt>Total</dt>
              <dd className="tabular-nums">{formatNu(subtotal + fee)}</dd>
            </div>
          </dl>
          <Button size="lg" className="mt-5 w-full" onClick={submit}>
            Place order
          </Button>
          <p className="mt-3 text-center text-xs text-muted">You&apos;ll pay by scanning the bakery&apos;s QR code, or cash at pickup.</p>
        </aside>
      </div>
    </div>
  );
}
