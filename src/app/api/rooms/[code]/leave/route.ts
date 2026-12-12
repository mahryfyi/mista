// POST /api/rooms/ABCD/leave  { playerId, token }  ->  { ok: true }
// Marks the caller as gone. Their seat is skipped from now on, and the next one is host if they were.
import { cleanCode } from "@/lib/room";
import { authPlayer, fail } from "@/lib/room-server";
import { supabaseAdmin } from "@/lib/supabase-server";

export async function POST(request: Request, ctx: { params: Promise<{ code: string }> }) {
  const code = cleanCode((await ctx.params).code);
  if (!code) return fail("room-not-found", 404);

  const auth = await authPlayer(code, await request.json().catch(() => null));
  if (auth.refused) return auth.refused;
  if (auth.room.ended_at) return fail("ended", 409);

  const updated = await supabaseAdmin()
    .from("players")
    .update({ left_at: new Date().toISOString() })
    .eq("id", auth.me.id)
    .is("left_at", null);
  if (updated.error) {
    console.error("leave: update failed:", updated.error.message);
    return fail("failed", 500);
  }
  return Response.json({ ok: true });
}
