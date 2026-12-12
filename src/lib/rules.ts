// The game rules, shared by the browser (Game.tsx) and, from v2, the server routes.
// Pure functions only: no React, no fetch, no localStorage. Never duplicate this logic.
import letterCountsJson from "@/lib/letter-counts.json";

// Tiny (26 numbers), written by scripts/build-cities.ts. Safe to bundle, unlike cities.json.
const letterCounts: Record<string, number> = letterCountsJson;

// A start letter must have at least this many cities in the dataset.
const START_MIN_CITIES = 200;

// Chain rule: letters never required as the next letter.
const SKIP_LETTERS = ["x", "q"];
// ...and so are letters that start fewer cities than this in the dataset.
const NEXT_MIN_CITIES = 20;

// Random start letter. Skipped letters can't be chained to, so they don't start a game either.
export function startLetter(): string {
  const eligible = Object.keys(letterCounts).filter(
    (l) => letterCounts[l] >= START_MIN_CITIES && !SKIP_LETTERS.includes(l),
  );
  return eligible[Math.floor(Math.random() * eligible.length)];
}

// Last letter of the city; if that letter is skipped or too rare, step back one
// letter and repeat. ("climax" -> x is skipped -> a)
export function nextLetter(normalised: string): string {
  for (let i = normalised.length - 1; i >= 0; i--) {
    const l = normalised[i];
    if (!SKIP_LETTERS.includes(l) && (letterCounts[l] ?? 0) >= NEXT_MIN_CITIES) return l;
  }
  return normalised[normalised.length - 1]; // every letter was skipped: give up stepping back
}

// Has this normalised name been played already? (Passes have no name: they never match.)
export function isRepeat(moves: { normalised?: string | null }[], normalised: string): boolean {
  return moves.some((m) => m.normalised === normalised);
}

// The letter the next city must start with: derived from the last city played, never stored.
// A pass has no city, so it leaves the letter where it was. No city yet: the start letter.
export function requiredLetter(start: string, moves: { normalised?: string | null }[]): string {
  for (let i = moves.length - 1; i >= 0; i--) {
    const normalised = moves[i].normalised;
    if (normalised) return nextLetter(normalised);
  }
  return start;
}

type Seated = { id: string; seat: number; left_at?: string | null };

// Who's still in the game, in seat order.
export function activePlayers<P extends Seated>(players: P[]): P[] {
  return players.filter((p) => !p.left_at).sort((a, b) => a.seat - b.seat);
}

// The host is the lowest seat still in the game: the creator, until they leave. Derived, never stored.
export function hostOf<P extends Seated>(players: P[]): P | undefined {
  return activePlayers(players)[0];
}

export const LIVES = 3;

// A move as the turn rules see it. player_id is whose turn it was.
type Turn = { player_id: string; kind: string };

// Only a pass costs a life, and being skipped is stored as a pass. Derived, never stored.
export function livesLeft(moves: Turn[], playerId: string): number {
  const passes = moves.filter((m) => m.kind === "pass" && m.player_id === playerId).length;
  return Math.max(0, LIVES - passes);
}

// Who still takes turns: in the game, with at least one life. In seat order.
export function stillIn<P extends Seated>(players: P[], moves: Turn[]): P[] {
  return activePlayers(players).filter((p) => livesLeft(moves, p.id) > 0);
}

// The only player left with lives, if it's down to one. Only means something once a game has started.
export function winnerOf<P extends Seated>(players: P[], moves: Turn[]): P | undefined {
  const left = stillIn(players, moves);
  return left.length === 1 ? left[0] : undefined;
}

// Who plays next: the player seated after whoever played last, wrapping round, passing over
// anyone who left or has no lives. With no moves yet it's the lowest seat. `moves` must be
// oldest first. Late joiners slot in by seat. Returns undefined only if nobody can play.
export function whoseTurn<P extends Seated>(players: P[], moves: Turn[]): P | undefined {
  const playing = stillIn(players, moves);
  const last = moves[moves.length - 1];
  const lastSeat = players.find((p) => p.id === last?.player_id)?.seat;
  if (lastSeat === undefined) return playing[0]; // no moves yet (or an unknown player)
  return playing.find((p) => p.seat > lastSeat) ?? playing[0];
}

// When the current turn began, in milliseconds: the start of the game, the last move, or someone
// leaving (which can hand the turn on). The skip wait counts from here.
export function turnStartedAt(
  startedAt: string,
  moves: { at: string }[],
  players: { left_at?: string | null }[],
): number {
  const times = [startedAt, ...moves.map((m) => m.at), ...players.map((p) => p.left_at)];
  return Math.max(...times.filter((t) => typeof t === "string").map((t) => Date.parse(t)));
}

// A skip is only allowed this long after the last move, so nobody is skipped the moment
// their turn starts. 30 s is a first guess.
export const SKIP_WAIT_MS = 30_000;
