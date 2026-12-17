"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { formatNu, parseNu, toNuInput } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/form";
import { useDemo } from "../store";
import { toast } from "../ui";
import type { Order } from "../types";

/** Staff send (or revise) a price for a custom cake request. */
export function QuotePanel({ order }: { order: Order }) {
  const { sendQuote } = useDemo();
  const c = order.cake!;
  const [amount, setAmount] = useState(c.quoteAmount ? toNuInput(c.quoteAmount) : "");
  const [deposit, setDeposit] = useState(c.deposit ? toNuInput(c.deposit) : "");
  const [notes, setNotes] = useState(c.quoteNotes ?? "");
  const [err, setErr] = useState("");

  if (c.quoteStatus === "accepted") {
    return (
      <p className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900">
        Customer accepted the quote of <strong>{formatNu(c.quoteAmount!)}</strong>. Once the advance of {formatNu(c.deposit ?? 0)} is verified, the
        order is confirmed automatically.
      </p>
    );
  }
  if (!["requested", "quoted"].includes(c.quoteStatus)) return null;

  return (
    <div className="mt-5 rounded-2xl border-2 border-dashed border-brand/40 bg-brand-soft/40 p-4">
      <p className="font-semibold">{c.quoteStatus === "quoted" ? "Quote sent — waiting for customer" : "Send a quote"}</p>
      {c.quoteStatus === "quoted" && c.quotedAt ? (
        <p className="text-xs text-muted">Sent {formatDateTime(new Date(c.quotedAt))}. You can revise it below.</p>
      ) : (
        <p className="text-xs text-muted">The customer sees the price and accepts or declines it on their order page.</p>
      )}
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field id="q-amt" label="Cake price (Nu.)">
          <Input
            id="q-amt"
            inputMode="decimal"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              const a = parseNu(e.target.value);
              if (a && !deposit) setDeposit(toNuInput(Math.round(a / 2 / 100) * 100));
            }}
            placeholder="e.g. 2500"
          />
        </Field>
        <Field id="q-dep" label="Advance required (Nu.)" hint="Usually 50%">
          <Input id="q-dep" inputMode="decimal" value={deposit} onChange={(e) => setDeposit(e.target.value)} />
        </Field>
      </div>
      <div className="mt-3">
        <Field id="q-notes" label="Note to customer (optional)">
          <Textarea id="q-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Price includes edible photo print" />
        </Field>
      </div>
      {err ? <p className="mt-2 text-sm text-bad">{err}</p> : null}
      <Button
        className="mt-3"
        onClick={() => {
          const a = parseNu(amount);
          const d = parseNu(deposit || "0");
          if (!a) return setErr("Enter the cake price");
          if (d === null || d > a) return setErr("Advance can't be more than the price");
          setErr("");
          sendQuote(order.id, { amount: a, deposit: d, notes });
          toast("Quote sent to customer");
        }}
      >
        <Send className="size-4" /> {c.quoteStatus === "quoted" ? "Update quote" : "Send quote"}
      </Button>
    </div>
  );
}
