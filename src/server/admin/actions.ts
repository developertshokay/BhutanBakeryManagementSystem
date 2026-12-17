"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePlatformAdmin } from "@/server/auth/current";
import { setBakeryStatus } from "./bakeries";

const schema = z.object({
  bakeryId: z.uuid(),
  status: z.enum(["pending", "active", "suspended", "deactivated"]),
});

export async function setBakeryStatusAction(formData: FormData): Promise<void> {
  const admin = await requirePlatformAdmin();
  const input = schema.parse({ bakeryId: formData.get("bakeryId"), status: formData.get("status") });
  await setBakeryStatus(admin.userId, input.bakeryId, input.status);
  revalidatePath("/admin");
}
