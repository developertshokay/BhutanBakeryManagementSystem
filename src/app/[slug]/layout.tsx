import { Suspense } from "react";
import { notFound } from "next/navigation";
import { findShop } from "@/server/platform/shop";
import { LiveShopProvider } from "@/demo/live-providers";
import ShopShell from "@/app/demo/shop/layout";

/** A bakery's public ordering page: /<bakery-slug>. No login; customers are identified by phone. */
export default function ShopLayout({ children, params }: LayoutProps<"/[slug]">) {
  return (
    <Suspense fallback={<Loading />}>
      <ShopGate params={params}>{children}</ShopGate>
    </Suspense>
  );
}

async function ShopGate({ params, children }: { params: Promise<{ slug: string }>; children: React.ReactNode }) {
  const { slug } = await params;
  const bakery = await findShop(slug);
  if (!bakery || bakery.status === "deactivated") notFound();
  if (bakery.status !== "active") {
    return (
      <main className="grid min-h-screen place-items-center px-6 text-center">
        <div>
          <p className="text-lg font-semibold">This bakery isn&apos;t taking online orders yet</p>
          <p className="mt-1 text-sm text-muted">Please check back soon, or contact the bakery directly.</p>
        </div>
      </main>
    );
  }
  return (
    <LiveShopProvider slug={slug}>
      <ShopShell>{children}</ShopShell>
    </LiveShopProvider>
  );
}

function Loading() {
  return (
    <div className="grid min-h-screen place-items-center">
      <div className="size-8 animate-spin rounded-full border-2 border-line border-t-brand" aria-label="Loading" />
    </div>
  );
}
