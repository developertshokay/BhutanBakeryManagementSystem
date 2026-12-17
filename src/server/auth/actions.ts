"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { systemDb } from "@/server/db/system";
import { bakerySignupSchema, registerBakery, SignupError } from "@/server/platform/signup";
import { checkCredentials, clearAttempts, isRateLimited, recordFailedAttempt } from "./login";
import { endSession, startSession } from "./current";

export type FormState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  /** Echoed back so the form keeps what the user typed (never includes passwords). */
  values?: Record<string, string>;
};

function formValues(formData: FormData, omit: string[] = []): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of formData) if (typeof v === "string" && !omit.includes(k)) out[k] = v;
  return out;
}

/** Reads a text field from a form; files and missing fields become "". */
function str(formData: FormData, key: string): string {
  const v = formData.get(key);
  return typeof v === "string" ? v : "";
}

function firstErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}

export async function signupAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = formValues(formData, ["password"]);
  const parsed = bakerySignupSchema.safeParse({ ...values, password: str(formData, "password") });
  if (!parsed.success) return { fieldErrors: firstErrors(parsed.error), values };

  let result: Awaited<ReturnType<typeof registerBakery>>;
  try {
    result = await registerBakery(systemDb(), {
      ...parsed.data,
      email: parsed.data.email ?? "",
    });
  } catch (err) {
    if (err instanceof SignupError) return { fieldErrors: { [err.field]: err.message }, values };
    console.error("signup failed", err);
    return { error: "Something went wrong. Please try again.", values };
  }

  await startSession(result.userId, result.bakeryId);
  redirect("/app?welcome=1");
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const loginId = str(formData, "loginId").trim();
  const password = str(formData, "password");
  const values = { loginId };
  if (!loginId || !password) return { error: "Enter your phone number or email, and your password.", values };

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const key = `${ip}|${loginId.toLowerCase()}`;
  if (isRateLimited(key)) {
    return { error: "Too many attempts. Please wait 15 minutes and try again.", values };
  }

  const result = await checkCredentials(systemDb(), loginId, password);
  if (!result) {
    recordFailedAttempt(key);
    return { error: "Phone/email or password is incorrect.", values };
  }
  clearAttempts(key);
  await startSession(result.userId);

  const next = str(formData, "next");
  redirect(next.startsWith("/app") || next.startsWith("/admin") ? next : "/app");
}

export async function logoutAction(): Promise<void> {
  await endSession();
  redirect("/login");
}
