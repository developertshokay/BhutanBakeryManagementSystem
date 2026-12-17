/**
 * Money is stored as whole chhetrum (integer). Nu. 1 = 100 chhetrum.
 * Never use floating point for stored amounts.
 */

const formatter = new Intl.NumberFormat("en-IN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 125050 -> "Nu. 1,250.50" */
export function formatNu(chhetrum: number): string {
  const sign = chhetrum < 0 ? "-" : "";
  return `${sign}Nu. ${formatter.format(Math.abs(chhetrum) / 100)}`;
}

/**
 * Parses user input like "1,250", "1250.5", "Nu. 1,250.50" into chhetrum.
 * Returns null for invalid input. Rejects more than 2 decimal places.
 */
export function parseNu(input: string): number | null {
  const cleaned = input.replace(/nu\.?/i, "").replace(/[,\s]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, frac = ""] = cleaned.split(".");
  const value = Number(whole) * 100 + Number(frac.padEnd(2, "0"));
  return Number.isSafeInteger(value) ? value : null;
}

/** For form default values: 125050 -> "1250.50" */
export function toNuInput(chhetrum: number): string {
  return (chhetrum / 100).toFixed(2);
}
