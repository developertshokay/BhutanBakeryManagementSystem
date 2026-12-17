import "server-only";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Uploaded images (product photos, cake reference photos, payment screenshots, QR codes, logos).
 * Stored on local disk under ./storage in development. Keys are random UUIDs, so they cannot be guessed.
 * Swap this module for S3/R2 in production; the rest of the app only deals with keys and URLs.
 */
const ROOT = path.resolve(process.env.STORAGE_DIR ?? "storage");
const MAX_BYTES = 3 * 1024 * 1024;
const EXT: Record<string, "jpg" | "png" | "webp"> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const FILE_MIME: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" };
const KEY_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;
const SAMPLE_RE = /^sample:\d{1,3}$/;

export class FileError extends Error {}

export function isStorageKey(key: string): boolean {
  return KEY_RE.test(key);
}

/** Saves a `data:image/...;base64,` URL and returns its storage key. */
export async function saveDataUrl(dataUrl: string): Promise<string> {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) throw new FileError("Only JPEG, PNG or WebP images can be uploaded.");
  const bytes = Buffer.from(m[2], "base64");
  if (bytes.length > MAX_BYTES) throw new FileError("Image is too large (max 3 MB).");
  const key = `${randomUUID()}.${EXT[m[1]]}`;
  await mkdir(ROOT, { recursive: true });
  await writeFile(path.join(ROOT, key), bytes);
  return key;
}

/**
 * Turns an image value sent by the browser into a storage key:
 * a new upload (data URL) is saved; an existing `/files/<key>` URL or a `sample:<hue>` placeholder is kept.
 */
export async function toStorageKey(value: string): Promise<string> {
  if (value.startsWith("data:")) return saveDataUrl(value);
  if (SAMPLE_RE.test(value)) return value;
  const key = value.startsWith("/files/") ? value.slice("/files/".length) : value;
  if (!isStorageKey(key)) throw new FileError("Unknown image.");
  return key;
}

/** Public URL for a storage key (placeholders pass through unchanged). */
export function fileUrl(key: string | null | undefined): string | undefined {
  if (!key) return undefined;
  if (SAMPLE_RE.test(key)) return key;
  return `/files/${key}`;
}

export async function readStoredFile(key: string): Promise<Buffer | null> {
  if (!isStorageKey(key)) return null;
  try {
    return await readFile(path.join(ROOT, key));
  } catch {
    return null;
  }
}
