"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { CakeSlice, Cookie, Croissant, Sandwich, Sparkles, X, ImagePlus, CheckCircle2, Dessert } from "lucide-react";
import type { OrderStatus, PaymentStatus, QuoteStatus } from "@/lib/demo-enums";
import { ORDER_STATUS_LABELS } from "@/lib/order-status";
import { cn } from "@/lib/cn";
import type { Art } from "./types";

/* ---------------- badges ---------------- */

const ORDER_TONE: Record<OrderStatus, string> = {
  pending: "bg-amber-50 text-amber-800 ring-amber-200",
  confirmed: "bg-sky-50 text-sky-800 ring-sky-200",
  preparing: "bg-violet-50 text-violet-800 ring-violet-200",
  ready: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  completed: "bg-stone-100 text-stone-700 ring-stone-200",
  cancelled: "bg-stone-100 text-stone-500 ring-stone-200",
  rejected: "bg-red-50 text-red-700 ring-red-200",
};

const pill = "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset";

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={cn(pill, ORDER_TONE[status])}>{ORDER_STATUS_LABELS[status]}</span>;
}

export const PAYMENT_LABELS: Record<PaymentStatus, string> = {
  unpaid: "Unpaid",
  submitted: "Payment submitted",
  partially_paid: "Partially paid",
  paid: "Paid",
  refunded: "Refunded",
};
const PAY_TONE: Record<PaymentStatus, string> = {
  unpaid: "bg-red-50 text-red-700 ring-red-200",
  submitted: "bg-amber-50 text-amber-800 ring-amber-200",
  partially_paid: "bg-sky-50 text-sky-800 ring-sky-200",
  paid: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  refunded: "bg-stone-100 text-stone-600 ring-stone-200",
};
export function PaymentBadge({ status }: { status: PaymentStatus }) {
  return <span className={cn(pill, PAY_TONE[status])}>{PAYMENT_LABELS[status]}</span>;
}

export const QUOTE_LABELS: Record<QuoteStatus, string> = {
  requested: "Needs quote",
  quoted: "Quote sent",
  accepted: "Quote accepted",
  declined: "Declined by customer",
  rejected: "Rejected",
  expired: "Expired",
};
const QUOTE_TONE: Record<QuoteStatus, string> = {
  requested: "bg-amber-50 text-amber-800 ring-amber-200",
  quoted: "bg-sky-50 text-sky-800 ring-sky-200",
  accepted: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  declined: "bg-stone-100 text-stone-600 ring-stone-200",
  rejected: "bg-red-50 text-red-700 ring-red-200",
  expired: "bg-stone-100 text-stone-600 ring-stone-200",
};
export function QuoteBadge({ status }: { status: QuoteStatus }) {
  return <span className={cn(pill, QUOTE_TONE[status])}>{QUOTE_LABELS[status]}</span>;
}

export function Tag({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "brand" | "warn" | "bad" | "ok" }) {
  const tones = {
    neutral: "bg-stone-100 text-stone-700 ring-stone-200",
    brand: "bg-brand-soft text-brand-dark ring-orange-200",
    warn: "bg-amber-50 text-amber-800 ring-amber-200",
    bad: "bg-red-50 text-red-700 ring-red-200",
    ok: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  };
  return <span className={cn(pill, tones[tone])}>{children}</span>;
}

/* ---------------- product artwork (placeholder photos) ---------------- */

const ART_ICON: Record<Art, typeof CakeSlice> = {
  cake: CakeSlice,
  cupcake: Dessert,
  pastry: Croissant,
  bread: Sandwich,
  cookie: Cookie,
  custom: Sparkles,
};

export function ProductArt({ art, hue, className, iconClass }: { art: Art; hue: number; className?: string; iconClass?: string }) {
  const Icon = ART_ICON[art];
  return (
    <div
      className={cn("relative grid place-items-center overflow-hidden", className)}
      style={{
        background: `radial-gradient(circle at 30% 25%, hsl(${hue} 85% 92%), hsl(${hue} 60% 80%) 55%, hsl(${(hue + 20) % 360} 45% 68%))`,
      }}
    >
      <div className="absolute -right-6 -bottom-6 size-24 rounded-full bg-white/25" />
      <div className="absolute -left-4 -top-4 size-14 rounded-full bg-white/30" />
      <Icon className={cn("relative size-1/3 text-white drop-shadow-sm", iconClass)} strokeWidth={1.4} aria-hidden />
    </div>
  );
}

/** A product photo, or its placeholder artwork. */
export function ProductThumb({ product, className }: { product: { art: Art; hue: number; images?: string[]; name: string }; className?: string }) {
  const src = product.images?.[0];
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={product.name} className={cn("object-cover", className)} />;
  }
  return <ProductArt art={product.art} hue={product.hue} className={className} />;
}

/** Uploaded image (data URL) or a "sample:<hue>" placeholder. */
export function RefImage({ src, className }: { src: string; className?: string }) {
  if (src.startsWith("sample:")) return <ProductArt art="custom" hue={Number(src.slice(7))} className={className} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="Reference" className={cn("object-cover", className)} />;
}

/* ---------------- sample QR code ---------------- */

function QrFinder({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <rect x={x} y={y} width={7} height={7} fill="#1f1a17" />
      <rect x={x + 1} y={y + 1} width={5} height={5} fill="#fff" />
      <rect x={x + 2} y={y + 2} width={3} height={3} fill="#1f1a17" />
    </g>
  );
}

