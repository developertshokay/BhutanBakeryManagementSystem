import { Suspense } from "react";
import { requireStaff } from "@/server/auth/current";
import { LiveBakeryProvider } from "@/demo/live-providers";
import DashboardShell from "@/app/demo/app/layout";

/** The bakery dashboard: staff only. Screens are shared with the demo; data comes from the database. */
export default function DashboardLayout({ children }: LayoutProps<"/app">) {
  return (
    <Suspense fallback={<Loading />}>
      <StaffGate>{children}</StaffGate>
    </Suspense>
  );
}

async function StaffGate({ children }: { children: React.ReactNode }) {
  const ctx = await requireStaff();
  return (
    <LiveBakeryProvider slug={ctx.bakery.slug}>
      <DashboardShell>{children}</DashboardShell>
    </LiveBakeryProvider>
  );
}

function Loading() {
  return (
    <div className="grid min-h-screen place-items-center">
      <div className="size-8 animate-spin rounded-full border-2 border-line border-t-brand" aria-label="Loading" />
    </div>
  );
}
