"use client";

/**
 * The same screens run in two places:
 *   - the demo (sample data in the browser) at /demo/app, /demo/shop, /demo/admin
 *   - the real app (database) at /app, /<bakery-slug>, /admin
 * Screens always write links in the demo form ("/demo/app/orders"). These wrappers
 * translate them to wherever the screens are mounted, and translate the current URL back.
 */
import NextLink from "next/link";
import { usePathname as useNextPathname, useRouter as useNextRouter } from "next/navigation";
import { createContext, useContext, useMemo, type ComponentProps } from "react";

export type Bases = { app: string; shop: string; admin: string };

export const DEMO_BASES: Bases = { app: "/demo/app", shop: "/demo/shop", admin: "/demo/admin" };

const BasesContext = createContext<Bases>(DEMO_BASES);
export const BasesProvider = BasesContext.Provider;

export function useBases(): Bases {
  return useContext(BasesContext);
}

const KEYS = ["app", "shop", "admin"] as const;

/** "/demo/app/orders" -> "/app/orders" (live) or unchanged (demo). */
export function mapPath(path: string, bases: Bases): string {
  for (const k of KEYS) {
    const from = DEMO_BASES[k];
    if (path === from || path.startsWith(`${from}/`) || path.startsWith(`${from}?`)) return bases[k] + path.slice(from.length);
  }
  return path;
}

/** The reverse: the current live URL in demo form, so screens can compare it with their links. */
export function unmapPath(path: string, bases: Bases): string {
  for (const k of KEYS) {
    const live = bases[k];
    if (path === live || path.startsWith(`${live}/`)) return DEMO_BASES[k] + path.slice(live.length);
  }
  return path;
}

export function useTo(): (path: string) => string {
  const bases = useBases();
  return (path: string) => mapPath(path, bases);
}

export default function Link({ href, ...props }: ComponentProps<typeof NextLink>) {
  const to = useTo();
  return <NextLink href={typeof href === "string" ? to(href) : href} {...props} />;
}

export function useRouter() {
  const router = useNextRouter();
  const bases = useBases();
  return useMemo(
    () => ({
      ...router,
      push: (href: string, opts?: Parameters<typeof router.push>[1]) => router.push(mapPath(href, bases), opts),
      replace: (href: string, opts?: Parameters<typeof router.replace>[1]) => router.replace(mapPath(href, bases), opts),
    }),
    [router, bases],
  );
}

export function usePathname(): string {
  const bases = useBases();
  return unmapPath(useNextPathname() ?? "", bases);
}
