// POST /api/rooms/ABCD/join  { name }  ->  { playerId, token }
// Adds the caller to the room at the next free seat.
import { cleanCode, cleanName } from "@/lib/room";
import { addPlayer } from "@/lib/room-server";
import { supabaseAdmin } from "@/lib/supabase-server";

export async function POST(
  request: Request,
  ctx: { params: Promise<{ code: string }> },
) {
  const code = cleanCode((await ctx.params).code);
  if (!code) return Response.json({ error: "room-not-found" }, { status: 404 });

  const body = await request.json().catch(() => null);
  const name = cleanName(body?.name);
  if (!name) return Response.json({ error: "invalid-name" }, { status: 400 });

  const room = await supabaseAdmin().from("rooms").select("ended_at").eq("code", code).maybeSingle();
  if (room.data?.ended_at) return Response.json({ error: "ended" }, { status: 409 });

  const player = await addPlayer(code, name);
  if (!player.ok) {
    const status = player.error === "room-not-found" ? 404 : player.error === "busy" ? 409 : 500;
    return Response.json({ error: player.error }, { status });
  }
  return Response.json({ playerId: player.playerId, token: player.token });
}
