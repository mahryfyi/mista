// POST /api/rooms/ABCD/rejoin/answer  { playerId, token, requestId, approve }  ->  { ok: true }
// Another player in the room lets the asker in, or doesn't.
import { cleanCode } from "@/lib/room";
import { UUID, authPlayer, fail } from "@/lib/room-server";
import { supabaseAdmin } from "@/lib/supabase-server";

export async function POST(request: Request, ctx: { params: Promise<{ code: string }> }) {
  const code = cleanCode((await ctx.params).code);
  if (!code) return fail("room-not-found", 404);

  const body = await request.json().catch(() => null);
  const auth = await authPlayer(code, body);
  if (auth.refused) return auth.refused;
  if (auth.room.ended_at) return fail("ended", 409);
  const { requestId, approve } = body;
  if (typeof requestId !== "string" || !UUID.test(requestId) || typeof approve !== "boolean") {
    return fail("bad-request", 400);
  }

  const db = supabaseAdmin();
  const asked = await db
    .from("rejoin_requests")
    .select("player_id")
    .eq("id", requestId)
    .eq("room_code", code)
    .maybeSingle();
  if (!asked.data) return fail("no-request", 404);
  // Your own seat is not yours to hand over: it takes someone else.
  if (asked.data.player_id === auth.me.id) return fail("own-seat", 403);

  const updated = await db
    .from("rejoin_requests")
    .update({ status: approve ? "approved" : "declined" })
    .eq("id", requestId)
    .eq("status", "pending")
    .select("id");
  if (updated.error) {
    console.error("rejoin/answer: update failed:", updated.error.message);
    return fail("failed", 500);
  }
  if (!updated.data.length) return fail("answered", 409);
  return Response.json({ ok: true });
}
