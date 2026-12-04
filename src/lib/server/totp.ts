// RFC 6238 TOTP (two-factor authentication) with zero dependencies.
// 6 digits, 30-second step, SHA-1 HMAC, ±1 step acceptance window.
// Secrets are base32, stored in the DB encrypted with a key derived from
// SESSION_SECRET (see encryptSecret/decryptSecret below).
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { env } from "@/lib/env";
import { db } from "@/lib/db";

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

export function base32Decode(s: string): Buffer {
  const clean = s.toUpperCase().replace(/=+$/, "").replace(/\s+/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const c of clean) {
    const idx = B32.indexOf(c);
    if (idx === -1) throw new Error("invalid base32 character");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** Random 20-byte (160-bit) TOTP secret, base32-encoded. */
export function generateTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

export function totpCode(secretB32: string, timestampMs = Date.now()): string {
  const counter = Math.floor(timestampMs / 1000 / 30);
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buf.writeUInt32BE(counter % 2 ** 32, 4);
  const hmac = createHmac("sha1", base32Decode(secretB32)).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const code =
    ((hmac[offset] & 0x7f) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
  return String(code % 10 ** 6).padStart(6, "0");
}

/** Verifies a 6-digit code with a ±1 step window, constant-time per candidate. */
export function verifyTotp(secretB32: string, code: string, window = 1): boolean {
  const normalize = code.replace(/\D/g, "");
  if (normalize.length !== 6) return false;
  let match = false;
  for (let w = -window; w <= window; w++) {
    const candidate = Buffer.from(totpCode(secretB32, Date.now() + w * 30000));
    const provided = Buffer.from(normalize);
    // OR-fold instead of early-return to keep timing uniform
    if (candidate.length === provided.length && timingSafeEqual(candidate, provided)) match = true;
  }
  return match;
}

export function otpauthUri(secretB32: string, email: string, issuer = "Dhara Naturals"): string {
  return `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(email)}?secret=${secretB32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

/* ——— secret encryption at rest (AES-256-GCM, SESSION_SECRET-derived key) ——— */

function encryptionKey(): Buffer {
  return createHash("sha256").update(`totp:${env.sessionSecret}`).digest();
}

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [iv.toString("base64"), tag.toString("base64"), enc.toString("base64")].join(":");
}

export function decryptSecret(stored: string): string {
  const [ivB64, tagB64, dataB64] = stored.split(":");
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(ivB64!, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64!, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(dataB64!, "base64")), decipher.final()]).toString("utf8");
}

/** Consume a login TOTP step once, across all server processes. */
export async function consumeLoginTotp(userId: string, encrypted: string, epoch: number, code: string): Promise<boolean> {
  const secret = decryptSecret(encrypted);
  const now = Math.floor(Date.now() / 30000);
  if (!/^\d{6}$/.test(code)) return false;
  let match = -1;
  for (let step = now-1; step <= now+1; step++) {
    if (timingSafeEqual(Buffer.from(totpCode(secret, step*30000)),Buffer.from(code))) match = Math.max(match,step);
  }
  if (match < 0) return false;
  const updated = await db.user.updateMany({where:{id:userId,isActive:true,totpEnabled:true,totpSecret:encrypted,sessionEpoch:epoch,totpLastStep:{lt:match}},data:{totpLastStep:match}});
  return updated.count === 1;
}
