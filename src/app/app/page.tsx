import type { Metadata } from "next";
import { Suspense } from "react";
import { requireStaff } from "@/server/auth/current";
import { getOverview } from "@/server/bakery/overview";
import { can } from "@/lib/permissions";
import { formatDateTime } from "@/lib/time";
import { Badge, Card, Skeleton } from "@/components/ui/card";
import { FormAlert } from "@/components/ui/form";

export const metadata: Metadata = { title: "Overview" };

export default function OverviewPage({ searchParams }: PageProps<"/app">) {
  return (
    <div className="mx-auto max-w-4xl">
      <Suspense fallback={<OverviewSkeleton />}>
        <Overview searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Overview({ searchParams }: { searchParams: PageProps<"/app">["searchParams"] }) {
  const ctx = await requireStaff();
  const params = await searchParams;
  const data = await getOverview(ctx.bakery.id);
  const isOwner = can(ctx.role, "bakery.settings");

  const stats = [
    { label: "Orders due today", value: data.todayOrders },
    { label: "Waiting for confirmation", value: data.pendingOrders },
    { label: "Payments to verify", value: data.paymentsToVerify },
    { label: "Tasks due today", value: data.tasksDueToday },
  ];

  const checklist = [
    { done: data.setup.profile, title: "Add your address and opening hours", detail: "Shown on your ordering page." },
    { done: data.setup.products, title: "Add your menu", detail: "Products, sizes, prices and photos." },
    { done: data.setup.paymentQr, title: "Upload your bank QR code", detail: "Customers scan it to pay." },
    { done: data.setup.staff, title: "Add your staff", detail: "Managers, cashiers and bakers get their own logins." },
  ];
  const remaining = checklist.filter((c) => !c.done).length;

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm text-muted">{formatDateTime(new Date())}</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
          Kuzuzangpo, {ctx.user.name.split(" ")[0]}
        </h1>
      </div>

      {params.welcome ? (
        <FormAlert tone="ok">Your bakery has been created. Follow the steps below to get ready for orders.</FormAlert>
      ) : null}
      {params.denied ? <FormAlert>You don&apos;t have access to that page.</FormAlert> : null}

      {ctx.bakery.status === "pending" ? (
        <FormAlert tone="warn">
          <strong>Awaiting activation.</strong> Your ordering page goes live once our team activates your account. You
          can set up everything in the meantime.
        </FormAlert>
      ) : ctx.bakery.status === "suspended" ? (
        <FormAlert>
          <strong>Account suspended.</strong> Customers can&apos;t place orders right now. Please contact support.
        </FormAlert>
      ) : null}

      <section aria-labelledby="today" className="space-y-3">
        <h2 id="today" className="text-sm font-semibold uppercase tracking-wide text-muted">
          Today
        </h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {stats.map((s) => (
            <Card key={s.label} className="p-4">
              <p className="text-3xl font-semibold tabular-nums">{s.value}</p>
              <p className="mt-1 text-sm text-muted">{s.label}</p>
            </Card>
          ))}
        </div>
      </section>

      {isOwner && remaining > 0 ? (
        <section aria-labelledby="setup" className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h2 id="setup" className="text-sm font-semibold uppercase tracking-wide text-muted">
              Get ready for orders
            </h2>
            <span className="text-sm text-muted">
              {checklist.length - remaining} of {checklist.length} done
            </span>
          </div>
          <Card className="divide-y divide-line">
            {checklist.map((c) => (
              <div key={c.title} className="flex items-start gap-3 p-4">
                <span
                  aria-hidden
                  className={
                    c.done
                      ? "mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-ok text-xs text-white"
                      : "mt-0.5 size-6 shrink-0 rounded-full border-2 border-line"
                  }
                >
                  {c.done ? "✓" : null}
                </span>
                <div className="flex-1">
                  <p className={c.done ? "font-medium text-muted line-through" : "font-medium"}>{c.title}</p>
                  <p className="text-sm text-muted">{c.detail}</p>
                </div>
                {!c.done ? <Badge>Soon</Badge> : null}
                <span className="sr-only">{c.done ? "Done" : "Not done"}</span>
              </div>
            ))}
          </Card>
        </section>
      ) : null}
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-8 w-64" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <Skeleton className="h-64" />
    </div>
  );
}
