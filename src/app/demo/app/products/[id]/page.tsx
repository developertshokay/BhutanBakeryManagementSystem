"use client";

import Link, { useRouter } from "@/demo/nav-shim";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Plus, Trash2, X } from "lucide-react";
import { useDemo } from "@/demo/store";
import { RequirePerm } from "@/demo/app/nav";
import { uid } from "@/demo/logic";
import { ImagePicker, PageHeader, ProductArt, Toggle, toast } from "@/demo/ui";
import type { Product } from "@/demo/types";
import { formatNu, parseNu, toNuInput } from "@/lib/money";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";

export default function ProductEditPage() {
  return (
    <RequirePerm permission="products.manage">
      <ProductEdit />
    </RequirePerm>
  );
}

function ProductEdit() {
  const { id } = useParams<{ id: string }>();
  const { state } = useDemo();
  const existing = state.products.find((p) => p.id === id);
  const blank: Product = {
    id: uid("p"),
    name: "",
    categoryId: state.categories[0]?.id ?? "",
    description: "",
    price: 0,
    variants: [],
    available: true,
    special: false,
    archived: false,
    art: "cake",
    hue: (state.products.length * 47) % 360,
    images: [],
    recipe: [],
  };
  return <Editor key={id} initial={existing ?? blank} isNew={!existing} />;
}

type VariantDraft = { id: string; name: string; price: string };

