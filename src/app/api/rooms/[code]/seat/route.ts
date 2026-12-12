// POST /api/rooms/ABCD/seat  { playerId, token }  ->  { ok: true }
// Is this device's key still the live one? 401 once the seat has been rejoined from another device.
import { cleanCode } from "@/lib/room";
import { authPlayer, fail } from "@/lib/room-server";

export async function POST(request: Request, ctx: { params: Promise<{ code: string }> }) {
  const code = cleanCode((await ctx.params).code);
  if (!code) return fail("room-not-found", 404);

  const auth = await authPlayer(code, await request.json().catch(() => null));
  return auth.refused ?? Response.json({ ok: true });
}
