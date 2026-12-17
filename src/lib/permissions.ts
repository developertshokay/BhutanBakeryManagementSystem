import type { Role } from "@/server/db/schema/enums";

/**
 * One place that decides what each staff role can do.
 * Checked on the server for every action; the UI uses it only to hide buttons.
 */
export const PERMISSIONS = {
  "bakery.settings": ["owner"],
  "bakery.payment_qr": ["owner"],
  "staff.manage": ["owner"],
  "products.manage": ["owner", "manager"],
  "orders.view": ["owner", "manager", "cashier", "baker"],
  "orders.manage": ["owner", "manager", "cashier"],
  "orders.quote": ["owner", "manager"],
  "payments.record": ["owner", "manager", "cashier"],
  "payments.verify": ["owner", "manager", "cashier"],
  "payments.refund": ["owner", "manager"],
  "tasks.manage": ["owner", "manager"],
  "tasks.update_own": ["owner", "manager", "cashier", "baker"],
  "customers.view": ["owner", "manager", "cashier"],
  "reports.view": ["owner", "manager"],
} as const satisfies Record<string, readonly Role[]>;

export type Permission = keyof typeof PERMISSIONS;

export function can(role: Role, permission: Permission): boolean {
  return (PERMISSIONS[permission] as readonly Role[]).includes(role);
}

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  manager: "Manager",
  cashier: "Cashier",
  baker: "Baker",
};
