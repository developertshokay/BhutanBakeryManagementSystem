"use client";

import Link, { usePathname } from "@/demo/nav-shim";
import { useEffect, useRef, useState } from "react";
import { Bell, ChevronDown, ExternalLink, LogOut, MoreHorizontal, X } from "lucide-react";
import { useDemo } from "@/demo/store";
import { DASH_NAV } from "@/demo/app/nav";
import { Avatar } from "@/demo/ui";
import { can, ROLE_LABELS } from "@/lib/permissions";
import { formatDateTime } from "@/lib/time";
import { cn } from "@/lib/cn";
import { PLATFORM_NAME } from "@/lib/platform";

export default function DashLayout({ children }: { children: React.ReactNode }) {
  const { state, me } = useDemo();
  const path = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const items = DASH_NAV.filter((i) => !i.permission || can(me.role, i.permission));
  const isActive = (href: string) => (href === "/demo/app" ? path === href : path.startsWith(href));
  const mobileItems = items.filter((i) => i.mobile).slice(0, 4);

  return (
    <div className="flex min-h-screen bg-canvas">
      {/* Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-line bg-surface lg:flex">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <span className="grid size-9 place-items-center rounded-xl bg-brand font-semibold text-white">{state.settings.name[0]}</span>
          <div className="min-w-0">
            <p className="truncate font-semibold leading-tight">{state.settings.name}</p>
            <p className="truncate text-xs text-muted">{(state.branches.find((b) => b.id === me.branchId) ?? state.branches[0])?.name}</p>
          </div>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 pb-4" aria-label="Dashboard">
          {items.map((i) => {
            const n = i.badge?.(state, me) ?? 0;
            return (
              <Link
                key={i.href}
                href={i.href}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2 text-[15px] transition-colors",
                  isActive(i.href) ? "bg-brand-soft font-medium text-brand-dark" : "text-ink/80 hover:bg-black/5",
                )}
              >
                <i.icon className="size-[18px]" />
                <span className="flex-1">{i.label}</span>
                {n > 0 ? <span className="rounded-full bg-brand px-1.5 text-xs font-medium text-white tabular-nums">{n}</span> : null}
              </Link>
            );
          })}
        </nav>
        <Link
          href="/demo/shop"
          className="mx-3 mb-3 flex items-center justify-between rounded-xl border border-line px-3 py-2.5 text-sm text-muted hover:text-ink"
        >
          View ordering page <ExternalLink className="size-4" />
        </Link>
        <p className="px-5 pb-4 text-xs text-muted">Powered by {PLATFORM_NAME}</p>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-6 sm:px-6 lg:pb-10">
          <StatusBanner />
          {children}
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        {mobileItems.map((i) => {
          const n = i.badge?.(state, me) ?? 0;
          return (
            <Link key={i.href} href={i.href} className={cn("relative flex flex-col items-center gap-0.5 py-2 text-[11px]", isActive(i.href) ? "text-brand" : "text-muted")}>
              <i.icon className="size-5" />
              {i.label}
              {n > 0 ? <span className="absolute right-[22%] top-1 rounded-full bg-brand px-1 text-[10px] text-white">{n}</span> : null}
            </Link>
          );
        })}
        <button onClick={() => setMoreOpen(true)} className="flex flex-col items-center gap-0.5 py-2 text-[11px] text-muted">
          <MoreHorizontal className="size-5" /> More
        </button>
      </nav>
      {moreOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setMoreOpen(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[90dvh] overflow-y-auto overscroll-contain rounded-t-3xl bg-surface p-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
            <div className="mb-3 flex items-center justify-between">
              <p className="font-semibold">All sections</p>
              <button onClick={() => setMoreOpen(false)} aria-label="Close" className="p-1">
                <X className="size-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {items.map((i) => (
                <Link
                  key={i.href}
                  href={i.href}
                  onClick={() => setMoreOpen(false)}
                  className={cn("flex flex-col items-center gap-1.5 rounded-2xl border border-line p-3 text-xs", isActive(i.href) && "border-brand text-brand")}
                >
                  <i.icon className="size-5" />
                  {i.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/** Live app: tells the owner why customers can't order yet. */
function StatusBanner() {
  const { state, live } = useDemo();
  const status = state.platform.bakeries[0]?.status;
  if (!live || !status || status === "active") return null;
  const text =
    status === "pending"
      ? "Your bakery is waiting for activation by the platform team. You can set up your menu, staff and payment QR codes now; customers can order once it's activated."
      : status === "suspended"
        ? "Your account is suspended, so customers can't place orders. Please renew your subscription or contact support."
        : "This bakery account is closed.";
  return <p className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">{text}</p>;
}

function TopBar() {
  const { state, me, setViewAs, markAllRead, live } = useDemo();
  const [roleOpen, setRoleOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const unread = state.notifications.filter((n) => !n.read).length;
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setRoleOpen(false);
        setBellOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  return (
    <header ref={ref} className="sticky top-0 z-40 border-b border-line bg-surface/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2 lg:hidden">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand text-sm font-semibold text-white">{state.settings.name[0]}</span>
          <span className="truncate font-semibold">{state.settings.name}</span>
        </div>
        <p className="hidden text-sm text-muted lg:block">{formatDateTime(new Date())}</p>

        <div className="flex shrink-0 items-center gap-1">
          <div className="sm:relative">
            <button
              onClick={() => {
                setBellOpen((o) => !o);
                setRoleOpen(false);
              }}
              className="relative rounded-xl p-2 hover:bg-black/5"
              aria-label={`Notifications, ${unread} unread`}
            >
              <Bell className="size-5" />
              {unread ? <span className="absolute right-1.5 top-1.5 size-2 rounded-full bg-bad ring-2 ring-surface" /> : null}
            </button>
            {bellOpen ? (
              <div className="absolute inset-x-4 top-full mt-2 flex max-h-[calc(100dvh-5rem)] flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-xl sm:inset-x-auto sm:right-0 sm:w-80">
                <div className="flex items-center justify-between border-b border-line px-4 py-3">
                  <p className="font-semibold">Notifications</p>
                  <button onClick={markAllRead} className="text-xs text-brand hover:underline">
                    Mark all read
                  </button>
                </div>
                <ul className="min-h-0 max-h-96 divide-y divide-line overflow-y-auto overscroll-contain">
                  {state.notifications.slice(0, 12).map((n) => (
                    <li key={n.id}>
                      <Link href={n.href} onClick={() => setBellOpen(false)} className={cn("block px-4 py-3 hover:bg-canvas", !n.read && "bg-brand-soft/50")}>
                        <p className="text-sm font-medium">{n.title}</p>
                        <p className="text-xs text-muted">{n.body}</p>
                        <p className="mt-0.5 text-[11px] text-muted">{formatDateTime(new Date(n.at))}</p>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>

          <div className="relative">
            <button
              onClick={() => {
                setRoleOpen((o) => !o);
                setBellOpen(false);
              }}
              className="flex items-center gap-2 rounded-xl py-1 pl-1 pr-2 hover:bg-black/5"
            >
              <Avatar name={me.name} />
              <span className="hidden max-w-40 text-left sm:block">
                <span className="block truncate text-sm font-medium leading-tight">{me.name}</span>
                <span className="block text-xs text-muted">{live ? ROLE_LABELS[me.role] : `Viewing as ${ROLE_LABELS[me.role]}`}</span>
              </span>
              <ChevronDown className="size-4 text-muted" />
            </button>
            {roleOpen && live ? (
              <div className="absolute right-0 mt-2 max-h-[calc(100dvh-5rem)] w-64 max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain rounded-2xl border border-line bg-surface shadow-xl">
                <div className="border-b border-line px-4 py-3">
                  <p className="text-sm font-medium">{me.name}</p>
                  <p className="text-xs text-muted">
                    {ROLE_LABELS[me.role]} · {state.settings.name}
                  </p>
                </div>
                <button onClick={() => void live.logout?.()} className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm hover:bg-canvas">
                  <LogOut className="size-4" /> Log out
                </button>
              </div>
            ) : roleOpen ? (
              <div className="absolute right-0 mt-2 max-h-[calc(100dvh-5rem)] w-72 max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain rounded-2xl border border-line bg-surface shadow-xl">
                <p className="border-b border-line px-4 py-2.5 text-xs text-muted">
                  Demo: switch staff member to see what each role can do.
                </p>
                {state.staff.filter((s) => s.active).map((s) => (
                  <button
                    key={s.id}
                    onClick={() => {
                      setViewAs(s.id);
                      setRoleOpen(false);
                    }}
                    className={cn("flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-canvas", s.id === me.id && "bg-brand-soft/60")}
                  >
                    <Avatar name={s.name} />
                    <span className="flex-1">
                      <span className="block text-sm font-medium">{s.name}</span>
                      <span className="block text-xs text-muted">{ROLE_LABELS[s.role]}</span>
                    </span>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}
