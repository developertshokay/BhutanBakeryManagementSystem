"use client";

import { useState } from "react";
import { LifeBuoy, Send } from "lucide-react";
import { useDemo } from "@/demo/store";
import { EmptyState, PageHeader, Segmented, Tag, toast } from "@/demo/ui";
import type { Ticket } from "@/demo/types";
import { formatDateTime } from "@/lib/time";
import { formatBhutanPhone } from "@/lib/phone";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Select, Textarea } from "@/components/ui/form";

const STATUS_TONE = { open: "warn", in_progress: "brand", resolved: "ok" } as const;
const STATUS_LABEL = { open: "Open", in_progress: "In progress", resolved: "Resolved" } as const;

export default function Support() {
  const { state } = useDemo();
  const [tab, setTab] = useState<"open" | "resolved">("open");
  const tickets = state.platform.tickets.filter((t) => (tab === "open" ? t.status !== "resolved" : t.status === "resolved"));
  const [selected, setSelected] = useState<string | null>(tickets[0]?.id ?? null);
  const t = state.platform.tickets.find((x) => x.id === selected);

  return (
    <div>
      <PageHeader title="Support requests" description="Questions and problems sent by bakeries from their dashboard." />
      <Segmented
        value={tab}
        onChange={(v) => {
          setTab(v);
          setSelected(null);
        }}
        className="mb-4"
        options={[
          { value: "open", label: "Open", count: state.platform.tickets.filter((x) => x.status !== "resolved").length },
          { value: "resolved", label: "Resolved" },
        ]}
      />
      {tickets.length === 0 ? (
        <EmptyState icon={<LifeBuoy className="size-8" />} title="No requests here" />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[360px_1fr] lg:items-start">
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {tickets.map((x) => (
              <li key={x.id}>
                <button onClick={() => setSelected(x.id)} className={cn("block w-full px-4 py-3 text-left hover:bg-canvas", x.id === selected && "bg-brand-soft/60")}>
                  <p className="flex items-center justify-between gap-2">
                    <span className="truncate font-medium">{x.subject}</span>
                    {x.priority === "high" ? <Tag tone="bad">High</Tag> : null}
                  </p>
                  <p className="text-sm text-muted">{state.platform.bakeries.find((b) => b.id === x.bakeryId)?.name}</p>
                  <p className="text-xs text-muted">{formatDateTime(new Date(x.createdAt))}</p>
                </button>
              </li>
            ))}
          </ul>
          {t ? <TicketView key={t.id} t={t} /> : <EmptyState title="Select a request" />}
        </div>
      )}
    </div>
  );
}

function TicketView({ t }: { t: Ticket }) {
  const { state, replyTicket, setTicketStatus } = useDemo();
  const [reply, setReply] = useState("");
  const b = state.platform.bakeries.find((x) => x.id === t.bakeryId);
  return (
    <section className="rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{t.subject}</h2>
          <p className="text-sm text-muted">
            {b?.name} · {b?.owner} · {b ? formatBhutanPhone(b.phone) : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Tag tone={STATUS_TONE[t.status]}>{STATUS_LABEL[t.status]}</Tag>
          <Select value={t.status} onChange={(e) => setTicketStatus(t.id, e.target.value as Ticket["status"])} className="h-9 w-auto text-sm" aria-label="Status">
            <option value="open">Open</option>
            <option value="in_progress">In progress</option>
            <option value="resolved">Resolved</option>
          </Select>
        </div>
      </div>
      <div className="mt-5 space-y-3">
        <div className="rounded-2xl bg-canvas p-4">
          <p className="text-xs text-muted">
            {b?.owner} · {formatDateTime(new Date(t.createdAt))}
          </p>
          <p className="mt-1">{t.body}</p>
        </div>
        {t.replies.map((r, i) => (
          <div key={i} className="ml-8 rounded-2xl bg-brand-soft p-4">
            <p className="text-xs text-muted">
              {r.by} · {formatDateTime(new Date(r.at))}
            </p>
            <p className="mt-1">{r.body}</p>
          </div>
        ))}
      </div>
      {t.status !== "resolved" ? (
        <div className="mt-5 space-y-2">
          <Textarea value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply…" aria-label="Reply" />
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                setTicketStatus(t.id, "resolved");
                toast("Marked resolved");
              }}
            >
              Mark resolved
            </Button>
            <Button
              disabled={!reply.trim()}
              onClick={() => {
                replyTicket(t.id, reply.trim());
                setReply("");
                toast("Reply sent");
              }}
            >
              <Send className="size-4" /> Send reply
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
