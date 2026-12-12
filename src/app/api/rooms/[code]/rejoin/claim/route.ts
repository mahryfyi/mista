// POST /api/rooms/ABCD/rejoin/claim  { requestId, secret }  ->  { playerId, token }
// Once approved, the asker takes the seat: a fresh key replaces the old one. Works once.
import { randomBytes } from "node:crypto";
import { cleanCode } from "@/lib/room";
import { fail, findOwnRequest } from "@/lib/room-server";
import { supabaseAdmin } from "@/lib/supabase-server";

export async function POST(request: Request, ctx: { params: Promise<{ code: string }> }) {
  const code = cleanCode((await ctx.params).code);
  if (!code) return fail("room-not-found", 404);

  const asked = await findOwnRequest(code, await request.json().catch(() => null));
  if (!asked) return fail("bad-secret", 401);

  const db = supabaseAdmin();
  // Only an approved request moves on, and only one caller can move it: no double claims.
  const locked = await db
    .from("rejoin_requests")
    .update({ status: "claiming" })
    .eq("id", asked.id)
    .eq("status", "approved")
    .select("id");
  if (locked.error) {
    console.error("rejoin/claim: locking failed:", locked.error.message);
    return fail("failed", 500);
  }
  if (!locked.data.length) return fail("not-approved", 409);

  const token = randomBytes(24).toString("base64url");
  const saved = await db
    .from("player_tokens")
    .upsert({ player_id: asked.player_id, token }, { onConflict: "player_id" });
  if (saved.error) {
    console.error("rejoin/claim: saving token failed:", saved.error.message);
    await db.from("rejoin_requests").update({ status: "approved" }).eq("id", asked.id);
    return fail("failed", 500);
  }

  // "claimed" is said only now, with the key already swapped: the old device checks itself on hearing it.
  await db.from("rejoin_requests").update({ status: "claimed" }).eq("id", asked.id);
  await db
    .from("rejoin_requests")
    .update({ status: "cancelled" })
    .eq("player_id", asked.player_id)
    .neq("id", asked.id)
    .in("status", ["pending", "approved"]);

  return Response.json({ playerId: asked.player_id, token });
}
