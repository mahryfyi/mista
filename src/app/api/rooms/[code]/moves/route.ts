// POST /api/rooms/ABCD/moves
//   { playerId, token, action: "city", city, manual? }   play a city
//   { playerId, token, action: "pass" }                  pass your own turn
//   { playerId, token, action: "skip", target }          pass on behalf of `target`, the stuck current player
// -> { move } on success, { error, ... } otherwise. A rejected move costs nothing: just retry.
//    An alias is { error: "alias", spelling } with status 422 and no canAccept.
//
// The server is the only writer, so every rule is checked here, in this order:
// token -> turn -> letter -> already used -> real place and spelling (alias check always runs;
// the real-place part is skipped when manual) -> insert.
import { timingSafeEqual } from "node:crypto";
import { normalise } from "@/lib/normalise";
import { checkSpelling, lookupVerdict } from "@/lib/place-check";
import { cleanCode } from "@/lib/room";
import { isRepeat, requiredLetter, whoseTurn } from "@/lib/rules";
import { supabaseAdmin } from "@/lib/supabase-server";

const UNIQUE_VIOLATION = "23505";
const CITY_MAX = 100; // far longer than any real name; stops junk reaching GeoNames
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const fail = (error: string, status: number, extra: object = {}) =>
  Response.json({ error, ...extra }, { status });

function tokensMatch(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function POST(request: Request, ctx: { params: Promise<{ code: string }> }) {
  const code = cleanCode((await ctx.params).code);
  if (!code) return fail("room-not-found", 404);

  const body = await request.json().catch(() => null);
  const { playerId, token, action } = body ?? {};
  if (typeof playerId !== "string" || !UUID.test(playerId) || typeof token !== "string") {
    return fail("bad-token", 401);
  }
  if (action !== "city" && action !== "pass" && action !== "skip") return fail("bad-request", 400);

  // Everything the rules need, read together. A move that lands between this read and our
  // insert is caught by the unique (room_code, seq) constraint below.
  const db = supabaseAdmin();
  const [room, players, moves, saved] = await Promise.all([
    db.from("rooms").select("start_letter").eq("code", code).maybeSingle(),
    db.from("players").select("id, seat").eq("room_code", code),
    db.from("moves").select("seq, player_id, kind, normalised").eq("room_code", code).order("seq"),
    db.from("player_tokens").select("token").eq("player_id", playerId).maybeSingle(),
  ]);
  if (room.error || players.error || moves.error || saved.error) {
    console.error("moves: reading room state failed:", room.error ?? players.error ?? moves.error ?? saved.error);
    return fail("failed", 500);
  }
  if (!room.data) return fail("room-not-found", 404);

  // 1. Token. It must belong to a player in THIS room. (Same answer for every way to get it wrong.)
  const me = players.data.find((p) => p.id === playerId);
  if (!me || !saved.data || !tokensMatch(saved.data.token, token)) return fail("bad-token", 401);

  // 2. Turn.
  const current = whoseTurn(players.data, moves.data)!; // `me` exists, so there is at least one player
  let player_id = playerId;
  if (action === "skip") {
    if (current.id === me.id) return fail("cant-skip-yourself", 409);
    // Stale click: the turn moved on since this player's screen was drawn. Don't skip the wrong person.
    if (body.target !== current.id) return fail("stale", 409);
    player_id = current.id; // the pass is recorded as theirs
  } else if (current.id !== me.id) {
    return fail("not-your-turn", 409);
  }

  // 3-5. The city itself.
  let move: { kind: "city" | "pass"; city: string | null; normalised: string | null; letter: string | null; manual: boolean };
  if (action === "city") {
    const city = typeof body.city === "string" ? body.city.trim() : "";
    if (!city || city.length > CITY_MAX) return fail("bad-request", 400);
    const normalised = normalise(city);
    const required = requiredLetter(room.data.start_letter, moves.data);

    if (normalised && normalised[0] !== required) return fail("wrong-letter", 422, { required });
    // Before "not found", so a manually accepted city can't be added twice.
    if (isRepeat(moves.data, normalised)) return fail("already-used", 422);
    if (!normalised) return fail("not-found", 422, { canAccept: false });

    const manual = body.manual === true; // "Accept anyway": skips the real-place check, but not the alias rule
    // An alias ("Kiev") is refused with the correct spelling, and never with canAccept, so
    // Accept anyway can't be a way round the rule. A manual move still asks GeoNames once, only
    // to catch this; if GeoNames can't answer, it goes through as before.
    const verdict = manual ? await lookupVerdict(city) : await checkSpelling(city, normalised);
    if (verdict.result === "alias") return fail("alias", 422, { spelling: verdict.spelling });
    if (!manual && verdict.result !== "found") return fail(verdict.result, 422, { canAccept: true });
    move = { kind: "city", city, normalised, letter: normalised[0], manual };
  } else {
    move = { kind: "pass", city: null, normalised: null, letter: null, manual: false };
  }

  // Insert as the next move. If someone else got in first, seq is taken and this is refused.
  const seq = (moves.data.at(-1)?.seq ?? 0) + 1;
  const inserted = await db
    .from("moves")
    .insert({ room_code: code, seq, player_id, ...move })
    .select("seq, player_id, kind, city, normalised, letter, manual, at")
    .single();
  if (inserted.error?.code === UNIQUE_VIOLATION) return fail("stale", 409);
  if (inserted.error || !inserted.data) {
    console.error("moves: insert failed:", inserted.error?.message);
    return fail("failed", 500);
  }
  return Response.json({ move: inserted.data });
}
