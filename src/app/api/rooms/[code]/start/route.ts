// POST /api/rooms/ABCD/start  { playerId, token }  ->  { startedAt }
// Host only. Takes the room out of its lobby; pressing it twice does no harm.
import { cleanCode } from "@/lib/room";
import { authPlayer, fail } from "@/lib/room-server";
import { activePlayers, hostOf } from "@/lib/rules";
import { supabaseAdmin } from "@/lib/supabase-server";

export async function POST(request: Request, ctx: { params: Promise<{ code: string }> }) {
  const code = cleanCode((await ctx.params).code);
  if (!code) return fail("room-not-found", 404);

  const auth = await authPlayer(code, await request.json().catch(() => null));
  if (auth.refused) return auth.refused;
  const { room, players, me } = auth;

  if (hostOf(players)?.id !== me.id) return fail("not-host", 403);
  if (room.ended_at) return fail("ended", 409);
  if (room.started_at) return Response.json({ startedAt: room.started_at });
  if (activePlayers(players).length < 2) return fail("too-few-players", 409);

  const startedAt = new Date().toISOString();
  const updated = await supabaseAdmin()
    .from("rooms")
    .update({ started_at: startedAt })
    .eq("code", code)
    .is("started_at", null);
  if (updated.error) {
    console.error("start: update failed:", updated.error.message);
    return fail("failed", 500);
  }
  return Response.json({ startedAt });
}