function Editor({ initial, isNew }: { initial: Product; isNew: boolean }) {
  const { state, saveProduct } = useDemo();
  const router = useRouter();
  const [p, setP] = useState(initial);
  const [price, setPrice] = useState(initial.price ? toNuInput(initial.price) : "");
  const [variants, setVariants] = useState<VariantDraft[]>(initial.variants.map((v) => ({ id: v.id, name: v.name, price: toNuInput(v.price) })));
  const [err, setErr] = useState("");
  const set = (patch: Partial<Product>) => setP((x) => ({ ...x, ...patch }));
  const cat = state.categories.find((c) => c.id === p.categoryId);

  function save() {
    if (!p.name.trim()) return setErr("Enter a product name");
    const parsedVariants = variants.filter((v) => v.name.trim()).map((v) => ({ id: v.id, name: v.name.trim(), price: parseNu(v.price) ?? -1 }));
    if (parsedVariants.some((v) => v.price < 0)) return setErr("Check the size prices");
    const base = parsedVariants[0]?.price ?? parseNu(price);
    if (base === null || base === undefined) return setErr("Enter a price");
    saveProduct({ ...p, name: p.name.trim(), price: base, variants: parsedVariants, art: (cat?.art ?? p.art) });
    toast(isNew ? "Product added to menu" : "Product saved");
    router.push("/demo/app/products");
  }

  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/demo/app/products" className="mb-4 inline-flex items-center gap-1 text-sm text-muted hover:text-ink">
        <ArrowLeft className="size-4" /> Menu
      </Link>
      <PageHeader title={isNew ? "New product" : p.name || "Edit product"} />

      <div className="space-y-5">
        <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
          <div>
            <p className="mb-2 text-sm font-medium">Photos</p>
            <div className="flex flex-wrap gap-3">
              {(p.images ?? []).map((src, i) => (
                <div key={i} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="size-24 rounded-xl object-cover" />
                  {i === 0 ? <span className="absolute bottom-1 left-1 rounded bg-ink/70 px-1 text-[10px] text-white">Main</span> : null}
                  <button onClick={() => set({ images: p.images!.filter((_, j) => j !== i) })} className="absolute -right-2 -top-2 rounded-full bg-ink p-1 text-white" aria-label="Remove photo">
                    <X className="size-3" />
                  </button>
                </div>
              ))}
              {(p.images?.length ?? 0) === 0 ? <ProductArt art={cat?.art ?? p.art} hue={p.hue} className="size-24 rounded-xl" /> : null}
              {(p.images?.length ?? 0) < 5 ? <ImagePicker onPick={(d) => set({ images: [...(p.images ?? []), d] })} className="size-24" /> : null}
            </div>
            <p className="mt-1 text-xs text-muted">Up to 5 photos. Images are compressed for fast loading.</p>
          </div>
          <Field id="p-name" label="Name">
            <Input id="p-name" value={p.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Chocolate Truffle Cake" />
          </Field>
          <Field id="p-cat" label="Category">
            <Select id="p-cat" value={p.categoryId} onChange={(e) => set({ categoryId: e.target.value })}>
              {state.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="p-desc" label="Description">
            <Textarea id="p-desc" value={p.description} onChange={(e) => set({ description: e.target.value })} />
          </Field>
        </section>

        <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
          <h2 className="font-semibold">Price &amp; sizes</h2>
          {variants.length === 0 ? (
            <Field id="p-price" label="Price (Nu.)">
              <Input id="p-price" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="e.g. 60" className="max-w-48" />
            </Field>
          ) : (
            <div className="space-y-2">
              {variants.map((v, i) => (
                <div key={v.id} className="flex items-center gap-2">
                  <Input value={v.name} onChange={(e) => setVariants((vs) => vs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="Size, e.g. 1 lb" aria-label="Size name" />
                  <Input
                    value={v.price}
                    inputMode="decimal"
                    onChange={(e) => setVariants((vs) => vs.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))}
                    placeholder="Price"
                    className="max-w-36"
                    aria-label="Size price"
                  />
                  <button onClick={() => setVariants((vs) => vs.filter((_, j) => j !== i))} className="rounded-lg p-2 text-muted hover:text-bad" aria-label="Remove size">
                    <Trash2 className="size-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <Button variant="secondary" size="sm" onClick={() => setVariants((vs) => [...vs, { id: uid("v"), name: "", price: vs.length ? "" : price }])}>
            <Plus className="size-4" /> Add a size / variation
          </Button>
        </section>

        <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
          <h2 className="font-semibold">Availability</h2>
          {(
            [
              ["available", "Available to order", "Turn off when sold out for the day."],
              ["special", "Daily special", "Highlighted at the top of your ordering page."],
              ["archived", "Archived", "Hidden from the menu, kept in order history."],
            ] as const
          ).map(([k, label, hint]) => (
            <div key={k} className="flex items-center justify-between rounded-xl bg-canvas px-4 py-3">
              <div>
                <p className="font-medium">{label}</p>
                <p className="text-sm text-muted">{hint}</p>
              </div>
              <Toggle checked={p[k]} onChange={(v) => set({ [k]: v })} label={label} />
            </div>
          ))}
        </section>

        <section className="space-y-3 rounded-2xl border border-line bg-surface p-5">
          <div>
            <h2 className="font-semibold">Recipe (per unit)</h2>
            <p className="text-sm text-muted">When an order is completed, these ingredients are deducted from inventory.</p>
          </div>
          {p.recipe.map((r, i) => {
            const ing = state.ingredients.find((x) => x.id === r.ingredientId);
            return (
              <div key={i} className="flex items-center gap-2">
                <Select
                  value={r.ingredientId}
                  onChange={(e) => set({ recipe: p.recipe.map((x, j) => (j === i ? { ...x, ingredientId: e.target.value } : x)) })}
                  aria-label="Ingredient"
                >
                  {state.ingredients.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                </Select>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  value={r.qty}
                  onChange={(e) => set({ recipe: p.recipe.map((x, j) => (j === i ? { ...x, qty: Number(e.target.value) } : x)) })}
                  className="max-w-28"
                  aria-label="Quantity"
                />
                <span className="w-10 text-sm text-muted">{ing?.unit}</span>
                <button onClick={() => set({ recipe: p.recipe.filter((_, j) => j !== i) })} className="rounded-lg p-2 text-muted hover:text-bad" aria-label="Remove ingredient">
                  <Trash2 className="size-4" />
                </button>
              </div>
            );
          })}
          <Button variant="secondary" size="sm" onClick={() => set({ recipe: [...p.recipe, { ingredientId: state.ingredients[0].id, qty: 0.1 }] })}>
            <Plus className="size-4" /> Add ingredient
          </Button>
          {p.recipe.length ? (
            <p className="text-sm text-muted">
              Ingredient cost per unit:{" "}
              <strong className="text-ink">
                {formatNu(
                  Math.round(p.recipe.reduce((s, r) => s + r.qty * (state.ingredients.find((x) => x.id === r.ingredientId)?.costPerUnit ?? 0), 0)),
                )}
              </strong>
            </p>
          ) : null}
        </section>

        {err ? <p className="text-sm text-bad">{err}</p> : null}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => router.push("/demo/app/products")}>
            Cancel
          </Button>
          <Button onClick={save}>{isNew ? "Add to menu" : "Save changes"}</Button>
        </div>
      </div>
    </div>
  );
}
