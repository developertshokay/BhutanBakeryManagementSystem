"use client";

import Link from "@/demo/nav-shim";
import { useState } from "react";
import { FolderPlus, Pencil, Plus, Search, Star } from "lucide-react";
import { useDemo } from "@/demo/store";
import { RequirePerm } from "@/demo/app/nav";
import { Modal, PageHeader, ProductThumb, Toggle, toast } from "@/demo/ui";
import { formatNu } from "@/lib/money";
import { cn } from "@/lib/cn";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";

export default function ProductsPage() {
  return (
    <RequirePerm permission="products.manage">
      <Products />
    </RequirePerm>
  );
}

function Products() {
  const { state, patchProduct, addCategory, renameCategory } = useDemo();
  const [q, setQ] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [catModal, setCatModal] = useState(false);
  const [newCat, setNewCat] = useState("");

  const term = q.trim().toLowerCase();
  const products = state.products.filter((p) => (showArchived ? p.archived : !p.archived) && (!term || p.name.toLowerCase().includes(term)));
  const soldOut = state.products.filter((p) => !p.archived && !p.available).length;

  return (
    <div>
      <PageHeader
        title="Menu"
        description="Products, prices and sizes shown on your ordering page."
        actions={
          <>
            <Button variant="secondary" onClick={() => setCatModal(true)}>
              <FolderPlus className="size-4" /> Categories
            </Button>
            <ButtonLink href="/demo/app/products/new">
              <Plus className="size-4" /> New product
            </ButtonLink>
          </>
        }
      />

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products" className="pl-9" />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <Toggle checked={showArchived} onChange={setShowArchived} label="Show archived" /> Show archived
        </label>
        {soldOut ? <span className="text-sm text-muted">{soldOut} marked sold out</span> : null}
      </div>

      <div className="space-y-8">
        {state.categories.map((c) => {
          const items = products.filter((p) => p.categoryId === c.id);
          if (!items.length) return null;
          return (
            <section key={c.id}>
              <h2 className="mb-3 font-semibold">
                {c.name} <span className="font-normal text-muted">({items.length})</span>
              </h2>
              <div className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
                {items.map((p) => (
                  <div key={p.id} className={cn("flex flex-wrap items-center gap-3 px-4 py-3", !p.available && "bg-stone-50")}>
                    <ProductThumb product={p} className="size-14 shrink-0 rounded-xl" />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 font-medium">
                        {p.name}
                        {p.special ? <Star className="size-4 fill-amber-400 text-amber-400" aria-label="Daily special" /> : null}
                      </p>
                      <p className="text-sm text-muted">
                        {p.variants.length ? p.variants.map((v) => `${v.name} ${formatNu(v.price)}`).join(" · ") : formatNu(p.price)}
                      </p>
                    </div>
                    <div className="flex items-center gap-5">
                      <label className="flex flex-col items-center gap-1 text-[11px] text-muted">
                        <Toggle
                          checked={p.available}
                          onChange={(v) => {
                            patchProduct(p.id, { available: v });
                            toast(v ? `${p.name} is available` : `${p.name} marked sold out`);
                          }}
                          label={`${p.name} available`}
                        />
                        Available
                      </label>
                      <label className="flex flex-col items-center gap-1 text-[11px] text-muted">
                        <Toggle checked={p.special} onChange={(v) => patchProduct(p.id, { special: v })} label={`${p.name} daily special`} />
                        Special
                      </label>
                      <Link href={`/demo/app/products/${p.id}`} className="rounded-lg p-2 text-muted hover:bg-black/5 hover:text-ink" aria-label={`Edit ${p.name}`}>
                        <Pencil className="size-4" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}
      </div>

      <Modal open={catModal} onClose={() => setCatModal(false)} title="Categories">
        <ul className="space-y-2">
          {state.categories.map((c) => (
            <li key={c.id}>
              <Input defaultValue={c.name} onBlur={(e) => e.target.value.trim() && e.target.value !== c.name && renameCategory(c.id, e.target.value.trim())} aria-label={`Category ${c.name}`} />
            </li>
          ))}
        </ul>
        <div className="mt-4 flex items-end gap-2">
          <div className="flex-1">
            <Field id="newcat" label="New category">
              <Input id="newcat" value={newCat} onChange={(e) => setNewCat(e.target.value)} placeholder="e.g. Momos & savouries" />
            </Field>
          </div>
          <Button
            disabled={!newCat.trim()}
            onClick={() => {
              addCategory(newCat.trim());
              setNewCat("");
              toast("Category added");
            }}
          >
            Add
          </Button>
        </div>
      </Modal>
    </div>
  );
}
