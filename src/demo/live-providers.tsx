"use client";

import { useMemo, type ReactNode } from "react";
import { DemoProvider, type LiveBackend } from "./store";
import { Toaster } from "./ui";
import { bakeryAction, loadBakeryAction } from "@/server/bakery/actions";
import { loadShopAction, shopAction, trackOrderAction } from "@/server/platform/shop-actions";
import { loadPlatformAction, platformAction } from "@/server/admin/platform-actions";
import { logoutAction } from "@/server/auth/actions";

/** Bakery dashboard at /app, backed by the bakery's data (Row-Level Security). */
export function LiveBakeryProvider({ slug, children }: { slug: string; children: ReactNode }) {
  const live = useMemo<LiveBackend>(
    () => ({
      kind: "bakery",
      bases: { app: "/app", shop: `/${slug}`, admin: "/admin" },
      load: () => loadBakeryAction(),
      call: (name, args, createdId) => bakeryAction(name, args, createdId),
      logout: () => logoutAction(),
    }),
    [slug],
  );
  return (
    <DemoProvider live={live}>
      {children}
      <Toaster />
    </DemoProvider>
  );
}

/** Public ordering page at /<slug>. The browser keeps its cart and its orders' private tokens. */
export function LiveShopProvider({ slug, children }: { slug: string; children: ReactNode }) {
  const live = useMemo<LiveBackend>(
    () => ({
      kind: "shop",
      bases: { app: "/app", shop: `/${slug}`, admin: "/admin" },
      localKey: `bk-shop-${slug}`,
      load: (local) => loadShopAction(slug, local.myOrders),
      call: (name, args, createdId, extra, local) => shopAction(slug, name, args, createdId, extra, local.myOrders),
      trackOrder: (orderNo, phone) => trackOrderAction(slug, orderNo, phone),
    }),
    [slug],
  );
  return (
    <DemoProvider live={live}>
      {children}
      <Toaster />
    </DemoProvider>
  );
}

/** Super Admin panel at /admin. */
export function LiveAdminProvider({ children }: { children: ReactNode }) {
  const live = useMemo<LiveBackend>(
    () => ({
      kind: "admin",
      bases: { app: "/app", shop: "/", admin: "/admin" },
      load: () => loadPlatformAction(),
      call: (name, args) => platformAction(name, args),
      logout: () => logoutAction(),
    }),
    [],
  );
  return (
    <DemoProvider live={live}>
      {children}
      <Toaster />
    </DemoProvider>
  );
}
