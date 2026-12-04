import { getSessionUser, json, guarded } from "@/lib/server/auth";

export async function GET() {
  return guarded(async () => {
    const user = await getSessionUser();
    if (!user) return json({ user: null }, 401);
    return json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        joinedAt: user.createdAt,
      },
    });
  });
}
