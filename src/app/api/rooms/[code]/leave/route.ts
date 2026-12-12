// POST /api/rooms/ABCD/leave  { playerId, token }  ->  { ok: true }
// Marks the caller as gone. Their seat is skipped from now on, and the next one is host if they were.
import { cleanCode } from "@/lib/room";
import { authPlayer, endIfWon, fail } from "@/lib/room-server";
import { supabaseAdmin } from "@/lib/supabase-server";

export async function POST(request: Request, ctx: { params: Promise<{ code: string }> }) {
  const code = cleanCode((await ctx.params).code);
  if (!code) return fail("room-not-found", 404);

  const auth = await authPlayer(code, await request.json().catch(() => null));
  if (auth.refused) return auth.refused;
  if (auth.room.ended_at) return fail("ended", 409);

  const db = supabaseAdmin();
  const updated = await db
    .from("players")
    .update({ left_at: new Date().toISOString() })
    .eq("id", auth.me.id)
    .is("left_at", null);
  if (updated.error) {
    console.error("leave: update failed:", updated.error.message);
    return fail("failed", 500);
  }
  // Leaving a running game can leave one player standing.
  if (auth.room.started_at) {
    const moves = await db.from("moves").select("player_id, kind").eq("room_code", code);
    const after = auth.players.map((p) => (p.id === auth.me.id ? { ...p, left_at: "now" } : p));
    if (moves.data) await endIfWon(code, after, moves.data);
    else console.error("leave: reading moves failed:", moves.error.message);
  }
  return Response.json({ ok: true });
}