export function FakeQr({ seed, className }: { seed: string; className?: string }) {
  const n = 25;
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const cells: [number, number][] = [];
  const finder = (x: number, y: number) =>
    (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      if (finder(x, y)) continue;
      h = (h * 1103515245 + 12345) >>> 0;
      if ((h >>> 16) & 1) cells.push([x, y]);
    }
  return (
    <svg viewBox={`-2 -2 ${n + 4} ${n + 4}`} className={className} role="img" aria-label="Payment QR code (sample)">
      <rect x={-2} y={-2} width={n + 4} height={n + 4} fill="#fff" />
      {cells.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#1f1a17" />
      ))}
      <QrFinder x={0} y={0} />
      <QrFinder x={n - 7} y={0} />
      <QrFinder x={0} y={n - 7} />
    </svg>
  );
}

/* ---------------- layout pieces ---------------- */

export function PageHeader({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description ? <p className="mt-1 text-muted">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="grid place-items-center rounded-2xl border border-dashed border-line bg-surface px-6 py-14 text-center">
      {icon ? <div className="mb-3 text-muted">{icon}</div> : null}
      <p className="font-medium">{title}</p>
      {body ? <p className="mt-1 max-w-sm text-sm text-muted">{body}</p> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  className,
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: ReactNode; count?: number }[];
  className?: string;
}) {
  return (
    <div role="tablist" className={cn("flex gap-1 overflow-x-auto rounded-xl bg-stone-200/60 p-1", className)}>
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
            o.value === value ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
          )}
        >
          {o.label}
          {o.count !== undefined ? (
            <span className={cn("rounded-full px-1.5 text-xs tabular-nums", o.value === value ? "bg-brand-soft text-brand-dark" : "bg-stone-300/60")}>
              {o.count}
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  const hue = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  return (
    <span
      aria-hidden
      className={cn("grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold text-white", className)}
      style={{ background: `hsl(${hue} 45% 45%)` }}
    >
      {name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
    </span>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn("relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors", checked ? "bg-ok" : "bg-stone-300")}
    >
      <span className={cn("inline-block size-5 rounded-full bg-white shadow transition-transform", checked ? "translate-x-5.5" : "translate-x-0.5")} />
    </button>
  );
}

/* ---------------- modal ---------------- */

export function Modal({
  open,
  onClose,
  title,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        className={cn(
          "relative flex max-h-[92vh] w-full flex-col rounded-t-3xl bg-surface shadow-2xl sm:rounded-3xl",
          wide ? "sm:max-w-2xl" : "sm:max-w-lg",
        )}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 id={id} className="text-lg font-semibold">
            {title}
          </h2>
          <button onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-black/5" aria-label="Close">
            <X className="size-5" />
          </button>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer ? <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div> : null}
      </div>
    </div>
  );
}

/* ---------------- toast ---------------- */

type ToastMsg = { id: number; text: string; tone: "ok" | "error" | "info" };
const listeners = new Set<(t: ToastMsg, ms: number) => void>();
/** Shows a short message. Errors and info (e.g. a temporary password) stay on screen longer. */
export function toast(text: string, opts: { tone?: ToastMsg["tone"]; ms?: number } = {}) {
  const tone = opts.tone ?? "ok";
  const t = { id: Date.now() + Math.random(), text, tone };
  listeners.forEach((l) => l(t, opts.ms ?? (tone === "ok" ? 3200 : tone === "error" ? 6000 : 15000)));
}
export function Toaster() {
  const [items, setItems] = useState<ToastMsg[]>([]);
  useEffect(() => {
    const l = (t: ToastMsg, ms: number) => {
      setItems((s) => [...s, t]);
      setTimeout(() => setItems((s) => s.filter((x) => x.id !== t.id)), ms);
    };
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 md:bottom-6">
      {items.map((t) => (
        <div
          key={t.id}
          role={t.tone === "error" ? "alert" : undefined}
          className={cn(
            "pointer-events-auto flex max-w-lg items-start gap-2 rounded-xl px-4 py-2.5 text-sm text-white shadow-lg",
            t.tone === "error" ? "bg-red-700" : "bg-ink",
          )}
        >
          {t.tone === "error" ? <X className="mt-0.5 size-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-400" />}
          <span className="select-text">{t.text}</span>
        </div>
      ))}
    </div>
  );
}

/* ---------------- image upload (kept small for browser storage) ---------------- */

export function ImagePicker({
  onPick,
  label = "Add photo",
  className,
}: {
  onPick: (dataUrl: string) => void;
  label?: string;
  className?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.click()}
        className={cn(
          "flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-line text-sm text-muted hover:border-brand hover:text-brand",
          className,
        )}
      >
        <ImagePlus className="size-5" />
        {label}
      </button>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) onPick(await shrinkImage(f));
          e.target.value = "";
        }}
      />
    </>
  );
}

async function shrinkImage(file: File, max = 640): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.72);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function Stat({ label, value, sub, icon }: { label: string; value: ReactNode; sub?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="min-w-0 rounded-2xl border border-line bg-surface p-3 sm:p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="min-w-0 text-sm wrap-anywhere text-muted">{label}</p>
        {icon ? <span className="shrink-0 text-muted">{icon}</span> : null}
      </div>
      <p className="mt-2 text-lg font-semibold wrap-anywhere tabular-nums tracking-tight sm:text-2xl">{value}</p>
      {sub ? <p className="mt-0.5 text-xs text-muted">{sub}</p> : null}
    </div>
  );
}
