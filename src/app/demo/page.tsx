"use client";

import Link from "next/link";
import { ArrowRight, Store, LayoutDashboard, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/logo";
import { useDemo } from "@/demo/store";
import { ROLE_LABELS } from "@/lib/permissions";

const SECTIONS = [
  {
    icon: Store,
    title: "Customer ordering page",
    body: "What customers see on their phone at /druk-sweets.",
    links: [
      ["/demo/shop", "Menu, cart and daily specials"],
      ["/demo/shop/checkout", "Checkout: pickup or delivery, date and time"],
      ["/demo/shop/custom-cake", "Custom cake request form"],
      ["/demo/shop/track", "Track an order, pay with QR, accept a quote"],
    ],
  },
  {
    icon: LayoutDashboard,
    title: "Bakery dashboard",
    body: "For owners, managers, cashiers and bakers.",
    links: [
      ["/demo/app", "Today overview"],
      ["/demo/app/orders", "Orders and status workflow"],
      ["/demo/app/custom-cakes", "Custom cake quotes"],
      ["/demo/app/payments", "Payment verification (JR numbers)"],
      ["/demo/app/tasks", "Tasks and daily production list"],
      ["/demo/app/calendar", "Calendar"],
      ["/demo/app/products", "Menu and products"],
      ["/demo/app/inventory", "Inventory, suppliers and recipes"],
      ["/demo/app/customers", "Customers"],
      ["/demo/app/reports", "Reports"],
      ["/demo/app/staff", "Staff and roles"],
      ["/demo/app/settings", "Settings, hours, QR codes"],
    ],
  },
  {
    icon: ShieldCheck,
    title: "Super Admin (your team)",
    body: "Manage every bakery on the platform.",
    links: [
      ["/demo/admin", "Platform overview"],
      ["/demo/admin/bakeries", "Bakeries"],
      ["/demo/admin/subscriptions", "Subscriptions and billing"],
      ["/demo/admin/support", "Support requests"],
    ],
  },
] as const;

export default function DemoHub() {
  const { state } = useDemo();
  return (
    <div className="mx-auto w-full max-w-5xl px-5 py-8 sm:py-12">
      <Logo href="/demo" />
      <h1 className="mt-8 text-3xl font-semibold tracking-tight sm:text-4xl">Product demo</h1>
      <p className="mt-2 max-w-2xl text-muted">
        Every screen of the platform, using a sample bakery (<strong className="text-ink">{state.settings.name}</strong>, Thimphu).
        Everything is clickable, and changes are saved in this browser. Try placing an order in the shop, then confirm it
        and verify the payment in the dashboard. Use the <strong className="text-ink">Demo</strong> button (bottom right) to
        switch views or reset the data.
      </p>

      <div className="mt-10 grid grid-cols-1 gap-5 lg:grid-cols-3">
        {SECTIONS.map((s) => (
          <section key={s.title} className="rounded-2xl border border-line bg-surface p-5">
            <div className="flex items-center gap-3">
              <span className="grid size-10 place-items-center rounded-xl bg-brand-soft text-brand">
                <s.icon className="size-5" />
              </span>
              <div>
                <h2 className="font-semibold">{s.title}</h2>
                <p className="text-sm text-muted">{s.body}</p>
              </div>
            </div>
            <ul className="mt-4 divide-y divide-line">
              {s.links.map(([href, label]) => (
                <li key={href}>
                  <Link href={href} className="group flex items-center justify-between py-2.5 text-[15px] hover:text-brand">
                    {label}
                    <ArrowRight className="size-4 text-muted transition-transform group-hover:translate-x-0.5 group-hover:text-brand" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <section className="mt-10 rounded-2xl border border-line bg-surface p-5">
        <h2 className="font-semibold">Sample staff (switch roles from the dashboard)</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {state.staff.map((s) => (
            <span key={s.id} className="rounded-full bg-canvas px-3 py-1 text-sm">
              {s.name} · <span className="text-muted">{ROLE_LABELS[s.role]}</span>
            </span>
          ))}
        </div>
      </section>
    </div>
  );
}
