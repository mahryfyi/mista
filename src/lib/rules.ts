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

// The host is the lowest seat: the room's creator. Derived, never stored.
export function hostOf<P extends { seat: number }>(players: P[]): P | undefined {
  return [...players].sort((a, b) => a.seat - b.seat)[0];
}

// Who plays next: the player seated after whoever played last, wrapping round. With no
// moves yet it's the lowest seat (the room's creator). `moves` must be oldest first, and
// each one's player_id is whose turn it was (a skipped player's pass counts as theirs).
// Late joiners slot in by seat. Returns undefined only if there are no players.
export function whoseTurn<P extends { id: string; seat: number }>(
  players: P[],
  moves: { player_id: string }[],
): P | undefined {
  const bySeat = [...players].sort((a, b) => a.seat - b.seat);
  const last = moves[moves.length - 1];
  const lastSeat = bySeat.find((p) => p.id === last?.player_id)?.seat;
  if (lastSeat === undefined) return bySeat[0]; // no moves yet (or an unknown player)
  return bySeat.find((p) => p.seat > lastSeat) ?? bySeat[0];
}

// A skip is only allowed this long after the last move, so nobody is skipped the moment
// their turn starts. 30 s is a first guess.
export const SKIP_WAIT_MS = 30_000;
