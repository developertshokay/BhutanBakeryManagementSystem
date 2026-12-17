"use client";

import Link, { useRouter } from "@/demo/nav-shim";
import { useState } from "react";
import { ChevronRight, Search } from "lucide-react";
import { useDemo } from "@/demo/store";
import { paymentSummary } from "@/demo/logic";
import { PaymentBadge, StatusBadge } from "@/demo/ui";
import { formatDateTime } from "@/lib/time";
import { formatNu } from "@/lib/money";
import { normalizeBhutanPhone } from "@/lib/phone";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input } from "@/components/ui/form";

export default function TrackPage() {
  const { state, live } = useDemo();
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const [no, setNo] = useState("");
  const [phone, setPhone] = useState("");
  const [err, setErr] = useState("");
  const mine = state.myOrders.map((id) => state.orders.find((o) => o.id === id)).filter((o) => !!o);
  const sample = state.orders.find((o) => o.status === "preparing");

  return (
    <div className="mx-auto max-w-lg space-y-6">
      <section className="rounded-2xl border border-line bg-surface p-5">
        <h1 className="text-2xl font-semibold tracking-tight">Track your order</h1>
        <p className="mt-1 text-sm text-muted">Enter your order number and the phone number you ordered with.</p>
        <form
          className="mt-5 space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            const p = normalizeBhutanPhone(phone);
            if (live?.trackOrder) {
              if (!p) return setErr("Enter the phone number you ordered with.");
              setBusy(true);
              const r = await live.trackOrder(no, p);
              setBusy(false);
              if (!r.token) return setErr(r.error ?? "Order not found.");
              return router.push(`/demo/shop/order/${r.token}`);
            }
            const o = state.orders.find((x) => x.orderNo.toLowerCase() === no.trim().toLowerCase() && x.phone === p);
            if (!o) return setErr("We couldn't find an order with that number and phone. Please check both.");
            router.push(`/demo/shop/order/${o.id}`);
          }}
        >
          {err ? <FormAlert>{err}</FormAlert> : null}
          <Field id="no" label="Order number">
            <Input id="no" value={no} onChange={(e) => setNo(e.target.value)} placeholder="DS-00042" autoCapitalize="characters" />
          </Field>
          <Field id="phone" label="Phone number">
            <Input id="phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="17123456" />
          </Field>
          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            <Search className="size-4" /> Find my order
          </Button>
        </form>
        {sample && !live ? (
          <p className="mt-4 rounded-xl bg-canvas p-3 text-xs text-muted">
            Demo tip: try <strong className="text-ink">{sample.orderNo}</strong> with phone{" "}
            <strong className="text-ink">{sample.phone.replace("+975", "")}</strong>.
          </p>
        ) : null}
      </section>

      {mine.length ? (
        <section>
          <h2 className="mb-2 font-semibold">Orders from this phone</h2>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {mine.map((o) => (
              <li key={o.id}>
                <Link href={`/demo/shop/order/${o.id}`} className="flex items-center gap-3 p-4 hover:bg-canvas">
                  <div className="flex-1">
                    <p className="font-mono font-semibold">{o.orderNo}</p>
                    <p className="text-sm text-muted">
                      {formatDateTime(new Date(o.requiredAt))} · {o.total ? formatNu(o.total) : "Custom cake"}
                    </p>
                    <div className="mt-1.5 flex gap-1.5">
                      <StatusBadge status={o.status} />
                      {o.total ? <PaymentBadge status={paymentSummary(o, state.payments).status} /> : null}
                    </div>
                  </div>
                  <ChevronRight className="size-5 text-muted" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
