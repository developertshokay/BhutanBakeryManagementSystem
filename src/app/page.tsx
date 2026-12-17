import { ButtonLink } from "@/components/ui/button";
import { Logo } from "@/components/logo";
import { PLATFORM_NAME } from "@/lib/platform";

const FEATURES = [
  { title: "Your own ordering page", body: "Customers browse your menu and order for pickup or delivery from their phone." },
  { title: "Custom cake requests", body: "Collect flavour, size, design and reference photos, then send a quote in one tap." },
  { title: "QR payments, verified by you", body: "Show your bank QR code. Customers send the JR number; your staff confirm it." },
  { title: "Daily production list", body: "Confirmed orders become tasks for your bakers, with deadlines and designs." },
];

export default function Home() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between px-5 py-5">
        <Logo />
        <ButtonLink href="/login" variant="ghost" size="sm">
          Log in
        </ButtonLink>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-5">
        <section className="py-14 sm:py-20">
          <p className="text-sm font-medium text-brand">For bakeries in all 20 Dzongkhags</p>
          <h1 className="mt-3 max-w-2xl text-4xl font-semibold tracking-tight sm:text-5xl">
            Run your bakery&apos;s orders from one simple place.
          </h1>
          <p className="mt-5 max-w-xl text-lg text-muted">
            {PLATFORM_NAME} gives your bakery an online ordering page, custom cake quotes, payment tracking in
            Ngultrum and a clear daily production list for your team.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <ButtonLink href="/signup" size="lg">
              Register your bakery
            </ButtonLink>
            <ButtonLink href="/login" variant="secondary" size="lg">
              Staff log in
            </ButtonLink>
            <ButtonLink href="/demo" variant="ghost" size="lg">
              See the demo →
            </ButtonLink>
          </div>
        </section>

        <section className="grid gap-4 pb-20 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <div key={f.title} className="rounded-2xl border border-line bg-surface p-6">
              <h2 className="font-semibold">{f.title}</h2>
              <p className="mt-2 text-muted">{f.body}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="border-t border-line py-6 text-center text-sm text-muted">
        © {PLATFORM_NAME} · Prices in Nu. · Bhutan time (BTT)
      </footer>
    </div>
  );
}
