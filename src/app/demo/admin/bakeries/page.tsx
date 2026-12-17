"use client";

import Link from "@/demo/nav-shim";
import { useState } from "react";
import { ExternalLink, Plus, Search } from "lucide-react";
import { useDemo, useNow } from "@/demo/store";
import { Modal, PageHeader, Segmented, Tag, toast } from "@/demo/ui";
import type { PlatformBakery } from "@/demo/types";
import { DZONGKHAGS } from "@/lib/constants";
import { formatNu } from "@/lib/money";
import { formatDate } from "@/lib/time";
import { formatBhutanPhone, normalizeBhutanPhone } from "@/lib/phone";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input, Select } from "@/components/ui/form";

type Status = PlatformBakery["status"];
const TONE: Record<Status, "warn" | "ok" | "bad" | "neutral"> = { pending: "warn", active: "ok", suspended: "bad", deactivated: "neutral" };
const NEXT: Record<Status, Status[]> = {
  pending: ["active", "deactivated"],
  active: ["suspended", "deactivated"],
  suspended: ["active", "deactivated"],
  deactivated: ["active"],
};
const VERB: Record<Status, string> = { pending: "Set pending", active: "Activate", suspended: "Suspend", deactivated: "Deactivate" };

export default function AdminBakeries() {
  const { state } = useDemo();
  const now = useNow();
  const [filter, setFilter] = useState<"all" | Status>("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<PlatformBakery | null>(null);
  const [adding, setAdding] = useState(false);
  const all = state.platform.bakeries;
  const term = q.trim().toLowerCase();
  const list = all.filter((b) => (filter === "all" || b.status === filter) && (!term || `${b.name} ${b.owner} ${b.dzongkhag}`.toLowerCase().includes(term)));
  const count = (s: Status) => all.filter((b) => b.status === s).length;

  return (
    <div>
      <PageHeader
        title="Bakeries"
        description="Activate new sign-ups, suspend for unpaid subscriptions, or register a bakery yourself."
        actions={
          <Button onClick={() => setAdding(true)}>
            <Plus className="size-4" /> Register bakery
          </Button>
        }
      />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "All", count: all.length },
            { value: "pending", label: "Pending", count: count("pending") },
            { value: "active", label: "Active", count: count("active") },
            { value: "suspended", label: "Suspended", count: count("suspended") },
            { value: "deactivated", label: "Deactivated", count: count("deactivated") },
          ]}
        />
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search bakery, owner, Dzongkhag" className="pl-9" />
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
        <table className="w-full min-w-[880px] text-left text-sm">
          <thead className="border-b border-line text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">Bakery</th>
              <th className="px-4 py-3 font-medium">Dzongkhag</th>
              <th className="px-4 py-3 font-medium">Owner</th>
              <th className="px-4 py-3 font-medium">Plan</th>
              <th className="px-4 py-3 text-right font-medium">Orders (30d)</th>
              <th className="px-4 py-3 font-medium">Renews</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {list.map((b) => {
              const days = Math.ceil((new Date(b.expiresAt).getTime() - now) / 86_400_000);
              return (
                <tr key={b.id} onClick={() => setOpen(b)} className="cursor-pointer hover:bg-canvas">
                  <td className="px-4 py-3">
                    <p className="font-medium">{b.name}</p>
                    <p className="text-xs text-muted">/{b.slug}</p>
                  </td>
                  <td className="px-4 py-3">{b.dzongkhag}</td>
                  <td className="px-4 py-3">
                    <p>{b.owner}</p>
                    <p className="text-xs text-muted">{formatBhutanPhone(b.phone)}</p>
                  </td>
                  <td className="px-4 py-3">{state.platform.plans.find((p) => p.id === b.planId)?.name}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{b.orders30d}</td>
                  <td className={`px-4 py-3 ${days < 0 ? "font-medium text-bad" : days <= 14 ? "text-warn" : ""}`}>
                    {formatDate(new Date(b.expiresAt))}
                    <span className="block text-xs text-muted">{days < 0 ? `${-days} days overdue` : `${days} days`}</span>
                  </td>
                  <td className="px-4 py-3">
                    <Tag tone={TONE[b.status]}>{b.status}</Tag>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {open ? <BakeryDetail id={open.id} onClose={() => setOpen(null)} /> : null}
      {adding ? <RegisterBakery onClose={() => setAdding(false)} /> : null}
    </div>
  );
}

function BakeryDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { state, setBakeryStatus, changePlan, live } = useDemo();
  const [confirm, setConfirm] = useState<Status | null>(null);
  const b = state.platform.bakeries.find((x) => x.id === id)!;
  return (
    <Modal open onClose={onClose} title={b.name} wide>
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2">
          <Tag tone={TONE[b.status]}>{b.status}</Tag>
          <span className="text-sm text-muted">
            Joined {formatDate(new Date(b.joinedAt))} · {b.dzongkhag}
          </span>
        </div>
        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          {[
            ["Orders (30d)", String(b.orders30d)],
            ["Value (30d)", formatNu(b.revenue30d)],
            ["Staff", String(b.staff)],
            ["Renews", formatDate(new Date(b.expiresAt))],
          ].map(([k, v]) => (
            <div key={k} className="rounded-xl bg-canvas p-3">
              <dt className="text-muted">{k}</dt>
              <dd className="font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <p className="text-sm text-muted">Owner</p>
            <p className="font-medium">{b.owner}</p>
            <p className="text-sm">{formatBhutanPhone(b.phone)}</p>
          </div>
          <Field id="plan" label="Plan">
            <Select
              id="plan"
              value={b.planId}
              onChange={(e) => {
                changePlan(b.id, e.target.value);
                toast("Plan changed");
              }}
            >
              {state.platform.plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {formatNu(p.priceMonthly)}/month
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-line pt-4">
          {NEXT[b.status].map((s) => (
            <Button key={s} variant={s === "active" ? "primary" : s === "deactivated" ? "danger" : "secondary"} onClick={() => setConfirm(s)}>
              {VERB[s]}
            </Button>
          ))}
          {live ? (
            b.status === "active" ? (
              <a href={`/${b.slug}`} target="_blank" rel="noreferrer" className="ml-auto inline-flex items-center gap-1 text-sm text-brand hover:underline">
                Open ordering page <ExternalLink className="size-4" />
              </a>
            ) : null
          ) : b.id === "pb-1" ? (
            <Link href="/demo/app" className="ml-auto inline-flex items-center gap-1 text-sm text-brand hover:underline">
              Open their dashboard <ExternalLink className="size-4" />
            </Link>
          ) : null}
        </div>
        {confirm ? (
          <div className="rounded-xl border border-line bg-canvas p-4">
            <p className="text-sm">
              {confirm === "suspended"
                ? "Customers won't be able to place orders. Staff can still log in to see why."
                : confirm === "deactivated"
                  ? "The bakery's page and dashboard will be switched off. Data is kept."
                  : "The ordering page goes live immediately."}
            </p>
            <div className="mt-3 flex gap-2">
              <Button
                size="sm"
                variant={confirm === "deactivated" ? "danger" : "primary"}
                onClick={() => {
                  setBakeryStatus(b.id, confirm);
                  toast(`${b.name}: ${confirm}`);
                  setConfirm(null);
                }}
              >
                Yes, {VERB[confirm].toLowerCase()}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setConfirm(null)}>
                Cancel
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

function RegisterBakery({ onClose }: { onClose: () => void }) {
  const { state, registerBakery, live } = useDemo();
  const [d, setD] = useState({ name: "", dzongkhag: "Thimphu", owner: "", phone: "", planId: "plan-standard" });
  const [err, setErr] = useState("");
  return (
    <Modal
      open
      onClose={onClose}
      title="Register a bakery"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            onClick={() => {
              const phone = normalizeBhutanPhone(d.phone);
              if (!d.name.trim() || !d.owner.trim()) return setErr("Enter the bakery and owner names");
              if (!phone) return setErr("Enter a valid Bhutan phone number");
              registerBakery({ ...d, phone });
              // Live: the server replies with the owner's temporary login details.
              if (!live) toast(`${d.name} registered and activated. Login details sent by SMS.`);
              onClose();
            }}
          >
            Register &amp; activate
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field id="rb-name" label="Bakery name">
          <Input id="rb-name" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field id="rb-dz" label="Dzongkhag">
            <Select id="rb-dz" value={d.dzongkhag} onChange={(e) => setD({ ...d, dzongkhag: e.target.value })}>
              {DZONGKHAGS.map((z) => (
                <option key={z}>{z}</option>
              ))}
            </Select>
          </Field>
          <Field id="rb-plan" label="Plan">
            <Select id="rb-plan" value={d.planId} onChange={(e) => setD({ ...d, planId: e.target.value })}>
              {state.platform.plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="rb-owner" label="Owner name">
            <Input id="rb-owner" value={d.owner} onChange={(e) => setD({ ...d, owner: e.target.value })} />
          </Field>
          <Field id="rb-phone" label="Owner phone">
            <Input id="rb-phone" type="tel" value={d.phone} onChange={(e) => setD({ ...d, phone: e.target.value })} />
          </Field>
        </div>
        {err ? <FormAlert>{err}</FormAlert> : null}
      </div>
    </Modal>
  );
}
