/**
 * Bhutan mobile numbers: 8 digits starting with 17 (B-Mobile) or 77 (TashiCell).
 * Landlines: 7 digits (e.g. 02-xxxxxx). Stored as "+975" + national digits.
 */
export function normalizeBhutanPhone(input: string): string | null {
  let digits = input.replace(/[\s\-().]/g, "");
  if (digits.startsWith("+975")) digits = digits.slice(4);
  else if (digits.startsWith("00975")) digits = digits.slice(5);
  else if (digits.startsWith("975") && digits.length > 9) digits = digits.slice(3);
  if (!/^\d+$/.test(digits)) return null;

  if (/^(17|77)\d{6}$/.test(digits)) return `+975${digits}`; // mobile
  const landline = digits.replace(/^0/, ""); // e.g. 02-322222 -> 2322222
  if (/^[2-8]\d{6}$/.test(landline)) return `+975${landline}`;
  return null;
}

/** "+97517123456" -> "17 12 34 56" */
export function formatBhutanPhone(stored: string): string {
  const national = stored.replace(/^\+975/, "");
  if (national.length === 8) return national.replace(/(\d{2})(\d{2})(\d{2})(\d{2})/, "$1 $2 $3 $4");
  return national;
}
