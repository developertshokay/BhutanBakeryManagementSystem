import Link from "next/link";
import { PLATFORM_NAME } from "@/lib/platform";

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2 font-semibold tracking-tight text-ink">
      <span aria-hidden className="grid size-8 place-items-center rounded-lg bg-brand text-white text-sm">
        B
      </span>
      {PLATFORM_NAME}
    </Link>
  );
}
