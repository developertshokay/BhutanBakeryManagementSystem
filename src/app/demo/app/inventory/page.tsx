"use client";

import { useState } from "react";
import { AlertTriangle, Minus, Pencil, Phone, Plus, Truck } from "lucide-react";
import { useDemo, useNow } from "@/demo/store";
import { RequirePerm } from "@/demo/app/nav";
import { uid } from "@/demo/logic";
import { Modal, PageHeader, Segmented, Stat, Tag, toast } from "@/demo/ui";
import type { Ingredient, Supplier } from "@/demo/types";
import { formatNu, parseNu } from "@/lib/money";
import { formatDate, formatDateTime, bhutanDateKey, fromBhutanLocal } from "@/lib/time";
import { formatBhutanPhone, normalizeBhutanPhone } from "@/lib/phone";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/form";

type Tab = "stock" | "history" | "suppliers";

export default function InventoryPage() {
  return (
    <RequirePerm permission="products.manage">
      <Inventory />
    </RequirePerm>
  );
}

function Inventory() {
  const { state } = useDemo();
  const now = useNow();
  const [tab, setTab] = useState<Tab>("stock");
  const [filter, setFilter] = useState<"all" | "low" | "expiring">("all");
  const [adding, setAdding] = useState<Ingredient | null>(null);
  const [using, setUsing] = useState<Ingredient | null>(null);
  const [editing, setEditing] = useState<Ingredient | null>(null);
  const [supplier, setSupplier] = useState<Supplier | null>(null);

  const soon = now + 4 * 86_400_000;
  const isLow = (i: Ingredient) => i.stock <= i.lowAt;
  const isExpiring = (i: Ingredient) => !!i.expiry && new Date(i.expiry).getTime() <= soon;
  const value = state.ingredients.reduce((s, i) => s + i.stock * i.costPerUnit, 0);
  const monthUsage = state.stockMoves.filter((m) => m.type !== "purchase" && now - new Date(m.at).getTime() < 30 * 86_400_000);
  const shown = state.ingredients.filter((i) => filter === "all" || (filter === "low" ? isLow(i) : isExpiring(i)));

  return (
    <div>
      <PageHeader
        title="Inventory"
        description="Ingredients are deducted automatically when orders are completed, using each product's recipe."
        actions={
          <>
            <Button variant="secondary" onClick={() => setSupplier({ id: uid("sup"), name: "", phone: "", supplies: "" })}>
              <Truck className="size-4" /> New supplier
            </Button>
            <Button onClick={() => setEditing({ id: uid("i"), name: "", unit: "kg", stock: 0, lowAt: 1, costPerUnit: 0 })}>
              <Plus className="size-4" /> New ingredient
            </Button>
          </>
        }
      />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Ingredients" value={state.ingredients.length} />
        <Stat label="Low on stock" value={state.ingredients.filter(isLow).length} icon={<AlertTriangle className="size-4 text-warn" />} />
        <Stat label="Expiring in 4 days" value={state.ingredients.filter(isExpiring).length} />
        <Stat label="Stock value" value={formatNu(Math.round(value))} sub={`${monthUsage.length} usage entries in 30 days`} />
      </div>

      <Segmented
        value={tab}
        onChange={setTab}
        className="mb-4"
        options={[
          { value: "stock", label: "Stock" },
          { value: "history", label: "Stock history" },
          { value: "suppliers", label: "Suppliers", count: state.suppliers.length },
        ]}
      />

      {tab === "stock" ? (
        <>
          <div className="mb-3 flex gap-2">
            {(
              [
                ["all", "All"],
                ["low", "Low stock"],
                ["expiring", "Expiring soon"],
              ] as const
            ).map(([v, l]) => (
              <button key={v} onClick={() => setFilter(v)} className={cn("rounded-full border px-3 py-1 text-sm", filter === v ? "border-ink bg-ink text-white" : "border-line bg-surface")}>
                {l}
              </button>
            ))}
          </div>
          <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-line text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Ingredient</th>
                  <th className="px-4 py-3 font-medium">In stock</th>
                  <th className="px-4 py-3 font-medium">Unit cost</th>
                  <th className="px-4 py-3 font-medium">Expiry</th>
                  <th className="px-4 py-3 font-medium">Supplier</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {shown.map((i) => {
                  const pct = Math.min(100, (i.stock / (i.lowAt * 3)) * 100);
                  return (
                    <tr key={i.id} className={isLow(i) ? "bg-red-50/40" : ""}>
                      <td className="px-4 py-3">
                        <p className="font-medium">{i.name}</p>
                        {isLow(i) ? <Tag tone="bad">Low · alert at {i.lowAt} {i.unit}</Tag> : null}
                      </td>
                      <td className="px-4 py-3">
                        <p className="tabular-nums">
                          <strong>{i.stock}</strong> {i.unit}
                        </p>
                        <div className="mt-1 h-1.5 w-28 overflow-hidden rounded-full bg-stone-200">
                          <div className={cn("h-full rounded-full", isLow(i) ? "bg-bad" : pct < 60 ? "bg-amber-500" : "bg-ok")} style={{ width: `${pct}%` }} />
                        </div>
                      </td>
                      <td className="px-4 py-3 tabular-nums">
                        {formatNu(i.costPerUnit)} / {i.unit}
                      </td>
                      <td className="px-4 py-3">
                        {i.expiry ? <span className={isExpiring(i) ? "font-medium text-bad" : ""}>{formatDate(new Date(i.expiry))}</span> : <span className="text-muted">—</span>}
                      </td>
                      <td className="px-4 py-3 text-muted">{state.suppliers.find((s) => s.id === i.supplierId)?.name ?? "—"}</td>
                      <td className="px-4 py-3">
                        <div className="flex justify-end gap-1">
                          <Button size="sm" variant="secondary" onClick={() => setUsing(i)} aria-label={`Use ${i.name}`}>
                            <Minus className="size-4" />
                          </Button>
                          <Button size="sm" onClick={() => setAdding(i)}>
                            <Plus className="size-4" /> Stock
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => setEditing(i)} aria-label={`Edit ${i.name}`}>
                            <Pencil className="size-4" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      ) : tab === "history" ? (
        <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
          {[...state.stockMoves]
            .sort((a, b) => b.at.localeCompare(a.at))
            .slice(0, 60)
            .map((m) => {
              const ing = state.ingredients.find((i) => i.id === m.ingredientId);
              return (
                <div key={m.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                  <Tag tone={m.type === "purchase" ? "ok" : m.type === "waste" ? "bad" : "neutral"}>{m.type}</Tag>
                  <span className="flex-1">
                    {ing?.name} <span className="text-muted">· {m.note}</span>
                  </span>
                  <span className={cn("tabular-nums font-medium", m.qty > 0 ? "text-ok" : "")}>
                    {m.qty > 0 ? "+" : ""}
                    {m.qty} {ing?.unit}
                  </span>
                  {m.cost ? <span className="w-24 text-right tabular-nums text-muted">{formatNu(m.cost)}</span> : <span className="w-24" />}
                  <span className="hidden w-44 text-right text-xs text-muted sm:block">{formatDateTime(new Date(m.at))}</span>
                </div>
              );
            })}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {state.suppliers.map((s) => (
            <div key={s.id} className="rounded-2xl border border-line bg-surface p-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{s.name}</p>
                  <p className="text-sm text-muted">{s.supplies}</p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => setSupplier(s)} aria-label="Edit supplier">
                  <Pencil className="size-4" />
                </Button>
              </div>
              <a href={`tel:${s.phone}`} className="mt-2 inline-flex items-center gap-1.5 text-sm text-brand hover:underline">
                <Phone className="size-4" /> {formatBhutanPhone(s.phone)}
              </a>
              <p className="mt-2 text-xs text-muted">Supplies: {state.ingredients.filter((i) => i.supplierId === s.id).map((i) => i.name).join(", ") || "—"}</p>
            </div>
          ))}
        </div>
      )}

      {adding ? <AddStock ing={adding} onClose={() => setAdding(null)} /> : null}
      {using ? <UseStock ing={using} onClose={() => setUsing(null)} /> : null}
      {editing ? <EditIngredient ing={editing} onClose={() => setEditing(null)} /> : null}
      {supplier ? <EditSupplier s={supplier} onClose={() => setSupplier(null)} /> : null}
    </div>
  );
}

function AddStock({ ing, onClose }: { ing: Ingredient; onClose: () => void }) {
  const { addStock } = useDemo();
  const [qty, setQty] = useState("");
  const [cost, setCost] = useState("");
  const [expiry, setExpiry] = useState("");
  const [note, setNote] = useState("");
  return (
    <Modal
      open
      onClose={onClose}
      title={`Add stock · ${ing.name}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            disabled={!Number(qty)}
            onClick={() => {
              addStock(ing.id, { qty: Number(qty), cost: parseNu(cost || "0") ?? 0, expiry: expiry ? fromBhutanLocal(expiry, "12:00").toISOString() : undefined, note });
              toast(`Added ${qty} ${ing.unit} of ${ing.name}`);
              onClose();
            }}
          >
            Add stock
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field id="as-qty" label={`Quantity (${ing.unit})`}>
          <Input id="as-qty" type="number" min="0" step="0.1" value={qty} onChange={(e) => setQty(e.target.value)} autoFocus />
        </Field>
        <Field id="as-cost" label="Total cost (Nu.)">
          <Input id="as-cost" inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} />
        </Field>
        <Field id="as-exp" label="Expiry date (optional)">
          <Input id="as-exp" type="date" min={bhutanDateKey(new Date())} value={expiry} onChange={(e) => setExpiry(e.target.value)} />
        </Field>
        <Field id="as-note" label="Note">
          <Input id="as-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Invoice #1234" />
        </Field>
      </div>
    </Modal>
  );
}

function UseStock({ ing, onClose }: { ing: Ingredient; onClose: () => void }) {
  const { consumeStock } = useDemo();
  const [qty, setQty] = useState("");
  const [type, setType] = useState<"usage" | "waste" | "adjust">("usage");
  const [note, setNote] = useState("");
  return (
    <Modal
      open
      onClose={onClose}
      title={`Record usage · ${ing.name}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            disabled={!Number(qty)}
            onClick={() => {
              consumeStock(ing.id, { qty: Number(qty), type, note: note || (type === "waste" ? "Wasted" : "Manual usage") });
              toast("Stock updated");
              onClose();
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Field id="us-qty" label={`Quantity (${ing.unit})`} hint={`${ing.stock} ${ing.unit} in stock`}>
          <Input id="us-qty" type="number" min="0" step="0.1" value={qty} onChange={(e) => setQty(e.target.value)} autoFocus />
        </Field>
        <Field id="us-type" label="Type">
          <Select id="us-type" value={type} onChange={(e) => setType(e.target.value as typeof type)}>
            <option value="usage">Used in production</option>
            <option value="waste">Wasted / expired</option>
            <option value="adjust">Stock count correction</option>
          </Select>
        </Field>
      </div>
      <div className="mt-3">
        <Field id="us-note" label="Note">
          <Input id="us-note" value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
      </div>
    </Modal>
  );
}

function EditIngredient({ ing, onClose }: { ing: Ingredient; onClose: () => void }) {
  const { state, saveIngredient } = useDemo();
  const [d, setD] = useState({ ...ing, cost: (ing.costPerUnit / 100).toString() });
  return (
    <Modal
      open
      onClose={onClose}
      title={ing.name ? `Edit ${ing.name}` : "New ingredient"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            disabled={!d.name.trim()}
            onClick={() => {
              const { cost, ...rest } = d;
              saveIngredient({ ...rest, name: d.name.trim(), costPerUnit: parseNu(cost) ?? 0 });
              toast("Ingredient saved");
              onClose();
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <Field id="ei-name" label="Name">
            <Input id="ei-name" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
          </Field>
        </div>
        <Field id="ei-unit" label="Unit">
          <Select id="ei-unit" value={d.unit} onChange={(e) => setD({ ...d, unit: e.target.value })}>
            {["kg", "g", "L", "ml", "pcs", "tin", "packet", "tray"].map((u) => (
              <option key={u}>{u}</option>
            ))}
          </Select>
        </Field>
        <Field id="ei-low" label="Low-stock alert at">
          <Input id="ei-low" type="number" min="0" step="0.1" value={d.lowAt} onChange={(e) => setD({ ...d, lowAt: Number(e.target.value) })} />
        </Field>
        <Field id="ei-cost" label="Cost per unit (Nu.)">
          <Input id="ei-cost" inputMode="decimal" value={d.cost} onChange={(e) => setD({ ...d, cost: e.target.value })} />
        </Field>
        <Field id="ei-sup" label="Supplier">
          <Select id="ei-sup" value={d.supplierId ?? ""} onChange={(e) => setD({ ...d, supplierId: e.target.value || undefined })}>
            <option value="">—</option>
            {state.suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </Field>
      </div>
    </Modal>
  );
}

function EditSupplier({ s, onClose }: { s: Supplier; onClose: () => void }) {
  const { saveSupplier } = useDemo();
  const [d, setD] = useState({ ...s, phone: s.phone.replace("+975", "") });
  return (
    <Modal
      open
      onClose={onClose}
      title={s.name ? `Edit ${s.name}` : "New supplier"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            disabled={!d.name.trim()}
            onClick={() => {
              saveSupplier({ ...d, phone: normalizeBhutanPhone(d.phone) ?? d.phone });
              toast("Supplier saved");
              onClose();
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field id="sp-name" label="Name">
          <Input id="sp-name" value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} />
        </Field>
        <Field id="sp-phone" label="Phone">
          <Input id="sp-phone" type="tel" value={d.phone} onChange={(e) => setD({ ...d, phone: e.target.value })} />
        </Field>
        <Field id="sp-sup" label="What they supply">
          <Input id="sp-sup" value={d.supplies} onChange={(e) => setD({ ...d, supplies: e.target.value })} />
        </Field>
      </div>
    </Modal>
  );
}
