// Server-only room writes, used by the /api/rooms routes. Uses the secret key (see supabase-server.ts).
import "server-only";
import { randomBytes } from "node:crypto";
import { randomCode } from "@/lib/room";
import { supabaseAdmin } from "@/lib/supabase-server";

export type AddPlayerResult =
  | { ok: true; playerId: string; token: string }
  | { ok: false; error: "room-not-found" | "busy" | "failed" };

// Postgres error codes: 23505 = unique violation, 23503 = foreign key violation.
const UNIQUE_VIOLATION = "23505";
const FOREIGN_KEY_VIOLATION = "23503";

// Seat = highest seat + 1. If two people join at the same instant they pick the same seat,
// the unique (room_code, seat) constraint lets one win, and the loser looks again and retries.
export async function addPlayer(code: string, name: string): Promise<AddPlayerResult> {
  const db = supabaseAdmin();

  for (let attempt = 0; attempt < 5; attempt++) {
    const top = await db
      .from("players")
      .select("seat")
      .eq("room_code", code)
      .order("seat", { ascending: false })
      .limit(1);
    if (top.error) {
      console.error("addPlayer: reading seats failed:", top.error.message);
      return { ok: false, error: "failed" };
    }
    const seat = (top.data[0]?.seat ?? -1) + 1;

    const player = await db
      .from("players")
      .insert({ room_code: code, name, seat })
      .select("id")
      .single();
    if (player.error?.code === UNIQUE_VIOLATION) {
      // Someone just took that seat. Wait a random moment so losers stop retrying in lockstep.
      await new Promise((resolve) => setTimeout(resolve, Math.random() * 100));
      continue;
    }
    if (player.error?.code === FOREIGN_KEY_VIOLATION) return { ok: false, error: "room-not-found" };
    if (player.error || !player.data) {
      console.error("addPlayer: insert failed:", player.error?.message);
      return { ok: false, error: "failed" };
    }

    const token = randomBytes(24).toString("base64url");
    const saved = await db.from("player_tokens").insert({ player_id: player.data.id, token });
    if (saved.error) {
      console.error("addPlayer: saving token failed:", saved.error.message);
      await db.from("players").delete().eq("id", player.data.id); // don't leave a seat nobody can use
      return { ok: false, error: "failed" };
    }
    return { ok: true, playerId: player.data.id, token };
  }
  return { ok: false, error: "busy" };
}

// Make a room with a free code and a start letter. Retries if the random code is taken.
export async function createRoom(startLetter: string) {
  const db = supabaseAdmin();
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = randomCode();
    const { error } = await db.from("rooms").insert({ code, start_letter: startLetter });
    if (!error) return code;
    if (error.code !== UNIQUE_VIOLATION) {
      console.error("createRoom: insert failed:", error.message);
      return null;
    }
  }
  return null;
}

// Best-effort tidy-up if a half-made room can't get its first player.
export async function deleteRoom(code: string) {
  await supabaseAdmin().from("rooms").delete().eq("code", code); // players/moves cascade
}
