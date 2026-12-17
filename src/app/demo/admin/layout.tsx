"use client";

import Link, { usePathname } from "@/demo/nav-shim";
import { LifeBuoy, LayoutDashboard, Receipt, Store } from "lucide-react";
import { useDemo } from "@/demo/store";
import { Logo } from "@/components/logo";
import { cn } from "@/lib/cn";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { state, live } = useDemo();
  const openTickets = state.platform.tickets.filter((t) => t.status !== "resolved").length;
  const pending = state.platform.bakeries.filter((b) => b.status === "pending").length;
  const tabs = [
    { href: "/demo/admin", label: "Overview", icon: LayoutDashboard },
    { href: "/demo/admin/bakeries", label: "Bakeries", icon: Store, n: pending },
    { href: "/demo/admin/subscriptions", label: "Subscriptions", icon: Receipt },
    { href: "/demo/admin/support", label: "Support", icon: LifeBuoy, n: openTickets },
  ];
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 pt-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Logo href="/demo/admin" />
            <span className="rounded-md bg-ink px-2 py-0.5 text-xs font-medium text-white">Super Admin</span>
          </div>
          {live?.logout ? (
            <button onClick={() => void live.logout?.()} className="text-sm text-muted hover:text-ink">
              Log out
            </button>
          ) : (
            <span className="hidden text-sm text-muted sm:block">Platform team</span>
          )}
        </div>
        <nav className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 sm:px-6">
          {tabs.map((t) => {
            const active = t.href === "/demo/admin" ? path === t.href : path.startsWith(t.href);
            return (
              <Link
                key={t.href}
                href={t.href}
                className={cn(
                  "flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-sm font-medium",
                  active ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink",
                )}
              >
                <t.icon className="size-4" />
                {t.label}
                {t.n ? <span className="rounded-full bg-brand px-1.5 text-xs text-white">{t.n}</span> : null}
              </Link>
            );
          })}
        </nav>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-24 pt-6 sm:px-6">{children}</main>
    </div>
  );
}
