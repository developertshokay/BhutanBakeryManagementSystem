import { FILE_MIME, readStoredFile } from "@/server/files";

/** Serves uploaded images. Keys are unguessable UUIDs; files never change, so they cache forever. */
export async function GET(_req: Request, ctx: RouteContext<"/files/[key]">) {
  const { key } = await ctx.params;
  const data = await readStoredFile(key);
  if (!data) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": FILE_MIME[key.split(".").pop() ?? ""] ?? "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
