/** Words that can't be bakery slugs because they are platform routes. */
export const RESERVED_SLUGS = new Set([
  "app", "admin", "api", "login", "logout", "signup", "register", "pricing", "about", "contact",
  "help", "support", "terms", "privacy", "static", "public", "assets", "files", "_next", "order",
  "orders", "track", "dashboard", "settings", "www", "mail", "blog", "demo", "favicon.ico",
]);

/** "Sweet Café & Bakery" -> "sweet-cafe-bakery" */
export function slugify(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "");
}

export function isValidBakerySlug(slug: string): boolean {
  return /^[a-z0-9]([a-z0-9-]{1,38}[a-z0-9])$/.test(slug) && !RESERVED_SLUGS.has(slug);
}

/** "Sweet Cake House" -> "SCH"; "Druk" -> "DRUK"; 2–4 characters. */
export function orderPrefixFromName(name: string): string {
  const words = name.toUpperCase().replace(/[^A-Z0-9 ]/g, " ").split(/\s+/).filter(Boolean);
  const prefix = (words.length >= 2 ? words.map((w) => w[0]).join("") : (words[0] ?? "")).slice(0, 4);
  return prefix.length >= 2 ? prefix : "ORD";
}

/** 42, "SCH" -> "SCH-00042" */
export function formatOrderNo(prefix: string, n: number): string {
  return `${prefix}-${String(n).padStart(5, "0")}`;
}
