"use client";

import Link from "@/demo/nav-shim";
import { useParams } from "next/navigation";
import { ArrowLeft, Phone } from "lucide-react";
import { useDemo } from "@/demo/store";
import { RequirePerm } from "@/demo/app/nav";
import { customerStats } from "@/demo/app/customer-stats";
import { OrderRow } from "@/demo/app/order-bits";
import { Avatar, EmptyState, Stat, toast } from "@/demo/ui";
import { formatNu } from "@/lib/money";
import { formatDate } from "@/lib/time";
import { formatBhutanPhone } from "@/lib/phone";
import { ButtonLink } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";

export default function CustomerPage() {
  return (
    <RequirePerm permission="customers.view">
      <Customer />
    </RequirePerm>
  );
}

function Customer() {
  const { id } = useParams<{ id: string }>();
  const { state, patchCustomer } = useDemo();
  const c = state.customers.find((x) => x.id === id);
  if (!c) return <EmptyState title="Customer not found" action={<ButtonLink href="/demo/app/customers">Back</ButtonLink>} />;
  const s = customerStats(state).get(c.id) ?? { orders: 0, spent: 0, balance: 0 };
  const orders = state.orders.filter((o) => o.customerId === c.id).sort((a, b) => b.requiredAt.localeCompare(a.requiredAt));
  const fav = new Map<string, number>();
  orders.forEach((o) => o.items.forEach((i) => fav.set(i.name, (fav.get(i.name) ?? 0) + i.qty)));
  const favourites = [...fav.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);

  return (
    <div>
      <Link href="/demo/app/customers" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Customers
      </Link>
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <Avatar name={c.name} className="size-14 text-base" />
        <div className="flex-1">
          <h1 className="text-2xl font-semibold tracking-tight">{c.name}</h1>
          <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1.5 text-brand hover:underline">
            <Phone className="size-4" /> {formatBhutanPhone(c.phone)}
          </a>
          <p className="text-sm text-muted">Customer since {formatDate(new Date(c.createdAt))}</p>
        </div>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Orders" value={s.orders} />
        <Stat label="Total spent" value={formatNu(s.spent)} />
        <Stat label="Average order" value={formatNu(s.orders ? Math.round(s.spent / s.orders) : 0)} />
        <Stat label="Balance owed" value={formatNu(s.balance)} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <section>
          <h2 className="mb-3 font-semibold">Order history</h2>
          <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {orders.map((o) => (
              <OrderRow key={o.id} order={o} showAdvance={false} />
            ))}
          </div>
        </section>
        <aside className="space-y-4">
          <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
            <Field id="c-pref" label="Preferences">
              <Input id="c-pref" defaultValue={c.preferences} onBlur={(e) => e.target.value !== c.preferences && (patchCustomer(c.id, { preferences: e.target.value }), toast("Saved"))} placeholder="e.g. Eggless, less sugar" />
            </Field>
            <Field id="c-notes" label="Internal notes">
              <Textarea id="c-notes" defaultValue={c.notes} onBlur={(e) => e.target.value !== c.notes && (patchCustomer(c.id, { notes: e.target.value }), toast("Notes saved"))} placeholder="Only staff can see this" />
            </Field>
          </section>
          {favourites.length ? (
            <section className="rounded-2xl border border-line bg-surface p-5">
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">Favourites</h2>
              <ul className="space-y-1 text-sm">
                {favourites.map(([n, q]) => (
                  <li key={n} className="flex justify-between">
                    <span>{n}</span>
                    <span className="text-muted">×{q}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
