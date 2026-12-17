"use client";

import Link from "@/demo/nav-shim";
import { useState } from "react";
import { ExternalLink, Plus, QrCode, Trash2, X } from "lucide-react";
import { useDemo, useNow } from "@/demo/store";
import { RequirePerm } from "@/demo/app/nav";
import { uid } from "@/demo/logic";
import { WEEK_ORDER, WEEKDAY_LABELS } from "@/demo/hours";
import { FakeQr, ImagePicker, Modal, PageHeader, Segmented, Tag, Toggle, toast } from "@/demo/ui";
import type { BakerySettings, QrCode as Qr } from "@/demo/types";
import { DZONGKHAGS } from "@/lib/constants";
import { formatNu, parseNu, toNuInput } from "@/lib/money";
import { formatDate } from "@/lib/time";
import { normalizeBhutanPhone, formatBhutanPhone } from "@/lib/phone";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";

type Tab = "profile" | "hours" | "ordering" | "payments" | "branches" | "plan";
const SWATCHES = ["#a1520f", "#9d174d", "#7c2d12", "#166534", "#1e40af", "#6d28d9", "#0f766e", "#b45309"];

export default function SettingsPage() {
  return (
    <RequirePerm permission="bakery.settings">
      <Settings />
    </RequirePerm>
  );
}

function Settings() {
  const [tab, setTab] = useState<Tab>("profile");
  return (
    <div>
      <PageHeader
        title="Settings"
        description="How your bakery appears to customers and how ordering works."
        actions={
          <Link href="/demo/shop" className="inline-flex items-center gap-1.5 text-sm text-brand hover:underline">
            View ordering page <ExternalLink className="size-4" />
          </Link>
        }
      />
      <Segmented
        value={tab}
        onChange={setTab}
        className="mb-6"
        options={[
          { value: "profile", label: "Profile & branding" },
          { value: "hours", label: "Opening hours" },
          { value: "ordering", label: "Ordering" },
          { value: "payments", label: "Payment QR codes" },
          { value: "branches", label: "Branches" },
          { value: "plan", label: "Subscription" },
        ]}
      />
      {tab === "profile" ? <Profile /> : tab === "hours" ? <Hours /> : tab === "ordering" ? <Ordering /> : tab === "payments" ? <Payments /> : tab === "branches" ? <Branches /> : <Plan />}
    </div>
  );
}

function useDraft() {
  const { state, saveSettings } = useDemo();
  const [d, setD] = useState<BakerySettings>(state.settings);
  const set = (p: Partial<BakerySettings>) => setD((x) => ({ ...x, ...p }));
  const save = (patch: Partial<BakerySettings> = d) => {
    saveSettings(patch);
    toast("Settings saved");
  };
  return { d, set, save };
}

function Card({ children, title }: { children: React.ReactNode; title?: string }) {
  return (
    <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
      {title ? <h2 className="font-semibold">{title}</h2> : null}
      {children}
    </section>
  );
}

