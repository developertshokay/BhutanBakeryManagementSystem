"use client";

import { useRouter } from "@/demo/nav-shim";
import { useState } from "react";
import { Bike, Sparkles, Store, X } from "lucide-react";
import { useDemo } from "@/demo/store";
import { WhenPicker } from "@/demo/shop/when-picker";
import { ImagePicker, Toggle } from "@/demo/ui";
import { fromBhutanLocal } from "@/lib/time";
import { normalizeBhutanPhone } from "@/lib/phone";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";

const TYPES = ["Fresh cream", "Fondant", "Photo cake", "Buttercream", "Cheesecake"];
const FLAVOURS = ["Chocolate truffle", "Black forest", "Vanilla", "Vanilla with strawberry", "Butterscotch", "Red velvet", "Pineapple", "Coffee", "Mango"];
const SIZES = ["1 lb", "2 lb", "3 lb", "4 lb", "2 kg", "3 kg", "5 kg", "Other (describe below)"];

export default function CustomCakePage() {
  const { state, submitCakeRequest } = useDemo();
  const router = useRouter();
  const s = state.settings;

  const [cakeType, setCakeType] = useState(TYPES[0]);
  const [flavour, setFlavour] = useState("");
  const [size, setSize] = useState("");
  const [tiers, setTiers] = useState(1);
  const [theme, setTheme] = useState("");
  const [message, setMessage] = useState("");
  const [eggless, setEggless] = useState(false);
  const [special, setSpecial] = useState("");
  const [images, setImages] = useState<string[]>([]);
  const [fulfilment, setFulfilment] = useState<"pickup" | "delivery">("pickup");
  const [address, setAddress] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  function submit() {
    const e: Record<string, string> = {};
    const p = normalizeBhutanPhone(phone);
    if (!flavour) e.flavour = "Choose a flavour";
    if (!size) e.size = "Choose a size";
    if (!date || !time) e.when = "Choose a day and time";
    if (!name.trim()) e.name = "Enter your name";
    if (!p) e.phone = "Enter a valid Bhutan phone number";
    if (fulfilment === "delivery" && !address.trim()) e.address = "Enter the delivery address";
    setErrors(e);
    if (Object.keys(e).length) {
      document.getElementById(Object.keys(e)[0])?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    const o = submitCakeRequest({
      name: name.trim(),
      phone: p!,
      fulfilment,
      address: fulfilment === "delivery" ? address : undefined,
      requiredAt: fromBhutanLocal(date, time).toISOString(),
      instructions: notes || undefined,
      cake: { cakeType, flavour, size, tiers, theme, message, eggless, special, refImages: images },
    });
    router.push(`/demo/shop/order/${o.id}?new=1`);
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-2xl bg-brand-soft text-brand">
          <Sparkles className="size-6" />
        </span>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Custom cake request</h1>
          <p className="text-sm text-muted">Tell us your idea. We&apos;ll send a price, and you confirm with an advance payment.</p>
        </div>
      </div>

      <div className="mt-6 space-y-5">
        <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
          <h2 className="font-semibold">The cake</h2>
          <div>
            <p className="mb-2 text-sm font-medium">Cake type</p>
            <div className="flex flex-wrap gap-2">
              {TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setCakeType(t)}
                  className={cn("rounded-full border px-3.5 py-1.5 text-sm", t === cakeType ? "border-brand bg-brand text-white" : "border-line")}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field id="flavour" label="Flavour" error={errors.flavour}>
              <Select id="flavour" value={flavour} onChange={(e) => setFlavour(e.target.value)}>
                <option value="">Choose…</option>
                {FLAVOURS.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </Select>
            </Field>
            <Field id="size" label="Size / weight" error={errors.size}>
              <Select id="size" value={size} onChange={(e) => setSize(e.target.value)}>
                <option value="">Choose…</option>
                {SIZES.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </Select>
            </Field>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium">Number of tiers</p>
            <div className="flex gap-2">
              {[1, 2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setTiers(n)}
                  className={cn("size-11 rounded-xl border font-medium", n === tiers ? "border-brand bg-brand-soft text-brand-dark" : "border-line")}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          <Field id="theme" label="Design or theme" hint="Colours, characters, decorations…">
            <Input id="theme" value={theme} onChange={(e) => setTheme(e.target.value)} placeholder="e.g. Unicorn in pastel pink and purple" />
          </Field>
          <Field id="message" label="Message on the cake">
            <Input id="message" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="e.g. Happy Birthday Yangchen!" maxLength={60} />
          </Field>
          <div className="flex items-center justify-between rounded-xl bg-canvas px-4 py-3">
            <div>
              <p className="font-medium">Eggless</p>
              <p className="text-sm text-muted">Made without eggs</p>
            </div>
            <Toggle checked={eggless} onChange={setEggless} label="Eggless" />
          </div>
          <Field id="special" label="Other requirements (optional)">
            <Textarea id="special" value={special} onChange={(e) => setSpecial(e.target.value)} placeholder="Allergies, less sugar, candles…" />
          </Field>
          <div>
            <p className="mb-2 text-sm font-medium">Reference photos (up to 3)</p>
            <div className="flex flex-wrap gap-3">
              {images.map((src, i) => (
                <div key={i} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt={`Reference ${i + 1}`} className="size-24 rounded-xl object-cover" />
                  <button
                    onClick={() => setImages((a) => a.filter((_, j) => j !== i))}
                    className="absolute -right-2 -top-2 rounded-full bg-ink p-1 text-white"
                    aria-label="Remove photo"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              ))}
              {images.length < 3 ? <ImagePicker onPick={(d) => setImages((a) => [...a, d])} className="size-24" /> : null}
            </div>
          </div>
        </section>

        <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
          <h2 className="font-semibold">When do you need it?</h2>
          <div className="grid grid-cols-2 gap-3">
            {(
              [
                ["pickup", Store, "Pickup"],
                ["delivery", Bike, "Delivery"],
              ] as const
            ).map(([v, Icon, l]) =>
              v === "delivery" && !s.delivery ? null : (
                <button
                  key={v}
                  type="button"
                  onClick={() => setFulfilment(v)}
                  className={cn("flex items-center gap-2 rounded-xl border p-3", fulfilment === v ? "border-brand bg-brand-soft ring-1 ring-brand" : "border-line")}
                >
                  <Icon className="size-5" /> {l}
                </button>
              ),
            )}
          </div>
          {fulfilment === "delivery" ? (
            <Field id="address" label="Delivery address" error={errors.address}>
              <Textarea id="address" value={address} onChange={(e) => setAddress(e.target.value)} />
            </Field>
          ) : null}
          <div id="when">
            <WhenPicker
              settings={s}
              minDays={s.cakeLeadDays}
              leadHours={0}
              date={date}
              time={time}
              onChange={(d, t) => {
                setDate(d);
                setTime(t);
              }}
              error={errors.when}
            />
          </div>
          <p className="text-xs text-muted">Custom cakes need at least {s.cakeLeadDays} days&apos; notice.</p>
        </section>

        <section className="space-y-4 rounded-2xl border border-line bg-surface p-5">
          <h2 className="font-semibold">Your details</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field id="name" label="Name" error={errors.name}>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} />
            </Field>
            <Field id="phone" label="Mobile number" error={errors.phone}>
              <Input id="phone" type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="17123456" />
            </Field>
          </div>
          <Field id="notes" label="Anything else? (optional)">
            <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Field>
        </section>

        <Button size="lg" className="w-full" onClick={submit}>
          Send request for a quote
        </Button>
        <p className="text-center text-xs text-muted">No payment now. You&apos;ll pay an advance only after you accept the bakery&apos;s quote.</p>
      </div>
    </div>
  );
}
