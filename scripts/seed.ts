/**
 * Development seed: a platform admin and one active demo bakery with staff and a menu.
 * Safe to run more than once. NEVER run against production.
 *   pnpm db:seed
 */
import "dotenv/config";
import { eq } from "drizzle-orm";
import { createDb } from "../src/server/db/pools";
import {
  bakeries,
  categories,
  memberships,
  products,
  productVariants,
  userCredentials,
  users,
} from "../src/server/db/schema";
import { hashPassword } from "../src/server/auth/password";
import { registerBakery } from "../src/server/platform/signup";

const PASSWORD = process.env.SEED_PASSWORD ?? "bakery-demo-123";

async function main() {
  if (process.env.NODE_ENV === "production") throw new Error("Refusing to seed in production");
  const { db, pool } = createDb(process.env.DATABASE_ADMIN_URL!, 2);
  const hash = await hashPassword(PASSWORD);

  async function ensureUser(name: string, phone: string, isPlatformAdmin = false) {
    const [found] = await db.select({ id: users.id }).from(users).where(eq(users.phone, phone));
    if (found) return found.id;
    const [u] = await db.insert(users).values({ name, phone, isPlatformAdmin }).returning({ id: users.id });
    await db.insert(userCredentials).values({ userId: u.id, passwordHash: hash });
    return u.id;
  }

  await ensureUser("Platform Admin", "+97517000001", true);

  let [bakery] = await db.select({ id: bakeries.id }).from(bakeries).where(eq(bakeries.slug, "druk-sweets"));
  if (!bakery) {
    const r = await registerBakery(db, {
      bakeryName: "Druk Sweets",
      slug: "druk-sweets",
      dzongkhag: "Thimphu",
      ownerName: "Pema Choden",
      phone: "17000002",
      email: "",
      password: PASSWORD,
    });
    bakery = { id: r.bakeryId };
    await db
      .update(bakeries)
      .set({
        status: "active",
        tagline: "Fresh cakes and breads, baked every morning in Thimphu",
        address: "Norzin Lam, Thimphu",
        deliveryEnabled: true,
        deliveryFee: 10000,
        openingHours: Object.fromEntries(
          (["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const).map((d) => [
            d,
            { open: "08:00", close: "20:00", closed: d === "sun" },
          ]),
        ) as never,
      })
      .where(eq(bakeries.id, bakery.id));

    for (const [name, phone, role] of [
      ["Karma Wangdi", "+97517000003", "cashier"],
      ["Sonam Dorji", "+97517000004", "baker"],
    ] as const) {
      const userId = await ensureUser(name, phone);
      await db.insert(memberships).values({ bakeryId: bakery.id, userId, role });
    }

    const menu: { category: string; items: { name: string; price: number; variants?: [string, number][]; special?: boolean }[] }[] = [
      {
        category: "Cakes",
        items: [
          { name: "Black Forest Cake", price: 90000, variants: [["1 lb", 90000], ["2 lb", 170000], ["3 lb", 250000]], special: true },
          { name: "Chocolate Truffle Cake", price: 110000, variants: [["1 lb", 110000], ["2 lb", 210000]] },
          { name: "Fresh Fruit Cake", price: 100000, variants: [["1 lb", 100000], ["2 lb", 190000]] },
        ],
      },
      { category: "Pastries", items: [{ name: "Chocolate Éclair", price: 6000 }, { name: "Pineapple Pastry", price: 5500 }] },
      { category: "Bread", items: [{ name: "Milk Bread Loaf", price: 6500 }, { name: "Whole Wheat Loaf", price: 8000 }] },
      { category: "Cookies", items: [{ name: "Butter Cookies (250 g)", price: 15000 }, { name: "Choco Chip Cookies (250 g)", price: 18000 }] },
    ];

    for (const [ci, group] of menu.entries()) {
      const [cat] = await db
        .insert(categories)
        .values({ bakeryId: bakery.id, name: group.category, slug: group.category.toLowerCase(), sortOrder: ci })
        .returning({ id: categories.id });
      for (const [pi, item] of group.items.entries()) {
        const [p] = await db
          .insert(products)
          .values({
            bakeryId: bakery.id,
            categoryId: cat.id,
            name: item.name,
            slug: item.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
            price: item.price,
            isDailySpecial: item.special ?? false,
            sortOrder: pi,
          })
          .returning({ id: products.id });
        for (const [vi, [vname, vprice]] of (item.variants ?? []).entries()) {
          await db.insert(productVariants).values({ bakeryId: bakery.id, productId: p.id, name: vname, price: vprice, sortOrder: vi });
        }
      }
    }
  }

  console.log(`✓ Seeded. Password for all demo accounts: ${PASSWORD}
  Super Admin ........ 17000001  -> /admin
  Owner (Druk Sweets)  17000002  -> /app
  Cashier ............ 17000003
  Baker .............. 17000004`);
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
