import type { CartLine, DemoState } from "../types";

export function cartLines(state: DemoState) {
  return state.cart.flatMap((l: CartLine) => {
    const p = state.products.find((x) => x.id === l.productId);
    if (!p) return [];
    const v = p.variants.find((x) => x.id === l.variantId);
    const unit = v?.price ?? p.price;
    return [{ ...l, product: p, variant: v, unit, total: unit * l.qty }];
  });
}

export function cartTotal(state: DemoState) {
  return cartLines(state).reduce((s, l) => s + l.total, 0);
}
