"use client";

import { useState } from "react";
import { ShieldCheck, Wallet } from "lucide-react";
import { useDemo } from "@/demo/store";
import { RequirePerm } from "@/demo/app/nav";
import { PaymentItem } from "@/demo/app/payment-bits";
import { isActiveOrder, paymentSummary } from "@/demo/logic";
import { EmptyState, PageHeader, Segmented, Stat } from "@/demo/ui";
import { OrderRow } from "@/demo/app/order-bits";
import { formatNu } from "@/lib/money";
import { bhutanDateKey, bhutanDayRange } from "@/lib/time";

type Tab = "verify" | "balances" | "history";

export default function PaymentsPage() {
  return (
    <RequirePerm permission="payments.verify">
      <Payments />
    </RequirePerm>
  );
}

function Payments() {
  const { state } = useDemo();
  const [tab, setTab] = useState<Tab>("verify");
  const byId = new Map(state.orders.map((o) => [o.id, o]));
  const toVerify = state.payments.filter((p) => p.status === "submitted").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const { start } = bhutanDayRange(bhutanDateKey(new Date()));
  const today = state.payments.filter((p) => p.status === "verified" && p.verifiedAt && new Date(p.verifiedAt) >= start);
  const sum = (ps: typeof today, m?: string) => ps.filter((p) => !m || p.method === m).reduce((s, p) => s + (p.kind === "refund" ? -p.amount : p.amount), 0);
  const withBalance = state.orders
    .filter((o) => isActiveOrder(o) && o.total > 0)
    .map((o) => ({ o, s: paymentSummary(o, state.payments) }))
    .filter((x) => x.s.balance > 0)
    .sort((a, b) => a.o.requiredAt.localeCompare(b.o.requiredAt));
  const history = state.payments
    .filter((p) => p.status !== "submitted")
    .sort((a, b) => (b.verifiedAt ?? b.createdAt).localeCompare(a.verifiedAt ?? a.createdAt))
    .slice(0, 50);

  return (
    <div>
      <PageHeader title="Payments" description="Check each JR number in your bank app before verifying. Orders are only marked paid after you verify." />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="To verify" value={toVerify.length} sub={formatNu(toVerify.reduce((s, p) => s + p.amount, 0))} />
        <Stat label="Received today" value={formatNu(sum(today))} sub="Verified" />
        <Stat label="QR transfers today" value={formatNu(sum(today, "qr_transfer"))} />
        <Stat label="Cash today" value={formatNu(sum(today, "cash"))} />
      </div>

      <Segmented
        value={tab}
        onChange={setTab}
        className="mb-4"
        options={[
          { value: "verify", label: "To verify", count: toVerify.length },
          { value: "balances", label: "Balances due", count: withBalance.length },
          { value: "history", label: "History" },
        ]}
      />

      {tab === "verify" ? (
        toVerify.length ? (
          <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {toVerify.map((p) => (
              <PaymentItem key={p.id} payment={p} order={byId.get(p.orderId)} showOrder />
            ))}
          </div>
        ) : (
          <EmptyState icon={<ShieldCheck className="size-8" />} title="All payments verified" body="New JR numbers from customers will appear here." />
        )
      ) : tab === "balances" ? (
        withBalance.length ? (
          <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {withBalance.map(({ o, s }) => (
              <div key={o.id} className="flex items-center">
                <div className="flex-1">
                  <OrderRow order={o} showAdvance={false} />
                </div>
                <p className="hidden w-32 pr-4 text-right text-sm sm:block">
                  <span className="block text-xs text-muted">Balance</span>
                  <strong className="tabular-nums text-bad">{formatNu(s.balance)}</strong>
                </p>
              </div>
            ))}
          </div>
        ) : (
          <EmptyState icon={<Wallet className="size-8" />} title="No outstanding balances" />
        )
      ) : (
        <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {history.map((p) => (
            <PaymentItem key={p.id} payment={p} order={byId.get(p.orderId)} showOrder />
          ))}
        </div>
      )}
    </div>
  );
}
