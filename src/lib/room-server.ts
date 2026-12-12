// Server-only room writes, used by the /api/rooms routes. Uses the secret key (see supabase-server.ts).
import "server-only";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { randomCode } from "@/lib/room";
import { winnerOf } from "@/lib/rules";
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
    // started_at: null = the room opens in its lobby.
    const { error } = await db
      .from("rooms")
      .insert({ code, start_letter: startLetter, started_at: null });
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

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const fail = (error: string, status: number, extra: object = {}) =>
  Response.json({ error, ...extra }, { status });

export function tokensMatch(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

// Who is asking? Every action needs a player of THIS room with the right token.
// Returns `refused` (send it back as it is), or the room, its players and the caller.
export async function authPlayer(code: string, body: unknown) {
  const { playerId, token } = (body ?? {}) as { playerId?: unknown; token?: unknown };
  if (typeof playerId !== "string" || !UUID.test(playerId) || typeof token !== "string") {
    return { refused: fail("bad-token", 401) };
  }

  const db = supabaseAdmin();
  const [room, players, saved] = await Promise.all([
    db.from("rooms").select("start_letter, started_at, ended_at").eq("code", code).maybeSingle(),
    db.from("players").select("id, seat, left_at").eq("room_code", code),
    db.from("player_tokens").select("token").eq("player_id", playerId).maybeSingle(),
  ]);
  if (room.error || players.error || saved.error) {
    console.error("authPlayer: reading room state failed:", room.error ?? players.error ?? saved.error);
    return { refused: fail("failed", 500) };
  }
  if (!room.data) return { refused: fail("room-not-found", 404) };

  // Same answer for every way to get it wrong.
  const me = players.data.find((p) => p.id === playerId);
  if (!me || !saved.data || !tokensMatch(saved.data.token, token)) {
    return { refused: fail("bad-token", 401) };
  }
  if (me.left_at) return { refused: fail("left", 409) };
  return { refused: undefined, room: room.data, players: players.data, me };
}

// If only one player still has lives, the game is over and they've won. ended_by stays null:
// nobody pressed End. Call it after anything that can take someone out of the game.
export async function endIfWon(
  code: string,
  players: { id: string; seat: number; left_at?: string | null }[],
  moves: { player_id: string; kind: string }[],
) {
  if (!winnerOf(players, moves)) return;
  const { error } = await supabaseAdmin()
    .from("rooms")
    .update({ ended_at: new Date().toISOString() })
    .eq("code", code)
    .is("ended_at", null);
  if (error) console.error("endIfWon: update failed:", error.message);
}

// The device that asked for a seat proves it with the secret it was given.
// Returns the request if the secret is right, else null.
export async function findOwnRequest(code: string, body: unknown) {
  const { requestId, secret } = (body ?? {}) as { requestId?: unknown; secret?: unknown };
  if (typeof requestId !== "string" || !UUID.test(requestId) || typeof secret !== "string") return null;

  const db = supabaseAdmin();
  const [request, saved] = await Promise.all([
    db.from("rejoin_requests").select("id, player_id, status").eq("id", requestId).eq("room_code", code).maybeSingle(),
    db.from("rejoin_secrets").select("secret").eq("request_id", requestId).maybeSingle(),
  ]);
  if (!request.data || !saved.data || !tokensMatch(saved.data.secret, secret)) return null;
  return request.data;
}
