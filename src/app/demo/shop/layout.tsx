"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { MapPin, Phone, ShoppingBag, Clock } from "lucide-react";
import { useDemo } from "@/demo/store";
import { isOpenNow } from "@/demo/hours";
import { cn } from "@/lib/cn";
import { formatBhutanPhone } from "@/lib/phone";
import { CartSheet } from "@/demo/shop/cart-sheet";

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  const { state } = useDemo();
  const path = usePathname();
  const [cartOpen, setCartOpen] = useState(false);
  const s = state.settings;
  const count = state.cart.reduce((n, l) => n + l.qty, 0);
  const open = isOpenNow(s);

  const tabs = [
    { href: "/demo/shop", label: "Menu" },
    { href: "/demo/shop/custom-cake", label: "Custom cake" },
    { href: "/demo/shop/track", label: "Track order" },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-canvas" style={{ ["--color-brand" as string]: s.brandColor }}>
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/demo/shop" className="flex min-w-0 items-center gap-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand font-semibold text-white">
              {s.name[0]}
            </span>
            <span className="min-w-0">
              <span className="block truncate font-semibold leading-tight">{s.name}</span>
              <span className={cn("flex items-center gap-1 text-xs", open ? "text-ok" : "text-muted")}>
                <span className={cn("size-1.5 rounded-full", open ? "bg-ok" : "bg-stone-400")} />
                {open ? "Open now" : "Closed now · order for later"}
              </span>
            </span>
          </Link>
          <button
            onClick={() => setCartOpen(true)}
            className="relative flex items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm font-medium hover:bg-canvas"
            aria-label={`Cart, ${count} items`}
          >
            <ShoppingBag className="size-5" />
            <span className="hidden sm:inline">Cart</span>
            {count > 0 ? (
              <span className="absolute -right-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full bg-brand px-1 text-xs text-white">
                {count}
              </span>
            ) : null}
          </button>
        </div>
        <nav className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-4 pb-2">
          {tabs.map((t) => {
            const active = t.href === "/demo/shop" ? path === t.href : path.startsWith(t.href);
            return (
              <Link
                key={t.href}
                href={t.href}
                className={cn(
                  "shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium",
                  active ? "bg-ink text-white" : "text-muted hover:bg-black/5 hover:text-ink",
                )}
              >
                {t.label}
              </Link>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-28 pt-5">{children}</main>

      <footer className="border-t border-line bg-surface">
        <div className="mx-auto grid grid-cols-1 max-w-5xl gap-3 px-4 py-6 text-sm text-muted sm:grid-cols-3">
          <p className="flex items-start gap-2">
            <MapPin className="mt-0.5 size-4 shrink-0" /> {s.address}
          </p>
          <p className="flex items-center gap-2">
            <Phone className="size-4" /> {formatBhutanPhone(s.phone)}
          </p>
          <p className="flex items-center gap-2">
            <Clock className="size-4" /> Prices in Nu. · Bhutan time
          </p>
        </div>
      </footer>

      {count > 0 && !path.startsWith("/demo/shop/checkout") ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 p-3 backdrop-blur md:hidden">
          <button onClick={() => setCartOpen(true)} className="flex h-12 w-full items-center justify-between rounded-xl bg-brand px-4 font-medium text-white">
            <span>View cart · {count} item{count === 1 ? "" : "s"}</span>
            <ShoppingBag className="size-5" />
          </button>
        </div>
      ) : null}

      <CartSheet open={cartOpen} onClose={() => setCartOpen(false)} />
    </div>
  );
}
