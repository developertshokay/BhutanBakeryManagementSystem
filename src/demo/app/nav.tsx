"use client";

import {
  BarChart3,
  Boxes,
  CakeSlice,
  CalendarDays,
  ClipboardList,
  LayoutDashboard,
  ReceiptText,
  Settings,
  ShoppingBasket,
  UserCog,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { Lock } from "lucide-react";
import { can, type Permission } from "@/lib/permissions";
import type { DemoState, Staff } from "../types";
import { useDemo } from "../store";

export type DashNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  permission?: Permission;
  badge?: (s: DemoState, me: Staff) => number;
  mobile?: boolean;
};

export const DASH_NAV: DashNavItem[] = [
  { href: "/demo/app", label: "Today", icon: LayoutDashboard, mobile: true },
  {
    href: "/demo/app/orders",
    label: "Orders",
    icon: ReceiptText,
    permission: "orders.view",
    mobile: true,
    badge: (s) => s.orders.filter((o) => o.status === "pending" && !(o.cake && o.cake.quoteStatus !== "accepted")).length,
  },
  {
    href: "/demo/app/custom-cakes",
    label: "Custom cakes",
    icon: CakeSlice,
    permission: "orders.manage",
    badge: (s) => s.orders.filter((o) => o.cake?.quoteStatus === "requested" && o.status === "pending").length,
  },
  {
    href: "/demo/app/payments",
    label: "Payments",
    icon: Wallet,
    permission: "payments.verify",
    mobile: true,
    badge: (s) => s.payments.filter((p) => p.status === "submitted").length,
  },
  {
    href: "/demo/app/tasks",
    label: "Tasks",
    icon: ClipboardList,
    permission: "tasks.update_own",
    mobile: true,
    badge: (s, me) =>
      s.tasks.filter(
        (t) => t.status !== "completed" && new Date(t.dueAt).getTime() < Date.now() && (me.role !== "baker" || t.assignedTo === me.id),
      ).length,
  },
  { href: "/demo/app/calendar", label: "Calendar", icon: CalendarDays, permission: "orders.view" },
  { href: "/demo/app/products", label: "Menu", icon: ShoppingBasket, permission: "products.manage" },
  {
    href: "/demo/app/inventory",
    label: "Inventory",
    icon: Boxes,
    permission: "products.manage",
    badge: (s) => s.ingredients.filter((i) => i.stock <= i.lowAt).length,
  },
  { href: "/demo/app/customers", label: "Customers", icon: Users, permission: "customers.view" },
  { href: "/demo/app/reports", label: "Reports", icon: BarChart3, permission: "reports.view" },
  { href: "/demo/app/staff", label: "Staff", icon: UserCog, permission: "staff.manage" },
  { href: "/demo/app/settings", label: "Settings", icon: Settings, permission: "bakery.settings" },
];

/** Shows the page only if the current demo role is allowed. */
export function RequirePerm({ permission, children }: { permission: Permission; children: ReactNode }) {
  const { me, live } = useDemo();
  if (can(me.role, permission)) return <>{children}</>;
  return (
    <div className="grid place-items-center rounded-2xl border border-dashed border-line bg-surface px-6 py-16 text-center">
      <Lock className="mb-3 size-8 text-muted" />
      <p className="font-medium">This page isn&apos;t available for your role</p>
      <p className="mt-1 text-sm text-muted">
        {live ? "Ask the bakery owner if you need access." : <>Switch to Owner or Manager with &ldquo;Viewing as&rdquo; at the top.</>}
      </p>
    </div>
  );
}
