"use server";

import type { z } from "zod";
import { getStaffContext } from "@/server/auth/current";
import { withTenant } from "@/server/db/tenant";
import { can } from "@/lib/permissions";
import { saveStaffMember } from "@/server/platform/staff";
import type { DemoState } from "@/demo/types";
import type { LiveResult } from "@/demo/live-types";
import { ActionError, errorMessage } from "./ops";
import { BAKERY_HANDLERS, type StaffCtx } from "./handlers";
import { loadBakeryState } from "./state";


const SIGNED_OUT = "Your session has ended. Please log in again.";

async function staffCtx(): Promise<StaffCtx | null> {
  const ctx = await getStaffContext();
  if (!ctx) return null;
  return { bakeryId: ctx.bakery.id, userId: ctx.user.userId, role: ctx.role };
}

async function freshState(ctx: StaffCtx): Promise<DemoState> {
  return withTenant(ctx.bakeryId, (tx) => loadBakeryState(tx, { userId: ctx.userId }));
}

/** Current data for the bakery dashboard. Called on load and every few seconds. */
export async function loadBakeryAction(): Promise<LiveResult> {
  const ctx = await staffCtx();
  if (!ctx) return { error: SIGNED_OUT };
  return { state: await freshState(ctx) };
}

/**
 * Runs one dashboard action. The browser has already shown the change; the returned
 * state is the truth from the database and replaces it (so a refused change is undone on screen).
 */
export async function bakeryAction(name: string, args: unknown[], createdId?: string): Promise<LiveResult> {
  const ctx = await staffCtx();
  if (!ctx) return { error: SIGNED_OUT };
  try {
    if (name === "saveStaff") {
      if (!can(ctx.role, "staff.manage")) throw new ActionError("You don't have permission to do that.");
      await saveStaffMember(ctx.bakeryId, ctx.userId, args);
    } else {
      if (!Object.hasOwn(BAKERY_HANDLERS, name)) throw new ActionError("Unknown action.");
      const handler = BAKERY_HANDLERS[name as keyof typeof BAKERY_HANDLERS] as unknown as {
        args: z.ZodType;
        allowed: string | ((c: StaffCtx, input: unknown, tx: unknown) => boolean | Promise<boolean>);
        run: (tx: unknown, c: StaffCtx, input: unknown, createdId?: string) => Promise<void>;
      };
      const input = handler.args.parse(args);
      await withTenant(ctx.bakeryId, async (tx) => {
        const ok =
          typeof handler.allowed === "string" ? can(ctx.role, handler.allowed as Parameters<typeof can>[1]) : await handler.allowed(ctx, input, tx);
        if (!ok) throw new ActionError("You don't have permission to do that.");
        await handler.run(tx, ctx, input, createdId);
      });
    }
    return { state: await freshState(ctx) };
  } catch (err) {
    return { error: errorMessage(err), state: await freshState(ctx).catch(() => undefined) };
  }
}
