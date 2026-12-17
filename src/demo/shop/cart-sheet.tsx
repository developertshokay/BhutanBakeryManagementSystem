"use client";

import Link from "@/demo/nav-shim";
import { Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import { formatNu } from "@/lib/money";
import { buttonClass } from "@/components/ui/button";
import { useDemo } from "../store";
import { Modal, ProductThumb } from "../ui";
import { cartLines, cartTotal } from "./cart";

export function CartSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { state, setCartQty } = useDemo();
  const lines = cartLines(state);
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Your cart"
      footer={
        lines.length ? (
          <Link href="/demo/shop/checkout" onClick={onClose} className={buttonClass("primary", "lg", "w-full sm:w-auto")}>
            Checkout · {formatNu(cartTotal(state))}
          </Link>
        ) : undefined
      }
    >
      {lines.length === 0 ? (
        <div className="py-10 text-center text-muted">
          <ShoppingBag className="mx-auto mb-2 size-8" />
          Your cart is empty.
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {lines.map((l) => (
            <li key={l.key} className="flex items-center gap-3 py-3">
              <ProductThumb product={l.product} className="size-14 shrink-0 rounded-xl" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{l.product.name}</p>
                <p className="text-sm text-muted">
                  {l.variant ? `${l.variant.name} · ` : ""}
                  {formatNu(l.unit)}
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-xl border border-line">
                <button className="grid size-9 place-items-center" onClick={() => setCartQty(l.key, l.qty - 1)} aria-label="Remove one">
                  {l.qty === 1 ? <Trash2 className="size-4 text-bad" /> : <Minus className="size-4" />}
                </button>
                <span className="w-6 text-center tabular-nums">{l.qty}</span>
                <button className="grid size-9 place-items-center" onClick={() => setCartQty(l.key, l.qty + 1)} aria-label="Add one">
                  <Plus className="size-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