function Profile() {
  const { d, set, save } = useDraft();
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
      <div className="space-y-6">
        <Card title="Bakery details">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field id="s-name" label="Bakery name">
              <Input id="s-name" value={d.name} onChange={(e) => set({ name: e.target.value })} />
            </Field>
            <Field id="s-slug" label="Ordering page address" hint="Contact support to change this.">
              <Input id="s-slug" value={`yourplatform.bt/${d.slug}`} disabled />
            </Field>
          </div>
          <Field id="s-tag" label="Tagline">
            <Input id="s-tag" value={d.tagline} onChange={(e) => set({ tagline: e.target.value })} />
          </Field>
          <Field id="s-about" label="About">
            <Textarea id="s-about" value={d.about} onChange={(e) => set({ about: e.target.value })} />
          </Field>
        </Card>
        <Card title="Contact & location">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field id="s-phone" label="Phone">
              <Input id="s-phone" value={formatBhutanPhone(d.phone)} onChange={(e) => set({ phone: normalizeBhutanPhone(e.target.value) ?? e.target.value })} />
            </Field>
            <Field id="s-wa" label="WhatsApp">
              <Input id="s-wa" value={formatBhutanPhone(d.whatsapp)} onChange={(e) => set({ whatsapp: normalizeBhutanPhone(e.target.value) ?? e.target.value })} />
            </Field>
            <Field id="s-email" label="Email">
              <Input id="s-email" type="email" value={d.email} onChange={(e) => set({ email: e.target.value })} />
            </Field>
            <Field id="s-dz" label="Dzongkhag">
              <Select id="s-dz" value={d.dzongkhag} onChange={(e) => set({ dzongkhag: e.target.value })}>
                {DZONGKHAGS.map((z) => (
                  <option key={z}>{z}</option>
                ))}
              </Select>
            </Field>
          </div>
          <Field id="s-addr" label="Address">
            <Textarea id="s-addr" value={d.address} onChange={(e) => set({ address: e.target.value })} />
          </Field>
        </Card>
        <div className="flex justify-end">
          <Button onClick={() => save()}>Save changes</Button>
        </div>
      </div>

      <Card title="Branding">
        <div>
          <p className="mb-2 text-sm font-medium">Logo</p>
          <div className="flex items-center gap-3">
            {d.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={d.logo} alt="Logo" className="size-16 rounded-2xl object-cover" />
            ) : (
              <span className="grid size-16 place-items-center rounded-2xl text-2xl font-semibold text-white" style={{ background: d.brandColor }}>
                {d.name[0]}
              </span>
            )}
            <ImagePicker onPick={(logo) => set({ logo })} label="Upload" className="h-16 flex-1" />
          </div>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium">Brand colour</p>
          <div className="flex flex-wrap gap-2">
            {SWATCHES.map((c) => (
              <button
                key={c}
                onClick={() => set({ brandColor: c })}
                className={`size-9 rounded-full ring-offset-2 ${d.brandColor === c ? "ring-2 ring-ink" : ""}`}
                style={{ background: c }}
                aria-label={`Colour ${c}`}
              />
            ))}
          </div>
        </div>
        <div className="overflow-hidden rounded-2xl border border-line">
          <div className="px-4 py-5 text-white" style={{ background: d.brandColor }}>
            <p className="font-semibold">{d.name}</p>
            <p className="text-sm text-white/80">{d.tagline}</p>
          </div>
          <p className="px-4 py-2 text-xs text-muted">Preview of your ordering page header</p>
        </div>
      </Card>
    </div>
  );
}

function Hours() {
  const { d, set, save } = useDraft();
  return (
    <Card title="Opening hours (Bhutan time)">
      <div className="divide-y divide-line">
        {WEEK_ORDER.map((day) => {
          const h = d.hours[day];
          const upd = (p: Partial<typeof h>) => set({ hours: { ...d.hours, [day]: { ...h, ...p } } });
          return (
            <div key={day} className="flex flex-wrap items-center gap-3 py-3">
              <span className="w-28 font-medium">{WEEKDAY_LABELS[day]}</span>
              <Toggle checked={!h.closed} onChange={(v) => upd({ closed: !v })} label={`Open on ${WEEKDAY_LABELS[day]}`} />
              {h.closed ? (
                <span className="text-sm text-muted">Closed</span>
              ) : (
                <span className="flex items-center gap-2">
                  <Input type="time" value={h.open} onChange={(e) => upd({ open: e.target.value })} className="h-10 w-32" aria-label="Opens" />
                  <span className="text-muted">to</span>
                  <Input type="time" value={h.close} onChange={(e) => upd({ close: e.target.value })} className="h-10 w-32" aria-label="Closes" />
                </span>
              )}
            </div>
          );
        })}
      </div>
      <div className="flex justify-end">
        <Button onClick={() => save({ hours: d.hours })}>Save hours</Button>
      </div>
    </Card>
  );
}

