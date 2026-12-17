"use client";

import { useRouter } from "@/demo/nav-shim";
import { useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import { useDemo, useNow } from "@/demo/store";
import { RequirePerm } from "@/demo/app/nav";
import { PageHeader, ProductThumb, Segmented, Toggle, toast } from "@/demo/ui";
import type { OrderItem } from "@/demo/types";
import { formatNu } from "@/lib/money";
import { normalizeBhutanPhone } from "@/lib/phone";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { bhutanDateKey, bhutanTimeKey, fromBhutanLocal } from "@/lib/time";

export default function NewOrderPage() {
  return (
    <RequirePerm permission="orders.manage">
      <NewOrder />
    </RequirePerm>
  );
}

function NewOrder() {
  const { state, createCounterOrder } = useDemo();
  const now = useNow();
  const router = useRouter();
  const [cat, setCat] = useState(state.categories[0]?.id ?? "");
  const [lines, setLines] = useState<OrderItem[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [paidCash, setPaidCash] = useState(true);
  const later = new Date(now + 30 * 60_000);
  const [date, setDate] = useState(bhutanDateKey(later));
  const [time, setTime] = useState(bhutanTimeKey(later));
  const total = lines.reduce((s, l) => s + l.unitPrice * l.qty, 0);

  function add(item: OrderItem) {
    setLines((ls) => {
      const i = ls.findIndex((l) => l.productId === item.productId && l.variant === item.variant);
      if (i >= 0) return ls.map((l, j) => (j === i ? { ...l, qty: l.qty + 1 } : l));
      return [...ls, item];
    });
  }

  return (
    <div>
      <PageHeader title="Walk-in order" description="For customers at the counter or ordering by phone." />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
        <section>
          <Segmented value={cat} onChange={setCat} className="mb-4" options={state.categories.map((c) => ({ value: c.id, label: c.name }))} />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {state.products
              .filter((p) => p.categoryId === cat && !p.archived)
              .flatMap((p) =>
                (p.variants.length ? p.variants : [null]).map((v) => (
                  <button
                    key={`${p.id}-${v?.id ?? ""}`}
                    disabled={!p.available}
                    onClick={() => add({ productId: p.id, name: p.name, variant: v?.name, unitPrice: v?.price ?? p.price, qty: 1 })}
                    className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-2.5 text-left hover:border-brand disabled:opacity-40"
                  >
                    <ProductThumb product={p} className="size-12 shrink-0 rounded-xl" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium">{p.name}</span>
                      <span className="block text-xs text-muted">
                        {v ? `${v.name} · ` : ""}
                        {formatNu(v?.price ?? p.price)}
                      </span>
                    </span>
                  </button>
                )),
              )}
          </div>
        </section>

        <aside className="h-fit space-y-4 rounded-2xl border border-line bg-surface p-5 lg:sticky lg:top-20">
          <h2 className="font-semibold">Order</h2>
          {lines.length === 0 ? (
            <p className="rounded-xl bg-canvas p-4 text-center text-sm text-muted">Tap products to add them.</p>
          ) : (
            <ul className="divide-y divide-line">
              {lines.map((l, i) => (
                <li key={i} className="flex items-center gap-2 py-2 text-sm">
                  <span className="flex-1">
                    {l.name}
                    {l.variant ? <span className="text-muted"> · {l.variant}</span> : null}
                  </span>
                  <div className="flex items-center rounded-lg border border-line">
                    <button className="grid size-7 place-items-center" onClick={() => setLines((ls) => ls.flatMap((x, j) => (j !== i ? [x] : x.qty > 1 ? [{ ...x, qty: x.qty - 1 }] : [])))} aria-label="Less">
                      {l.qty === 1 ? <Trash2 className="size-3.5 text-bad" /> : <Minus className="size-3.5" />}
                    </button>
                    <span className="w-5 text-center tabular-nums">{l.qty}</span>
                    <button className="grid size-7 place-items-center" onClick={() => setLines((ls) => ls.map((x, j) => (j === i ? { ...x, qty: x.qty + 1 } : x)))} aria-label="More">
                      <Plus className="size-3.5" />
                    </button>
                  </div>
                  <span className="w-20 text-right tabular-nums">{formatNu(l.unitPrice * l.qty)}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="flex justify-between border-t border-line pt-3 text-lg font-semibold">
            <span>Total</span>
            <span className="tabular-nums">{formatNu(total)}</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field id="w-name" label="Customer name">
              <Input id="w-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Walk-in" />
            </Field>
            <Field id="w-phone" label="Phone">
              <Input id="w-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Optional" />
            </Field>
            <Field id="w-date" label="Pickup date">
              <Input id="w-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
            <Field id="w-time" label="Time">
              <Input id="w-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </Field>
          </div>
          <div className="flex items-center justify-between rounded-xl bg-canvas px-4 py-3">
            <span className="text-sm font-medium">Paid in cash now</span>
            <Toggle checked={paidCash} onChange={setPaidCash} label="Paid in cash now" />
          </div>
          <Button
            size="lg"
            className="w-full"
            disabled={!lines.length}
            onClick={() => {
              const o = createCounterOrder({
                name: name.trim() || "Walk-in customer",
                phone: normalizeBhutanPhone(phone) ?? "+97500000000",
                items: lines,
                requiredAt: fromBhutanLocal(date, time).toISOString(),
                paidCash,
              });
              toast(`Order ${o.orderNo} created`);
              router.push(`/demo/app/orders/${o.id}`);
            }}
          >
            Create order · {formatNu(total)}
          </Button>
        </aside>
      </div>
    </div>
  );
}
