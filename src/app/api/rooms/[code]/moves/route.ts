// POST /api/rooms/ABCD/moves
//   { playerId, token, action: "city", city }            play a city
//   { playerId, token, action: "pass" }                  pass your own turn
//   { playerId, token, action: "skip", target }          pass on behalf of `target`, the stuck current player
// -> { move } on success, { error, ... } otherwise. A rejected move costs nothing: just retry.
//    An alias is { error: "alias", spelling } with status 422.
//    A skip too soon after the last move is { error: "too-soon", wait } (seconds left).
//
// The server is the only writer, so every rule is checked here, in this order:
// token -> turn -> letter -> already used -> real place and spelling -> insert.
// There is no way round the city check: `manual: true` (v2's "Accept anyway") is refused.
import { normalise } from "@/lib/normalise";
import { checkSpelling } from "@/lib/place-check";
import { cleanCode } from "@/lib/room";
import { authPlayer, endIfWon, fail } from "@/lib/room-server";
import { SKIP_WAIT_MS, isRepeat, livesLeft, requiredLetter, turnStartedAt, whoseTurn } from "@/lib/rules";
import { supabaseAdmin } from "@/lib/supabase-server";

const UNIQUE_VIOLATION = "23505";
const CITY_MAX = 100; // far longer than any real name; stops junk reaching GeoNames

export async function POST(request: Request, ctx: { params: Promise<{ code: string }> }) {
  const code = cleanCode((await ctx.params).code);
  if (!code) return fail("room-not-found", 404);

  const body = await request.json().catch(() => null);
  const action = body?.action;
  if (action !== "city" && action !== "pass" && action !== "skip") return fail("bad-request", 400);
  if (body.manual === true) return fail("bad-request", 400); // "Accept anyway" is gone

  // Everything the rules need, read together. A move that lands between this read and our
  // insert is caught by the unique (room_code, seq) constraint below.
  const db = supabaseAdmin();
  const [auth, moves] = await Promise.all([
    authPlayer(code, body),
    db.from("moves").select("seq, player_id, kind, normalised, at").eq("room_code", code).order("seq"),
  ]);
  // 1. Token.
  if (auth.refused) return auth.refused;
  if (moves.error) {
    console.error("moves: reading moves failed:", moves.error.message);
    return fail("failed", 500);
  }
  const { room, players, me } = auth;
  if (room.ended_at) return fail("ended", 409);
  if (!room.started_at) return fail("not-started", 409);

  // 2. Turn.
  const current = whoseTurn(players, moves.data);
  if (!current) return fail("out", 409); // nobody has lives left

  let player_id = me.id;
  if (action === "skip") {
    if (livesLeft(moves.data, me.id) === 0) return fail("out", 409); // watching only
    if (current.id === me.id) return fail("cant-skip-yourself", 409);
    // Stale click: the turn moved on since this player's screen was drawn. Don't skip the wrong person.
    if (body.target !== current.id) return fail("stale", 409);
    const since = turnStartedAt(room.started_at, moves.data, players);
    const wait = Math.ceil((since + SKIP_WAIT_MS - Date.now()) / 1000);
    if (wait > 0) return fail("too-soon", 409, { wait });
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
    const required = requiredLetter(room.start_letter, moves.data);

    if (normalised && normalised[0] !== required) return fail("wrong-letter", 422, { required });
    // Before "not found", so an old "manual" city can't be added twice.
    if (isRepeat(moves.data, normalised)) return fail("already-used", 422);
    if (!normalised) return fail("not-found", 422);

    // An alias ("Kiev") is refused with the correct spelling.
    const verdict = await checkSpelling(city, normalised);
    if (verdict.result === "alias") return fail("alias", 422, { spelling: verdict.spelling });
    if (verdict.result !== "found") return fail(verdict.result, 422);
    move = { kind: "city", city, normalised, letter: normalised[0], manual: false };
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
  // A pass or a skip costs a life: that may have decided the game.
  if (action !== "city") await endIfWon(code, players, [...moves.data, { player_id, kind: "pass" }]);

  return Response.json({ move: inserted.data });
}
