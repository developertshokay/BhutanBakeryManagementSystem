import type { Metadata } from "next";
import { Suspense } from "react";
import { requirePlatformAdmin } from "@/server/auth/current";
import { BAKERY_STATUS_TRANSITIONS, listBakeries, platformCounts, type BakeryStatus } from "@/server/admin/bakeries";
import { setBakeryStatusAction } from "@/server/admin/actions";
import { formatDate } from "@/lib/time";
import { Badge, Card, Skeleton } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Super Admin" };

const STATUS_TONE: Record<BakeryStatus, "warn" | "ok" | "bad" | "neutral"> = {
  pending: "warn",
  active: "ok",
  suspended: "bad",
  deactivated: "neutral",
};
const ACTION_LABEL: Record<BakeryStatus, string> = {
  pending: "Set pending",
  active: "Activate",
  suspended: "Suspend",
  deactivated: "Deactivate",
};

export default function AdminPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <Bakeries />
    </Suspense>
  );
}

async function Bakeries() {
  await requirePlatformAdmin();
  const [list, counts] = await Promise.all([listBakeries(), platformCounts()]);

  const tiles = [
    { label: "Registered bakeries", value: counts.total },
    { label: "Active", value: counts.active ?? 0 },
    { label: "Awaiting activation", value: counts.pending ?? 0 },
    { label: "Suspended", value: counts.suspended ?? 0 },
  ];

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-semibold tracking-tight">Bakeries</h1>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => (
          <Card key={t.label} className="p-4">
            <p className="text-3xl font-semibold tabular-nums">{t.value}</p>
            <p className="mt-1 text-sm text-muted">{t.label}</p>
          </Card>
        ))}
      </div>

      <Card className="overflow-x-auto">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="border-b border-line text-muted">
            <tr>
              <th className="px-4 py-3 font-medium">Bakery</th>
              <th className="px-4 py-3 font-medium">Dzongkhag</th>
              <th className="px-4 py-3 font-medium">Owner</th>
              <th className="px-4 py-3 font-medium text-right">Orders</th>
              <th className="px-4 py-3 font-medium">Joined</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {list.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-muted">
                  No bakeries yet.
                </td>
              </tr>
            ) : null}
            {list.map((b) => (
              <tr key={b.id}>
                <td className="px-4 py-3">
                  <p className="font-medium">{b.name}</p>
                  <p className="text-muted">/{b.slug}</p>
                </td>
                <td className="px-4 py-3">{b.dzongkhag ?? "—"}</td>
                <td className="px-4 py-3">{b.owner}</td>
                <td className="px-4 py-3 text-right tabular-nums">{b.orders}</td>
                <td className="px-4 py-3">{formatDate(b.createdAt)}</td>
                <td className="px-4 py-3">
                  <Badge tone={STATUS_TONE[b.status]} className="capitalize">
                    {b.status}
                  </Badge>
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-2">
                    {BAKERY_STATUS_TRANSITIONS[b.status].map((to) => (
                      <form key={to} action={setBakeryStatusAction}>
                        <input type="hidden" name="bakeryId" value={b.id} />
                        <input type="hidden" name="status" value={to} />
                        <Button size="sm" variant={to === "active" ? "primary" : "secondary"}>
                          {ACTION_LABEL[to]}
                        </Button>
                      </form>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
