import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { Skeleton } from "@/components/ui/card";
import { DashboardNav } from "@/components/dashboard/sidebar";

export default function DashboardLayout({ children }: LayoutProps<"/app">) {
  return (
    <div className="flex flex-1 flex-col md:flex-row">
      <aside className="flex flex-col gap-4 border-b border-line bg-surface px-4 py-4 md:sticky md:top-0 md:h-screen md:w-64 md:border-b-0 md:border-r md:px-4 md:py-6">
        <Logo href="/app" />
        <Suspense fallback={<NavSkeleton />}>
          <DashboardNav />
        </Suspense>
      </aside>
      <main className="flex-1 px-4 py-6 md:px-10 md:py-10">{children}</main>
    </div>
  );
}

function NavSkeleton() {
  return (
    <div className="space-y-3 md:mt-1">
      <Skeleton className="h-5 w-40" />
      <Skeleton className="h-4 w-28" />
      <div className="hidden space-y-2 pt-4 md:block">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-8 w-full" />
        ))}
      </div>
    </div>
  );
}
