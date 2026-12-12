// POST /api/rooms/ABCD/end  { playerId, token }  ->  { endedAt }
// Host only. The game is over for everyone; the chain stays readable.
import { cleanCode } from "@/lib/room";
import { authPlayer, fail } from "@/lib/room-server";
import { hostOf } from "@/lib/rules";
import { supabaseAdmin } from "@/lib/supabase-server";

export async function POST(request: Request, ctx: { params: Promise<{ code: string }> }) {
  const code = cleanCode((await ctx.params).code);
  if (!code) return fail("room-not-found", 404);

  const auth = await authPlayer(code, await request.json().catch(() => null));
  if (auth.refused) return auth.refused;
  const { room, players, me } = auth;

  if (hostOf(players)?.id !== me.id) return fail("not-host", 403);
  if (room.ended_at) return Response.json({ endedAt: room.ended_at });

  const endedAt = new Date().toISOString();
  const updated = await supabaseAdmin()
    .from("rooms")
    .update({ ended_at: endedAt, ended_by: me.id })
    .eq("code", code)
    .is("ended_at", null);
  if (updated.error) {
    console.error("end: update failed:", updated.error.message);
    return fail("failed", 500);
  }
  return Response.json({ endedAt });
}
