// POST /api/rooms  { name }  ->  { code, playerId, token }
// Makes a room and adds the caller as seat 0 (the creator). Writes happen here, never in the browser.
import { cleanName } from "@/lib/room";
import { startLetter } from "@/lib/rules";
import { addPlayer, createRoom, deleteRoom } from "@/lib/room-server";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const name = cleanName(body?.name);
  if (!name) return Response.json({ error: "invalid-name" }, { status: 400 });

  const code = await createRoom(startLetter());
  if (!code) return Response.json({ error: "failed" }, { status: 500 });

  const player = await addPlayer(code, name);
  if (!player.ok) {
    await deleteRoom(code);
    return Response.json({ error: player.error }, { status: 500 });
  }
  return Response.json({ code, playerId: player.playerId, token: player.token });
}
