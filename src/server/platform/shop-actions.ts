"use server";

import { headers } from "next/headers";
import { withTenant, type Tx } from "@/server/db/tenant";
import { ActionError, errorMessage } from "@/server/bakery/ops";
import { clearAttempts, isRateLimited, recordFailedAttempt } from "@/server/auth/login";
import type { LiveResult } from "@/demo/live-types";
import { findOrderToken, findShop, loadShopState, requireOpenShop, SHOP_HANDLERS } from "./shop";

/** The ordering page's data: menu, settings, and this browser's own orders. */
export async function loadShopAction(slug: string, tokens: string[]): Promise<LiveResult> {
  const b = await findShop(slug);
  if (!b || b.status === "deactivated") return { error: "This bakery page doesn't exist." };
  return { state: await loadShopState(b.id, tokens) };
}

/** A customer action: place an order, request a custom cake, answer a quote, or submit a payment. */
export async function shopAction(
  slug: string,
  name: string,
  args: unknown[],
  createdId: string | undefined,
  extra: unknown,
  tokens: string[],
): Promise<LiveResult> {
  try {
    const b = await requireOpenShop(slug);
    if (!Object.hasOwn(SHOP_HANDLERS, name)) throw new ActionError("Unknown action.");
    const handler = SHOP_HANDLERS[name as keyof typeof SHOP_HANDLERS] as unknown as {
      args: { parse: (v: unknown) => unknown };
      run: (tx: Tx, bakeryId: string, input: unknown, createdId: string, extra: unknown) => Promise<void>;
    };
    const input = handler.args.parse(args);
    await withTenant(b.id, (tx) => handler.run(tx, b.id, input, createdId ?? "", extra));
    return { state: await loadShopState(b.id, tokens) };
  } catch (err) {
    const b = await findShop(slug).catch(() => null);
    return { error: errorMessage(err), state: b ? await loadShopState(b.id, tokens).catch(() => undefined) : undefined };
  }
}

/** "Track order": order number + phone -> the order's private token. Rate-limited against guessing. */
export async function trackOrderAction(slug: string, orderNo: string, phone: string): Promise<LiveResult> {
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const key = `track|${ip}|${slug}`;
  if (isRateLimited(key)) return { error: "Too many attempts. Please wait 15 minutes and try again." };
  const b = await findShop(slug);
  const token = b ? await findOrderToken(b.id, orderNo, phone) : null;
  if (!token) {
    recordFailedAttempt(key);
    return { error: "We couldn't find an order with that number and phone. Please check both." };
  }
  clearAttempts(key);
  return { token };
}
