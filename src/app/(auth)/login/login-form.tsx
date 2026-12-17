"use client";

import { useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { loginAction, type FormState } from "@/server/auth/actions";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input } from "@/components/ui/form";

export function LoginForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(loginAction, {});
  const params = useSearchParams();
  const noBakery = params.get("error") === "no-bakery";

  return (
    <form action={action} className="mt-6 space-y-4">
      {state.error ? <FormAlert>{state.error}</FormAlert> : null}
      {noBakery && !state.error ? (
        <FormAlert tone="warn">Your account isn&apos;t linked to an active bakery. Ask the bakery owner.</FormAlert>
      ) : null}
      <input type="hidden" name="next" value={params.get("next") ?? ""} />
      <Field id="loginId" label="Phone number or email">
        <Input
          id="loginId"
          name="loginId"
          autoComplete="username"
          inputMode="email"
          placeholder="17123456"
          defaultValue={state.values?.loginId}
          required
        />
      </Field>
      <Field id="password" label="Password">
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </Field>
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Logging in…" : "Log in"}
      </Button>
    </form>
  );
}
