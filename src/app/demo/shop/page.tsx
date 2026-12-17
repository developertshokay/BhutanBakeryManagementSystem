"use client";

import Link from "@/demo/nav-shim";
import { useMemo, useState } from "react";
import { Bike, Minus, Plus, ShoppingBag, Sparkles, Star, Store } from "lucide-react";
import { useDemo } from "@/demo/store";
import { Modal, ProductThumb, toast } from "@/demo/ui";
import type { Product } from "@/demo/types";
import { formatNu } from "@/lib/money";
import { cn } from "@/lib/cn";
import { Button, buttonClass } from "@/components/ui/button";

export default function ShopHome() {
  const { state } = useDemo();
  const s = state.settings;
  const [cat, setCat] = useState<string>("all");
  const [selected, setSelected] = useState<Product | null>(null);

  const visible = useMemo(() => state.products.filter((p) => !p.archived), [state.products]);
  const specials = visible.filter((p) => p.special);
  const shown = cat === "all" ? visible : visible.filter((p) => p.categoryId === cat);

  return (
    <div className="space-y-8">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-brand px-6 py-8 text-white sm:px-10 sm:py-12">
        <div className="absolute -right-16 -top-16 size-64 rounded-full bg-white/10" />
        <div className="absolute -bottom-20 right-20 size-48 rounded-full bg-white/10" />
        <div className="relative max-w-xl">
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{s.name}</h1>
          <p className="mt-2 text-white/85">{s.tagline}</p>
          <div className="mt-5 flex flex-wrap gap-2 text-sm">
            {s.pickup ? (
              <span className="flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1">
                <Store className="size-4" /> Pickup
              </span>
            ) : null}
            {s.delivery ? (
              <span className="flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1">
                <Bike className="size-4" /> Delivery {formatNu(s.deliveryFee)}
              </span>
            ) : null}
            <span className="flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1">Order {s.minLeadHours}h ahead</span>
          </div>
        </div>
      </section>

      {/* Specials */}
      {specials.length ? (
        <section>
          <h2 className="mb-3 flex items-center gap-2 text-lg font-semibold">
            <Star className="size-5 fill-amber-400 text-amber-400" /> Today&apos;s specials
          </h2>
          <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1">
            {specials.map((p) => (
              <button
                key={p.id}
                onClick={() => setSelected(p)}
                className="w-64 shrink-0 snap-start overflow-hidden rounded-2xl border border-line bg-surface text-left"
              >
                <ProductThumb product={p} className="h-32" />
                <div className="p-3">
                  <p className="font-medium">{p.name}</p>
                  <p className="text-sm text-muted">from {formatNu(p.variants[0]?.price ?? p.price)}</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {/* Custom cake promo */}
      {s.acceptsCustomCakes ? (
        <Link
          href="/demo/shop/custom-cake"
          className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-brand"
        >
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand">
            <Sparkles className="size-6" />
          </span>
          <span className="flex-1">
            <span className="block font-semibold">Order a custom cake</span>
            <span className="block text-sm text-muted">
              Birthdays, weddings, office events. Share your idea and get a quote. {s.cakeLeadDays} days&apos; notice.
            </span>
          </span>
          <span className={buttonClass("secondary", "sm", "hidden sm:inline-flex")}>Start</span>
        </Link>
      ) : null}

      {/* Menu */}
      <section>
        <div className="sticky top-[105px] z-20 -mx-4 bg-canvas/95 px-4 py-2 backdrop-blur">
          <div className="flex gap-2 overflow-x-auto">
            {[{ id: "all", name: "All" }, ...state.categories].map((c) => (
              <button
                key={c.id}
                onClick={() => setCat(c.id)}
                className={cn(
                  "shrink-0 rounded-full border px-4 py-1.5 text-sm font-medium",
                  cat === c.id ? "border-ink bg-ink text-white" : "border-line bg-surface hover:border-ink/40",
                )}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((p) => (
            <button
              key={p.id}
              onClick={() => p.available && setSelected(p)}
              className={cn(
                "group overflow-hidden rounded-2xl border border-line bg-surface text-left transition-shadow",
                p.available ? "hover:shadow-md" : "cursor-not-allowed opacity-60",
              )}
            >
              <div className="relative">
                <ProductThumb product={p} className="aspect-[4/3]" />
                {!p.available ? (
                  <span className="absolute left-2 top-2 rounded-full bg-ink/80 px-2 py-0.5 text-xs text-white">Sold out today</span>
                ) : p.special ? (
                  <span className="absolute left-2 top-2 rounded-full bg-amber-400 px-2 py-0.5 text-xs font-medium text-ink">Special</span>
                ) : null}
              </div>
              <div className="p-3">
                <p className="line-clamp-1 font-medium">{p.name}</p>
                <p className="mt-0.5 line-clamp-2 text-xs text-muted">{p.description}</p>
                <div className="mt-2 flex items-center justify-between">
                  <span className="text-sm font-semibold">
                    {p.variants.length ? "from " : ""}
                    {formatNu(p.variants[0]?.price ?? p.price)}
                  </span>
                  {p.available ? (
                    <span className="grid size-8 place-items-center rounded-full bg-brand text-white transition-transform group-hover:scale-105">
                      <Plus className="size-4" />
                    </span>
                  ) : null}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      <ProductModal product={selected} onClose={() => setSelected(null)} />
    </div>
  );
}

function ProductModal({ product, onClose }: { product: Product | null; onClose: () => void }) {
  const { addToCart } = useDemo();
  const [variantId, setVariantId] = useState<string | undefined>();
  const [qty, setQty] = useState(1);
  if (!product) return null;
  const v = product.variants.find((x) => x.id === variantId) ?? product.variants[0];
  const unit = v?.price ?? product.price;

  return (
    <Modal
      open
      onClose={() => {
        onClose();
        setQty(1);
        setVariantId(undefined);
      }}
      title={product.name}
      footer={
        <div className="flex w-full items-center gap-3">
          <div className="flex items-center rounded-xl border border-line">
            <button className="grid size-11 place-items-center" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Less">
              <Minus className="size-4" />
            </button>
            <span className="w-8 text-center tabular-nums">{qty}</span>
            <button className="grid size-11 place-items-center" onClick={() => setQty((q) => q + 1)} aria-label="More">
              <Plus className="size-4" />
            </button>
          </div>
          <Button
            size="lg"
            className="flex-1"
            onClick={() => {
              addToCart(product.id, v?.id, qty);
              toast(`Added ${qty} × ${product.name}`);
              onClose();
              setQty(1);
              setVariantId(undefined);
            }}
          >
            <ShoppingBag className="size-5" /> Add · {formatNu(unit * qty)}
          </Button>
        </div>
      }
    >
      <ProductThumb product={product} className="-mx-5 -mt-4 mb-4 h-48" />
      <p className="text-muted">{product.description}</p>
      {product.variants.length ? (
        <fieldset className="mt-5">
          <legend className="mb-2 text-sm font-semibold">Choose size</legend>
          <div className="grid gap-2">
            {product.variants.map((x) => (
              <label
                key={x.id}
                className={cn(
                  "flex cursor-pointer items-center justify-between rounded-xl border px-4 py-3",
                  x.id === v?.id ? "border-brand bg-brand-soft" : "border-line",
                )}
              >
                <span className="flex items-center gap-3">
                  <input type="radio" name="variant" checked={x.id === v?.id} onChange={() => setVariantId(x.id)} className="accent-[var(--color-brand)]" />
                  {x.name}
                </span>
                <span className="font-medium">{formatNu(x.price)}</span>
              </label>
            ))}
          </div>
        </fieldset>
      ) : null}
    </Modal>
  );
}