function Ordering() {
  const { d, set, save } = useDraft();
  const [fee, setFee] = useState(toNuInput(d.deliveryFee));
  const row = (label: string, hint: string, control: React.ReactNode) => (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-canvas px-4 py-3">
      <div>
        <p className="font-medium">{label}</p>
        <p className="text-sm text-muted">{hint}</p>
      </div>
      {control}
    </div>
  );
  return (
    <div className="max-w-3xl space-y-6">
      <Card title="Pickup & delivery">
        {row("Pickup", "Customers collect from your shop.", <Toggle checked={d.pickup} onChange={(v) => set({ pickup: v })} label="Pickup" />)}
        {row("Delivery", "You deliver to the customer.", <Toggle checked={d.delivery} onChange={(v) => set({ delivery: v })} label="Delivery" />)}
        {d.delivery ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field id="o-fee" label="Delivery fee (Nu.)">
              <Input id="o-fee" inputMode="decimal" value={fee} onChange={(e) => setFee(e.target.value)} />
            </Field>
            <Field id="o-area" label="Delivery area">
              <Input id="o-area" value={d.deliveryArea} onChange={(e) => set({ deliveryArea: e.target.value })} />
            </Field>
          </div>
        ) : null}
      </Card>
      <Card title="Order timing">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field id="o-lead" label="Minimum notice for regular orders (hours)">
            <Input id="o-lead" type="number" min="0" value={d.minLeadHours} onChange={(e) => set({ minLeadHours: Number(e.target.value) })} />
          </Field>
          <Field id="o-cake" label="Minimum notice for custom cakes (days)">
            <Input id="o-cake" type="number" min="0" value={d.cakeLeadDays} onChange={(e) => set({ cakeLeadDays: Number(e.target.value) })} />
          </Field>
        </div>
        {row("Accept custom cake requests", "Show the custom cake form on your ordering page.", <Toggle checked={d.acceptsCustomCakes} onChange={(v) => set({ acceptsCustomCakes: v })} label="Custom cakes" />)}
      </Card>
      <div className="flex justify-end">
        <Button onClick={() => save({ ...d, deliveryFee: parseNu(fee) ?? d.deliveryFee })}>Save</Button>
      </div>
    </div>
  );
}

