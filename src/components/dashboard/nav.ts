import type { Permission } from "@/lib/permissions";

export type NavItem = { href: string; label: string; permission?: Permission; soon?: boolean };

/** Dashboard sections. `soon` items are planned for later Phase 1 weeks. */
export const NAV: NavItem[] = [
  { href: "/app", label: "Overview" },
  { href: "/app/orders", label: "Orders", permission: "orders.view", soon: true },
  { href: "/app/custom-cakes", label: "Custom cakes", permission: "orders.view", soon: true },
  { href: "/app/payments", label: "Payments", permission: "payments.verify", soon: true },
  { href: "/app/tasks", label: "Tasks", permission: "tasks.update_own", soon: true },
  { href: "/app/products", label: "Menu", permission: "products.manage", soon: true },
  { href: "/app/settings", label: "Settings", permission: "bakery.settings", soon: true },
];
