import { eq, or } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "@/server/db/pools";
import {
  bakeries,
  branches,
  DZONGKHAGS,
  memberships,
  platformAuditLog,
  userCredentials,
  users,
} from "@/server/db/schema";
import { hashPassword, MIN_PASSWORD_LENGTH } from "@/server/auth/password";
import { normalizeBhutanPhone } from "@/lib/phone";
import { isValidBakerySlug, orderPrefixFromName } from "@/lib/slug";

export const bakerySignupSchema = z.object({
  bakeryName: z.string().trim().min(2, "Enter your bakery's name").max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .refine(isValidBakerySlug, "Use 3–40 lowercase letters, numbers or dashes (some words are reserved)"),
  dzongkhag: z.enum(DZONGKHAGS, { error: "Choose your Dzongkhag" }),
  ownerName: z.string().trim().min(2, "Enter your name").max(80),
  phone: z
    .string()
    .transform((v, ctx) => {
      const p = normalizeBhutanPhone(v);
      if (!p) {
        ctx.addIssue({ code: "custom", message: "Enter a valid Bhutan phone number, e.g. 17123456" });
        return z.NEVER;
      }
      return p;
    }),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .transform((v) => (v === "" ? null : v))
    .pipe(z.email("Enter a valid email address").nullable()),
  password: z.string().min(MIN_PASSWORD_LENGTH, `Password must be at least ${MIN_PASSWORD_LENGTH} characters`).max(200),
});

export type BakerySignupInput = z.input<typeof bakerySignupSchema>;

export class SignupError extends Error {
  constructor(
    public field: "slug" | "phone" | "email",
    message: string,
  ) {
    super(message);
  }
}

/**
 * Registers a new bakery and its owner account.
 * The bakery starts as `pending`: the owner can set it up straight away,
 * and the storefront goes live when the platform team activates it.
 */
export async function registerBakery(db: Db, raw: BakerySignupInput) {
  const input = bakerySignupSchema.parse(raw);
  const passwordHash = await hashPassword(input.password);

  return db.transaction(async (tx) => {
    const [slugTaken] = await tx.select({ id: bakeries.id }).from(bakeries).where(eq(bakeries.slug, input.slug)).limit(1);
    if (slugTaken) throw new SignupError("slug", "This web address is already taken");

    const existing = await tx
      .select({ email: users.email, phone: users.phone })
      .from(users)
      .where(input.email ? or(eq(users.phone, input.phone), eq(users.email, input.email)) : eq(users.phone, input.phone));
    if (existing.some((u) => u.phone === input.phone))
      throw new SignupError("phone", "An account with this phone number already exists. Please log in.");
    if (input.email && existing.some((u) => u.email === input.email))
      throw new SignupError("email", "An account with this email already exists. Please log in.");

    const [user] = await tx
      .insert(users)
      .values({ name: input.ownerName, phone: input.phone, email: input.email })
      .returning({ id: users.id });
    await tx.insert(userCredentials).values({ userId: user.id, passwordHash });

    const [bakery] = await tx
      .insert(bakeries)
      .values({
        slug: input.slug,
        name: input.bakeryName,
        dzongkhag: input.dzongkhag,
        phone: input.phone,
        email: input.email,
        orderPrefix: orderPrefixFromName(input.bakeryName),
        status: "pending",
      })
      .returning({ id: bakeries.id, slug: bakeries.slug });

    await tx.insert(branches).values({ bakeryId: bakery.id, name: "Main branch", isMain: true });
    await tx.insert(memberships).values({ bakeryId: bakery.id, userId: user.id, role: "owner" });
    await tx.insert(platformAuditLog).values({
      actorUserId: user.id,
      action: "bakery.registered",
      bakeryId: bakery.id,
      data: { name: input.bakeryName, dzongkhag: input.dzongkhag },
    });

    return { userId: user.id, bakeryId: bakery.id, slug: bakery.slug };
  });
}