function Payments() {
  const { state, saveQr, removeQr } = useDemo();
  const [editing, setEditing] = useState<Qr | null>(null);
  return (
    <div className="max-w-3xl space-y-4">
      <p className="text-sm text-muted">
        Upload the QR code from your bank app (mBoB, mPAY, BNB, DK Bank…). Customers scan it to pay and then enter their JR number. You verify every payment
        yourself, so no payment gateway is needed.
      </p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {state.qrCodes.map((q) => (
          <div key={q.id} className="flex gap-4 rounded-2xl border border-line bg-surface p-4">
            <div className="w-28 shrink-0 rounded-xl border border-line p-1.5">
              {q.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={q.image} alt={q.label} className="w-full" />
              ) : (
                <FakeQr seed={q.id} className="w-full" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{q.label}</p>
              <p className="text-sm text-muted">{q.accountName}</p>
              <p className="font-mono text-sm text-muted">{q.accountNo}</p>
              <div className="mt-3 flex items-center gap-2">
                <Toggle checked={q.active} onChange={(v) => saveQr({ ...q, active: v })} label={`${q.label} shown to customers`} />
                <span className="text-sm">{q.active ? "Shown" : "Hidden"}</span>
              </div>
              <div className="mt-2 flex gap-1">
                <Button size="sm" variant="ghost" onClick={() => setEditing(q)}>Edit</Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-bad"
                  onClick={() => {
                    removeQr(q.id);
                    toast("QR code removed");
                  }}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            </div>
          </div>
        ))}
        <button
          onClick={() => setEditing({ id: uid("qr"), label: "", accountName: "", accountNo: "", active: true })}
          className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line text-muted hover:border-brand hover:text-brand"
        >
          <QrCode className="size-8" />
          <span className="flex items-center gap-1 font-medium">
            <Plus className="size-4" /> Add a QR code
          </span>
        </button>
      </div>
      {editing ? <QrForm qr={editing} onClose={() => setEditing(null)} /> : null}
    </div>
  );
}

function QrForm({ qr, onClose }: { qr: Qr; onClose: () => void }) {
  const { saveQr } = useDemo();
  const [d, setD] = useState(qr);
  return (
    <Modal
      open
      onClose={onClose}
      title={qr.label ? `Edit ${qr.label}` : "Add payment QR code"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            disabled={!d.label.trim()}
            onClick={() => {
              saveQr(d);
              toast("QR code saved");
              onClose();
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-4">
          <div className="w-28 shrink-0 rounded-xl border border-line p-1.5">
            {d.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={d.image} alt="QR" className="w-full" />
            ) : (
              <FakeQr seed={d.id} className="w-full opacity-30" />
            )}
          </div>
          <div className="flex-1 space-y-2">
            <ImagePicker onPick={(image) => setD({ ...d, image })} label="Upload QR image" className="h-16 w-full" />
            {d.image ? (
              <button onClick={() => setD({ ...d, image: undefined })} className="flex items-center gap-1 text-xs text-muted hover:text-bad">
                <X className="size-3" /> Remove image
              </button>
            ) : null}
          </div>
        </div>
        <Field id="q-label" label="Bank / app">
          <Select id="q-label" value={d.label} onChange={(e) => setD({ ...d, label: e.target.value })}>
            <option value="">Choose…</option>
            {["Bank of Bhutan (mBoB)", "Bhutan National Bank (mPAY)", "Druk PNB (DrukPay)", "Tashi Bank (TPay)", "BDBL (ePay)", "DK Bank (DK)"].map((b) => (
              <option key={b}>{b}</option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field id="q-name" label="Account name">
            <Input id="q-name" value={d.accountName} onChange={(e) => setD({ ...d, accountName: e.target.value })} />
          </Field>
          <Field id="q-no" label="Account number">
            <Input id="q-no" value={d.accountNo} onChange={(e) => setD({ ...d, accountNo: e.target.value })} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

function Branches() {
  const { state } = useDemo();
  return (
    <div className="max-w-3xl space-y-3">
      {state.branches.map((b, i) => (
        <div key={b.id} className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-4">
          <div className="flex-1">
            <p className="flex items-center gap-2 font-semibold">
              {b.name} {i === 0 ? <Tag tone="brand">Main</Tag> : null}
            </p>
            <p className="text-sm text-muted">{b.address}</p>
          </div>
          <p className="text-sm text-muted">{state.staff.filter((s) => s.branchId === b.id).length} staff</p>
        </div>
      ))}
      <p className="text-sm text-muted">More branches are available on the Pro plan.</p>
    </div>
  );
}

function Plan() {
  const { state } = useDemo();
  const now = useNow();
  const me = state.platform.bakeries[0];
  const plan = state.platform.plans.find((p) => p.id === me.planId)!;
  const invoices = state.platform.invoices.filter((i) => i.bakeryId === me.id);
  const daysLeft = Math.ceil((new Date(me.expiresAt).getTime() - now) / 86_400_000);
  return (
    <div className="grid grid-cols-1 max-w-4xl gap-6 lg:grid-cols-2">
      <Card>
        <p className="text-sm text-muted">Current plan</p>
        <p className="text-2xl font-semibold">{plan.name}</p>
        <p className="text-muted">{formatNu(plan.priceMonthly)} / month</p>
        <ul className="space-y-1 text-sm">
          {plan.features.map((f) => (
            <li key={f}>✓ {f}</li>
          ))}
        </ul>
        <p className={`rounded-xl px-3 py-2 text-sm ${daysLeft <= 7 ? "bg-warn-soft text-amber-900" : "bg-canvas"}`}>
          Renews on <strong>{formatDate(new Date(me.expiresAt))}</strong> ({daysLeft} days). Pay by QR and send us the JR number.
        </p>
      </Card>
      <Card title="Billing history">
        <ul className="divide-y divide-line text-sm">
          {invoices.map((i) => (
            <li key={i.id} className="flex items-center justify-between py-2">
              <span>{formatDate(new Date(i.issuedAt))}</span>
              <span className="tabular-nums">{formatNu(i.amount)}</span>
              <Tag tone={i.status === "paid" ? "ok" : i.status === "due" ? "warn" : "bad"}>{i.status}</Tag>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
