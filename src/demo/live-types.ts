import type { DemoState } from "./types";

/** What every live (database-backed) action returns to the browser. */
export type LiveResult = {
  /** Fresh data from the database; replaces what the browser shows. */
  state?: DemoState;
  /** Shown to the user when the action was refused or failed. */
  error?: string;
  /** Extra information to show after success (e.g. a temporary password). */
  notice?: string;
  /** For the shop: the private token of an order found by "Track order". */
  token?: string;
};
