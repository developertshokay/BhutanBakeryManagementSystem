"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { LayoutGrid, RotateCcw, Store, LayoutDashboard, ShieldCheck, X } from "lucide-react";
import { useDemo } from "./store";
import { toast } from "./ui";

/** Floating demo menu: jump between the customer shop, bakery dashboard and super admin. */
export function DemoSwitcher() {
  const { reset } = useDemo();
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const links = [
    { href: "/demo", label: "All screens", icon: LayoutGrid },
    { href: "/demo/shop", label: "Customer shop", icon: Store },
    { href: "/demo/app", label: "Bakery dashboard", icon: LayoutDashboard },
    { href: "/demo/admin", label: "Super Admin", icon: ShieldCheck },
  ];
  return (
    <div className="fixed bottom-20 right-4 z-40 md:bottom-5">
      {open ? (
        <div className="mb-2 w-60 overflow-hidden rounded-2xl border border-line bg-surface shadow-xl">
          <p className="border-b border-line px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted">Demo mode</p>
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              onClick={() => setOpen(false)}
              className={`flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-canvas ${path === l.href ? "font-semibold text-brand" : ""}`}
            >
              <l.icon className="size-4" /> {l.label}
            </Link>
          ))}
          <button
            onClick={() => {
              reset();
              setOpen(false);
              toast("Demo data reset");
            }}
            className="flex w-full items-center gap-3 border-t border-line px-4 py-2.5 text-left text-sm text-muted hover:bg-canvas"
          >
            <RotateCcw className="size-4" /> Reset demo data
          </button>
        </div>
      ) : null}
      <button
        onClick={() => setOpen((o) => !o)}
        className="ml-auto flex items-center gap-2 rounded-full bg-ink px-4 py-2.5 text-sm font-medium text-white shadow-lg hover:bg-black"
        aria-expanded={open}
      >
        {open ? <X className="size-4" /> : <LayoutGrid className="size-4" />}
        Demo
      </button>
    </div>
  );
}
