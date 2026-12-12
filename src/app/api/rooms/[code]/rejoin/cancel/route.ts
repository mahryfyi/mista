// POST /api/rooms/ABCD/rejoin/cancel  { requestId, secret }  ->  { ok: true }
// The asker gives up, so nobody else is prompted about it.
import { cleanCode } from "@/lib/room";
import { fail, findOwnRequest } from "@/lib/room-server";
import { supabaseAdmin } from "@/lib/supabase-server";

export async function POST(request: Request, ctx: { params: Promise<{ code: string }> }) {
  const code = cleanCode((await ctx.params).code);
  if (!code) return fail("room-not-found", 404);

  const asked = await findOwnRequest(code, await request.json().catch(() => null));
  if (!asked) return fail("bad-secret", 401);

  const updated = await supabaseAdmin()
    .from("rejoin_requests")
    .update({ status: "cancelled" })
    .eq("id", asked.id)
    .in("status", ["pending", "approved"]);
  if (updated.error) {
    console.error("rejoin/cancel: update failed:", updated.error.message);
    return fail("failed", 500);
  }
  return Response.json({ ok: true });
}
