"use client";

import { useActionState, useState } from "react";
import { signupAction, type FormState } from "@/server/auth/actions";
import { DZONGKHAGS } from "@/lib/constants";
import { slugify } from "@/lib/slug";
import { Button } from "@/components/ui/button";
import { Field, FormAlert, Input, Select } from "@/components/ui/form";

export function SignupForm({ appUrl }: { appUrl: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(signupAction, {});
  const v = state.values ?? {};
  const e = state.fieldErrors ?? {};

  const [name, setName] = useState(v.bakeryName ?? "");
  const [slug, setSlug] = useState(v.slug ?? "");
  const [slugEdited, setSlugEdited] = useState(Boolean(v.slug));
  const shownSlug = slugEdited ? slug : slugify(name);
  const host = appUrl.replace(/^https?:\/\//, "") || "yourplatform.bt";

  return (
    <form action={action} className="mt-6 space-y-5" noValidate>
      {state.error ? <FormAlert>{state.error}</FormAlert> : null}

      <fieldset className="space-y-4">
        <legend className="mb-1 text-sm font-semibold uppercase tracking-wide text-muted">Your bakery</legend>
        <Field id="bakeryName" label="Bakery name" error={e.bakeryName}>
          <Input
            id="bakeryName"
            name="bakeryName"
            value={name}
            onChange={(ev) => setName(ev.target.value)}
            placeholder="e.g. Sweet Crumbs Bakery"
            aria-invalid={Boolean(e.bakeryName)}
            required
          />
        </Field>
        <Field
          id="slug"
          label="Web address for your ordering page"
          error={e.slug}
          hint={
            <>
              {host}/<span className="font-medium text-ink">{shownSlug || "your-bakery"}</span>
            </>
          }
        >
          <Input
            id="slug"
            name="slug"
            value={shownSlug}
            onChange={(ev) => {
              setSlugEdited(true);
              setSlug(ev.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
            }}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            aria-invalid={Boolean(e.slug)}
            required
          />
        </Field>
        <Field id="dzongkhag" label="Dzongkhag" error={e.dzongkhag}>
          <Select id="dzongkhag" name="dzongkhag" defaultValue={v.dzongkhag ?? ""} aria-invalid={Boolean(e.dzongkhag)} required>
            <option value="" disabled>
              Choose…
            </option>
            {DZONGKHAGS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </Select>
        </Field>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="mb-1 text-sm font-semibold uppercase tracking-wide text-muted">Owner account</legend>
        <Field id="ownerName" label="Your name" error={e.ownerName}>
          <Input id="ownerName" name="ownerName" defaultValue={v.ownerName} autoComplete="name" aria-invalid={Boolean(e.ownerName)} required />
        </Field>
        <Field id="phone" label="Mobile number" error={e.phone} hint="You'll use this to log in.">
          <Input
            id="phone"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder="17123456"
            defaultValue={v.phone}
            aria-invalid={Boolean(e.phone)}
            required
          />
        </Field>
        <Field id="email" label="Email (optional)" error={e.email}>
          <Input id="email" name="email" type="email" autoComplete="email" defaultValue={v.email} aria-invalid={Boolean(e.email)} />
        </Field>
        <Field id="password" label="Password" error={e.password} hint="At least 8 characters.">
          <Input id="password" name="password" type="password" autoComplete="new-password" aria-invalid={Boolean(e.password)} required />
        </Field>
      </fieldset>

      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending ? "Creating your bakery…" : "Create my bakery"}
      </Button>
    </form>
  );
}
