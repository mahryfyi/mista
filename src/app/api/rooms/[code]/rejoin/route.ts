// POST /api/rooms/ABCD/rejoin  { playerId }  ->  { requestId, secret }
// "I'm the player in this seat and lost my key." Needs no key, and gives none: another player
// has to say yes before the secret is worth anything.
import { randomBytes } from "node:crypto";
import { cleanCode } from "@/lib/room";
import { UUID, fail } from "@/lib/room-server";
import { supabaseAdmin } from "@/lib/supabase-server";

export async function POST(request: Request, ctx: { params: Promise<{ code: string }> }) {
  const code = cleanCode((await ctx.params).code);
  if (!code) return fail("room-not-found", 404);

  const body = await request.json().catch(() => null);
  const playerId = body?.playerId;
  if (typeof playerId !== "string" || !UUID.test(playerId)) return fail("bad-request", 400);

  const db = supabaseAdmin();
  const [room, player] = await Promise.all([
    db.from("rooms").select("ended_at").eq("code", code).maybeSingle(),
    db.from("players").select("id, left_at").eq("id", playerId).eq("room_code", code).maybeSingle(),
  ]);
  if (!room.data) return fail("room-not-found", 404);
  if (room.data.ended_at) return fail("ended", 409);
  if (!player.data || player.data.left_at) return fail("no-seat", 409);

  const created = await db
    .from("rejoin_requests")
    .insert({ room_code: code, player_id: playerId })
    .select("id")
    .single();
  if (created.error || !created.data) {
    console.error("rejoin: insert failed:", created.error?.message);
    return fail("failed", 500);
  }
  const secret = randomBytes(24).toString("base64url");
  const saved = await db.from("rejoin_secrets").insert({ request_id: created.data.id, secret });
  if (saved.error) {
    console.error("rejoin: saving secret failed:", saved.error.message);
    await db.from("rejoin_requests").delete().eq("id", created.data.id);
    return fail("failed", 500);
  }
  return Response.json({ requestId: created.data.id, secret });
}
