import { clearSessionCookie, json, getSessionUser, revokeAllSessions, guarded } from "@/lib/server/auth";

export async function POST() {
  return guarded(async () => {
    const user = await getSessionUser(true);
    if (user) await revokeAllSessions(user.id);
    const res = json({ ok: true });
    clearSessionCookie(res);
    return res;
  });
}
