"use server";

import { getCurrentUser } from "@/server/auth/current";
import { ActionError, errorMessage } from "@/server/bakery/ops";
import type { LiveResult } from "@/demo/live-types";
import { ADMIN_HANDLERS, loadPlatformState } from "./platform";

async function adminId(): Promise<string | null> {
  const user = await getCurrentUser();
  return user?.isPlatformAdmin ? user.userId : null;
}

export async function loadPlatformAction(): Promise<LiveResult> {
  if (!(await adminId())) return { error: "Your session has ended. Please log in again." };
  return { state: await loadPlatformState() };
}

export async function platformAction(name: string, args: unknown[]): Promise<LiveResult> {
  const admin = await adminId();
  if (!admin) return { error: "Your session has ended. Please log in again." };
  try {
    if (!Object.hasOwn(ADMIN_HANDLERS, name)) throw new ActionError("Unknown action.");
    const handler = ADMIN_HANDLERS[name];
    const notice = await handler.run(admin, handler.args.parse(args) as never);
    return { state: await loadPlatformState(), notice: notice ?? undefined };
  } catch (err) {
    return { error: errorMessage(err), state: await loadPlatformState().catch(() => undefined) };
  }
}
