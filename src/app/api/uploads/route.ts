// Authenticated photograph uploads (returns, reviews, complaints).
// Production: Vercel Blob object storage (BLOB_READ_WRITE_TOKEN) with
// unguessable random pathnames. Development fallback: local filesystem
// (public/uploads) — never used in production because the token is required
// there. Validation: session required, MIME whitelist, 5 MB limit.
import { json, guarded, requireUser } from "@/lib/server/auth";
import { env } from "@/lib/env";
import { audit } from "@/lib/server/audit";
import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp"] as const;
const MAX_BYTES = 5 * 1024 * 1024;
const PURPOSES = ["returns", "reviews", "complaints"] as const;

const schema = z.object({
  purpose: z.enum(PURPOSES),
  photo: z.string().regex(/^data:image\/(jpeg|png|webp);base64,/),
});

/** Parses a data URL into { mime, ext, buffer } with strict validation. */
function parseDataUrl(dataUrl: string): { mime: string; ext: string; buf: Buffer } {
  const match = /^data:(image\/[a-z+]+);base64,(.+)$/.exec(dataUrl);
  if (!match) throw new Error("Unsupported file format");
  const mime = match[1];
  if (!ALLOWED_MIME.includes(mime as (typeof ALLOWED_MIME)[number]))
    throw new Error("Only JPG, PNG and WebP photos are accepted");
  const buf = Buffer.from(match[2], "base64");
  if (buf.length === 0) throw new Error("Empty file");
  if (buf.length > MAX_BYTES) throw new Error("Photo must be under 5 MB");
  // Magic-byte sanity check (not just trusting the data URL label).
  const isJpg = buf[0] === 0xff && buf[1] === 0xd8;
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isWebp = buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP";
  if (mime === "image/jpeg" && !isJpg) throw new Error("File is not a valid JPEG");
  if (mime === "image/png" && !isPng) throw new Error("File is not a valid PNG");
  if (mime === "image/webp" && !isWebp) throw new Error("File is not a valid WebP");
  const ext = mime === "image/jpeg" ? "jpg" : mime === "image/png" ? "png" : "webp";
  return { mime, ext, buf };
}

export async function POST(req: Request) {
  return guarded(async () => {
    const user = await requireUser();
    const parsed = schema.safeParse(await req.json().catch(() => null));
    if (!parsed.success)
      return json({ error: "Attach a JPG, PNG or WebP photo (under 5 MB)" }, 400);

    let file;
    try {
      file = parseDataUrl(parsed.data.photo);
    } catch (e) {
      return json({ error: (e as Error).message }, 400);
    }

    const name = `${user.id.slice(-6)}-${randomBytes(8).toString("hex")}.${file.ext}`;

    // Production path: Vercel Blob object storage.
    if (env.blobEnabled) {
      const { put } = await import("@vercel/blob");
      const blob = await put(`${parsed.data.purpose}/${name}`, file.buf, {
        access: "public",
        contentType: file.mime,
        addRandomSuffix: false,
      });
      await audit(user, "upload.blob", "file", name, { after: { purpose: parsed.data.purpose, size: file.buf.length } });
      return json({ ok: true, url: blob.url, storage: "blob" }, 201);
    }

    // Development fallback: local filesystem (writable in dev only).
    if (env.isProduction)
      return json({ error: "Cloud storage is not configured (BLOB_READ_WRITE_TOKEN missing)" }, 503);
    const dir = path.join(process.cwd(), "public", "uploads", parsed.data.purpose);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, name), file.buf);
    await audit(user, "upload.local", "file", name, { after: { purpose: parsed.data.purpose, size: file.buf.length } });
    return json({ ok: true, url: `/uploads/${parsed.data.purpose}/${name}`, storage: "local" }, 201);
  });
}

// Reference for GET consumers (photos are public URLs; no listing endpoint).
export async function GET() {
  return guarded(async () => {
    await requireUser();
    return json({ enabled: env.blobEnabled ? "blob" : env.isProduction ? "none" : "local" });
  });
}
