"use client";

import { useState } from "react";
import { useDemo, useNow } from "@/demo/store";
import { Modal, PageHeader, Segmented, Stat, Tag, toast } from "@/demo/ui";
import type { PlatformBakery } from "@/demo/types";
import { formatNu } from "@/lib/money";
import { formatDate } from "@/lib/time";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";

type Tab = "renewals" | "invoices" | "plans";

export default function Subscriptions() {
  const { state, markInvoicePaid } = useDemo();
  const now = useNow();
  const [tab, setTab] = useState<Tab>("renewals");
  const [paying, setPaying] = useState<PlatformBakery | null>(null);
  const { bakeries, plans, invoices } = state.platform;
  const plan = (id: string) => plans.find((p) => p.id === id)!;
  const live = bakeries.filter((b) => b.status !== "deactivated").sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
  const days = (iso: string) => Math.ceil((new Date(iso).getTime() - now) / 86_400_000);
  const unpaid = invoices.filter((i) => i.status !== "paid");
  const collected30 = invoices.filter((i) => i.status === "paid" && i.paidAt && now - new Date(i.paidAt).getTime() < 30 * 86_400_000).reduce((s, i) => s + i.amount, 0);

  return (
    <div>
      <PageHeader title="Subscriptions & billing" description="Bakeries pay by QR transfer. Record the JR number here to extend their subscription." />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Collected (30 days)" value={formatNu(collected30)} />
        <Stat label="Unpaid invoices" value={unpaid.length} sub={formatNu(unpaid.reduce((s, i) => s + i.amount, 0))} />
        <Stat label="Expiring in 14 days" value={live.filter((b) => days(b.expiresAt) >= 0 && days(b.expiresAt) <= 14).length} />
        <Stat label="Overdue" value={live.filter((b) => days(b.expiresAt) < 0).length} />
      </div>
      <Segmented
        value={tab}
        onChange={setTab}
        className="mb-4"
        options={[
          { value: "renewals", label: "Renewals" },
          { value: "invoices", label: "Invoices", count: unpaid.length },
          { value: "plans", label: "Plans" },
        ]}
      />

      {tab === "renewals" ? (
        <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {live.map((b) => {
            const d = days(b.expiresAt);
            return (
              <div key={b.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{b.name}</p>
                  <p className="text-sm text-muted">
                    {plan(b.planId).name} · {formatNu(plan(b.planId).priceMonthly)}/month
                  </p>
                </div>
                <div className="text-right text-sm">
                  <p>{formatDate(new Date(b.expiresAt))}</p>
                  {d < 0 ? <Tag tone="bad">{-d} days overdue</Tag> : d <= 14 ? <Tag tone="warn">{d} days left</Tag> : <span className="text-muted">{d} days left</span>}
                </div>
                <Button size="sm" variant="secondary" onClick={() => setPaying(b)}>
                  Record payment
                </Button>
              </div>
            );
          })}
        </div>
      ) : tab === "invoices" ? (
        <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-line text-muted">
              <tr>
                <th className="px-4 py-3 font-medium">Bakery</th>
                <th className="px-4 py-3 font-medium">Issued</th>
                <th className="px-4 py-3 font-medium">Plan</th>
                <th className="px-4 py-3 text-right font-medium">Amount</th>
                <th className="px-4 py-3 font-medium">JR number</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {[...invoices]
                .sort((a, b) => Number(a.status === "paid") - Number(b.status === "paid") || b.issuedAt.localeCompare(a.issuedAt))
                .slice(0, 40)
                .map((i) => (
                  <tr key={i.id}>
                    <td className="px-4 py-3">{bakeries.find((b) => b.id === i.bakeryId)?.name}</td>
                    <td className="px-4 py-3">{formatDate(new Date(i.issuedAt))}</td>
                    <td className="px-4 py-3">
                      {plan(i.planId).name} × {i.months}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{formatNu(i.amount)}</td>
                    <td className="px-4 py-3 font-mono text-xs">{i.ref ?? "—"}</td>
                    <td className="px-4 py-3">
                      {i.status === "paid" ? (
                        <Tag tone="ok">paid</Tag>
                      ) : (
                        <span className="flex items-center gap-2">
                          <Tag tone={i.status === "overdue" ? "bad" : "warn"}>{i.status}</Tag>
                          <button
                            className="text-xs text-brand hover:underline"
                            onClick={() => {
                              const ref = prompt("JR number for this payment?");
                              if (ref) {
                                markInvoicePaid(i.id, ref.toUpperCase());
                                toast("Invoice marked paid");
                              }
                            }}
                          >
                            Mark paid
                          </button>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {plans.map((p) => (
            <div key={p.id} className="rounded-2xl border border-line bg-surface p-5">
              <p className="text-lg font-semibold">{p.name}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums">
                {formatNu(p.priceMonthly)}
                <span className="text-sm font-normal text-muted"> /month</span>
              </p>
              <p className="mt-1 text-sm text-muted">
                Up to {p.branches} branch{p.branches > 1 ? "es" : ""} · {p.staff} staff
              </p>
              <ul className="mt-4 space-y-1.5 text-sm">
                {p.features.map((f) => (
                  <li key={f}>✓ {f}</li>
                ))}
              </ul>
              <p className="mt-4 text-sm text-muted">{bakeries.filter((b) => b.planId === p.id && b.status === "active").length} active bakeries</p>
            </div>
          ))}
        </div>
      )}

      {paying ? <PayModal b={paying} onClose={() => setPaying(null)} /> : null}
    </div>
  );
}

function PayModal({ b, onClose }: { b: PlatformBakery; onClose: () => void }) {
  const { state, recordSubscriptionPayment } = useDemo();
  const [months, setMonths] = useState(1);
  const [ref, setRef] = useState("");
  const p = state.platform.plans.find((x) => x.id === b.planId)!;
  return (
    <Modal
      open
      onClose={onClose}
      title={`Record payment · ${b.name}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            disabled={ref.trim().length < 5}
            onClick={() => {
              recordSubscriptionPayment(b.id, months, ref.trim().toUpperCase());
              toast(`Extended by ${months} month${months > 1 ? "s" : ""}`);
              onClose();
            }}
          >
            Confirm · {formatNu(p.priceMonthly * months)}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field id="pm-m" label="Months">
          <Select id="pm-m" value={months} onChange={(e) => setMonths(Number(e.target.value))}>
            {[1, 3, 6, 12].map((m) => (
              <option key={m} value={m}>
                {m} month{m > 1 ? "s" : ""}
              </option>
            ))}
          </Select>
        </Field>
        <Field id="pm-ref" label="JR number">
          <Input id="pm-ref" value={ref} onChange={(e) => setRef(e.target.value)} />
        </Field>
      </div>
      <p className="mt-3 text-sm text-muted">
        {b.status === "suspended" ? "The bakery will be reactivated automatically." : `New renewal date is calculated from ${formatDate(new Date(b.expiresAt))}.`}
      </p>
    </Modal>
  );
}
