import Link from "next/link";
import { getStaffContext } from "@/server/auth/current";
import { logoutAction } from "@/server/auth/actions";
import { can, ROLE_LABELS } from "@/lib/permissions";
import { Badge } from "@/components/ui/card";
import { NAV } from "./nav";

/** Bakery name, navigation filtered by role, and the user menu. */
export async function DashboardNav() {
  const ctx = await getStaffContext();
  if (!ctx) return null;
  const items = NAV.filter((i) => !i.permission || can(ctx.role, i.permission));

  return (
    <>
      <div className="px-1">
        <p className="truncate font-semibold">{ctx.bakery.name}</p>
        <p className="text-sm text-muted">
          {ctx.user.name} · {ROLE_LABELS[ctx.role]}
        </p>
      </div>
      <nav aria-label="Dashboard" className="-mx-1 flex gap-1 overflow-x-auto md:mx-0 md:mt-6 md:flex-col md:overflow-visible">
        {items.map((item) =>
          item.soon ? (
            <span
              key={item.href}
              aria-disabled
              className="flex shrink-0 items-center justify-between gap-2 rounded-lg px-3 py-2 text-[15px] text-muted/70"
            >
              {item.label}
              <Badge className="hidden md:inline-flex">Soon</Badge>
            </span>
          ) : (
            <Link
              key={item.href}
              href={item.href}
              className="shrink-0 rounded-lg px-3 py-2 text-[15px] font-medium text-ink hover:bg-black/5"
            >
              {item.label}
            </Link>
          ),
        )}
      </nav>
      <form action={logoutAction} className="md:mt-auto">
        <button className="rounded-lg px-3 py-2 text-left text-sm text-muted hover:bg-black/5 md:w-full">Log out</button>
      </form>
    </>
  );
}
