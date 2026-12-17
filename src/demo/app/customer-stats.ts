import { isSale, paymentSummary } from "../logic";
import type { DemoState } from "../types";

export function customerStats(state: DemoState) {
  const map = new Map<string, { orders: number; spent: number; last?: string; balance: number }>();
  for (const o of state.orders) {
    const m = map.get(o.customerId) ?? { orders: 0, spent: 0, balance: 0 };
    if (isSale(o)) {
      m.orders += 1;
      m.spent += o.total;
      if (!m.last || o.requiredAt > m.last) m.last = o.requiredAt;
      if (o.status !== "completed") m.balance += paymentSummary(o, state.payments).balance;
    }
    map.set(o.customerId, m);
  }
  return map;
}
