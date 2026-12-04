import { clearSessionCookie, json } from "@/lib/server/auth";

export async function POST() {
  const res = json({ ok: true });
  clearSessionCookie(res);
  return res;
}
