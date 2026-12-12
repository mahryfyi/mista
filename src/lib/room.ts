// Room helpers shared by the browser and the server routes (pure: no React, no database).

// Four letters, no O/I/L: they're easy to confuse with 0/1 when read aloud or typed.
const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ";

export function randomCode(): string {
  return Array.from(
    { length: 4 },
    () => CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)],
  ).join("");
}

// Codes are uppercased everywhere. Returns the clean code, or null if it can't be a real one.
export function cleanCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const code = raw.trim().toUpperCase();
  return code.length === 4 && [...code].every((c) => CODE_LETTERS.includes(c)) ? code : null;
}

export const NAME_MAX = 20;

// Player names are trimmed, 1-20 characters. Returns the clean name, or null if not allowed.
export function cleanName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.trim();
  return name.length >= 1 && name.length <= NAME_MAX ? name : null;
}

// What the browser remembers about itself in one room.
export type Stored = { playerId: string; token: string };

// One entry per room, so a person can be in several rooms.
export const storageKey = (code: string) => `cities:room:${code}`;

// left_at: when they left the game; null while they're in it.
export type Player = { id: string; name: string; seat: number; left_at: string | null };

// One row of the moves table. A pass has no city, so those fields are null.
export type Move = {
  seq: number; // 1, 2, 3... per room
  player_id: string; // whose turn it was (a skipped player's pass is recorded as theirs)
  kind: "city" | "pass";
  city: string | null;
  normalised: string | null;
  letter: string | null;
  manual: boolean;
  at: string;
};

// Asking for a lost seat back. claiming/claimed: the new device is taking, or has taken, the seat.
export type RejoinStatus = "pending" | "approved" | "claiming" | "claimed" | "declined" | "cancelled";
export type RejoinRequest = { id: string; player_id: string; status: RejoinStatus; created_at: string };

// What the asking device remembers, so a reload keeps waiting.
export type Asking = { requestId: string; secret: string; playerId: string };
export const rejoinKey = (code: string) => `cities:rejoin:${code}`;
