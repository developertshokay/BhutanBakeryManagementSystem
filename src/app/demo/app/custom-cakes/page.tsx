"use client";

import Link from "@/demo/nav-shim";
import { useState } from "react";
import { CakeSlice, ChevronRight, Leaf } from "lucide-react";
import { useDemo } from "@/demo/store";
import { RequirePerm } from "@/demo/app/nav";
import { whenText } from "@/demo/app/order-bits";
import { QuotePanel } from "@/demo/app/quote-panel";
import { paymentSummary } from "@/demo/logic";
import { EmptyState, PageHeader, PaymentBadge, QuoteBadge, RefImage, Segmented, StatusBadge } from "@/demo/ui";
import type { Order } from "@/demo/types";
import { can } from "@/lib/permissions";
import { formatNu } from "@/lib/money";

type Tab = "requested" | "quoted" | "confirmed" | "past";

export default function CustomCakesPage() {
  return (
    <RequirePerm permission="orders.manage">
      <CustomCakes />
    </RequirePerm>
  );
}

function CustomCakes() {
  const { state, me } = useDemo();
  const cakes = state.orders.filter((o) => o.cake);
  const groups: Record<Tab, Order[]> = {
    requested: cakes.filter((o) => o.cake!.quoteStatus === "requested" && o.status === "pending"),
    quoted: cakes.filter((o) => (o.cake!.quoteStatus === "quoted" || (o.cake!.quoteStatus === "accepted" && o.status === "pending")) && o.status === "pending"),
    confirmed: cakes.filter((o) => ["confirmed", "preparing", "ready"].includes(o.status)),
    past: cakes.filter((o) => ["completed", "cancelled", "rejected"].includes(o.status)),
  };
  const [tab, setTab] = useState<Tab>(groups.requested.length ? "requested" : "quoted");
  const list = [...groups[tab]].sort((a, b) => a.requiredAt.localeCompare(b.requiredAt));

  return (
    <div>
      <PageHeader title="Custom cakes" description="Review requests, send quotes, and track cakes in production." />
      <Segmented
        value={tab}
        onChange={setTab}
        className="mb-5"
        options={[
          { value: "requested", label: "Needs quote", count: groups.requested.length },
          { value: "quoted", label: "Waiting for customer", count: groups.quoted.length },
          { value: "confirmed", label: "Confirmed", count: groups.confirmed.length },
          { value: "past", label: "Past" },
        ]}
      />
      {list.length === 0 ? (
        <EmptyState icon={<CakeSlice className="size-8" />} title="Nothing here right now" />
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {list.map((o) => {
            const c = o.cake!;
            const pay = paymentSummary(o, state.payments);
            return (
              <article key={o.id} className="rounded-2xl border border-line bg-surface p-5">
                <div className="flex gap-4">
                  <RefImage src={c.refImages[0] ?? "sample:330"} className="size-24 shrink-0 rounded-xl" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-semibold">{o.orderNo}</span>
                      <QuoteBadge status={c.quoteStatus} />
                      {o.status !== "pending" ? <StatusBadge status={o.status} /> : null}
                    </div>
                    <p className="mt-1 font-semibold">{c.theme || c.flavour}</p>
                    <p className="text-sm text-muted">
                      {c.cakeType} · {c.flavour} · {c.size} · {c.tiers} tier{c.tiers > 1 ? "s" : ""}
                    </p>
                    <p className="mt-1 text-sm">
                      For <strong>{o.customerName}</strong> · {whenText(o.requiredAt)}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {c.eggless ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs text-emerald-800">
                          <Leaf className="size-3" /> Eggless
                        </span>
                      ) : null}
                      {c.quoteAmount ? <span className="rounded-full bg-canvas px-2 py-0.5 text-xs">{formatNu(c.quoteAmount)}</span> : null}
                      {o.total > 0 ? <PaymentBadge status={pay.status} /> : null}
                    </div>
                  </div>
                </div>
                {c.message ? <p className="mt-3 rounded-xl bg-canvas px-3 py-2 text-sm">“{c.message}”</p> : null}
                {tab === "requested" && can(me.role, "orders.quote") ? <QuotePanel order={o} /> : null}
                <Link href={`/demo/app/orders/${o.id}`} className="mt-3 flex items-center justify-end gap-1 text-sm text-brand hover:underline">
                  Open order <ChevronRight className="size-4" />
                </Link>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
