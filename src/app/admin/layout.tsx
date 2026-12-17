import { Suspense } from "react";
import { requirePlatformAdmin } from "@/server/auth/current";
import { LiveAdminProvider } from "@/demo/live-providers";
import AdminShell from "@/app/demo/admin/layout";

/** Super Admin panel: platform admins only. */
export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<Loading />}>
      <AdminGate>{children}</AdminGate>
    </Suspense>
  );
}

async function AdminGate({ children }: { children: React.ReactNode }) {
  await requirePlatformAdmin();
  return (
    <LiveAdminProvider>
      <AdminShell>{children}</AdminShell>
    </LiveAdminProvider>
  );
}

function Loading() {
  return (
    <div className="grid min-h-screen place-items-center">
      <div className="size-8 animate-spin rounded-full border-2 border-line border-t-brand" aria-label="Loading" />
    </div>
  );
}
