"use client";

import { useEffect, useState } from "react";
import { normalise } from "@/lib/normalise";
// Tiny (26 numbers), written by scripts/build-cities.ts. Safe to bundle, unlike cities.json.
import letterCountsJson from "@/lib/letter-counts.json";

// One entry per city typed. Shape follows the v2 notes in plan.md.
type Move = {
  city: string; // as typed
  normalised: string;
  letter: string; // first letter of the normalised city
  manual: boolean; // true if added with "Accept anyway"
  at: number; // Date.now()
};

type Saved = { startLetter: string; moves: Move[] };

const letterCounts: Record<string, number> = letterCountsJson;

// A start letter must have at least this many cities in the dataset.
const START_MIN_CITIES = 200;

// Chain rule: letters never required as the next letter.
const SKIP_LETTERS = ["x", "q"];
// ...and so are letters that start fewer cities than this in the dataset.
const NEXT_MIN_CITIES = 20;

const STORAGE_KEY = "cities-game-save";

// Last letter of the city; if that letter is skipped or too rare, step back one
// letter and repeat. ("climax" -> x is skipped -> a)
function nextLetter(normalised: string): string {
  for (let i = normalised.length - 1; i >= 0; i--) {
    const l = normalised[i];
    if (!SKIP_LETTERS.includes(l) && (letterCounts[l] ?? 0) >= NEXT_MIN_CITIES) return l;
  }
  return normalised[normalised.length - 1]; // every letter was skipped: give up stepping back
}

function pickStartLetter(): string {
  // Skipped letters can't be chained to, so they shouldn't start a game either.
  const eligible = Object.keys(letterCounts).filter(
    (l) => letterCounts[l] >= START_MIN_CITIES && !SKIP_LETTERS.includes(l),
  );
  return eligible[Math.floor(Math.random() * eligible.length)];
}

// The saved game, or null if there isn't one or it looks broken.
// Only call this from an effect: the server has no localStorage.
function loadSaved(): Saved | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (
      typeof data.startLetter === "string" &&
      Array.isArray(data.moves) &&
      data.moves.every(
        (m: Move) => typeof m?.city === "string" && typeof m?.normalised === "string",
      )
    ) {
      return data;
    }
  } catch {
    // corrupt JSON: treat as no save
  }
  return null;
}

type Lookup = "found" | "not-found" | "unavailable";

// Main check: our own /api/city route (which asks GeoNames). "unavailable" covers every
// way it can fail: no username set, rate limit, offline.
async function lookupOnline(city: string): Promise<Lookup> {
  try {
    const res = await fetch(`/api/city?q=${encodeURIComponent(city)}`);
    if (!res.ok) return "unavailable";
    const data = await res.json();
    return data.found ? "found" : "not-found";
  } catch {
    return "unavailable";
  }
}

// Backup: the 6.5 MB local list, fetched only the first time the online check fails,
// then kept for the rest of the session. A failed fetch isn't cached, so it can retry.
let backupPromise: Promise<Set<string> | null> | null = null;
function loadBackup(): Promise<Set<string> | null> {
  backupPromise ??= fetch("/cities.json")
    .then((res) => {
      if (!res.ok) throw new Error(String(res.status));
      return res.json() as Promise<string[]>;
    })
    .then((list) => new Set(list))
    .catch(() => {
      backupPromise = null;
      return null;
    });
  return backupPromise;
}

export default function Game() {
  const [startLetter, setStartLetter] = useState<string | null>(null);
  const [moves, setMoves] = useState<Move[]>([]);
  const [input, setInput] = useState("");
  // canAccept = offer "Accept anyway" (only for "not in the city list").
  const [error, setError] = useState<{ text: string; canAccept: boolean } | null>(null);
  // Text shown while a check is running; null when idle.
  const [status, setStatus] = useState<string | null>(null);

  // Restore the saved game, or pick a start letter. Must happen after mount: the
  // server has no localStorage, and Math.random would differ between server HTML
  // and the browser's first render (hydration mismatch).
  useEffect(() => {
    const saved = loadSaved();
    /* eslint-disable react-hooks/set-state-in-effect */
    if (saved) setMoves(saved.moves);
    setStartLetter(saved ? saved.startLetter : pickStartLetter());
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  // Save after every change. Waits for startLetter so it can't overwrite a
  // saved game with an empty one before the restore above has run.
  useEffect(() => {
    if (!startLetter) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ startLetter, moves }));
  }, [startLetter, moves]);

  // Derived, not stored: the moves list is the single source of truth.
  const last = moves[moves.length - 1];
  const required = last ? nextLetter(last.normalised) : startLetter;

  function addMove(city: string, normalised: string, manual: boolean) {
    setError(null);
    setMoves((prev) => [
      ...prev,
      { city, normalised, letter: normalised[0], manual, at: Date.now() },
    ]);
    setInput("");
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!required || status) return;
    const city = input.trim();
    if (!city) return;
    const normalised = normalise(city);

    if (normalised && normalised[0] !== required) {
      setError({ text: `"${city}" doesn't start with ${required.toUpperCase()}.`, canAccept: false });
      return;
    }
    // Checked before "not found" so a manually accepted city can't be added twice.
    if (moves.some((m) => m.normalised === normalised)) {
      setError({ text: `"${city}" has already been used.`, canAccept: false });
      return;
    }
    if (!normalised) {
      setError({ text: `"${city}" isn't in the city list.`, canAccept: false });
      return;
    }

    // Ask GeoNames first; if that can't answer, use the local list as a backup.
    setError(null);
    setStatus("Checking online…");
    let result = await lookupOnline(city);
    if (result === "unavailable") {
      setStatus("Online check unavailable, using the offline list…");
      const backup = await loadBackup();
      result = backup ? (backup.has(normalised) ? "found" : "not-found") : "unavailable";
    }
    setStatus(null);

    if (result !== "found") {
      const why = result === "unavailable" ? " (couldn't check online)" : "";
      setError({ text: `"${city}" isn't in the city list${why}.`, canAccept: true });
      return;
    }
    addMove(city, normalised, false);
  }

  // The letter and repeat checks already passed for this exact input: the error
  // (and so the button) disappears as soon as the input is edited.
  function acceptAnyway() {
    const city = input.trim();
    addMove(city, normalise(city), true);
  }

  function newGame() {
    if (moves.length > 0 && !window.confirm("Start a new game? This clears the current one.")) {
      return;
    }
    setMoves([]);
    setInput("");
    setError(null);
    setStartLetter(pickStartLetter());
  }

  if (!required) {
    return <main className="p-10 text-center text-zinc-500">Loading…</main>;
  }

  const lastLetter = last?.normalised.at(-1);

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-10">
      <div className="text-center">
        <p className="text-sm text-zinc-500">{last ? "Next letter" : "Start with the letter"}</p>
        <p className="text-8xl font-bold uppercase">{required}</p>
        {last && lastLetter !== required && (
          <p className="text-sm text-zinc-500">
            &quot;{last.city}&quot; ends in {lastLetter?.toUpperCase()}, so the letter steps back.
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-2">
        <input
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setError(null);
          }}
          placeholder="Type a city, press Enter"
          autoFocus
          readOnly={status !== null}
          className="w-full rounded-lg border border-zinc-400 bg-transparent px-4 py-3 text-2xl"
        />
        {status && <p className="text-zinc-500">{status}</p>}
        {error && (
          <div className="flex items-center justify-between gap-3">
            <p className="text-red-500">{error.text}</p>
            {error.canAccept && (
              <button
                type="button"
                onClick={acceptAnyway}
                className="shrink-0 rounded border border-zinc-400 px-3 py-1 text-sm"
              >
                Accept anyway
              </button>
            )}
          </div>
        )}
      </form>

      <ol className="flex flex-col gap-1">
        {[...moves].reverse().map((m, i) => (
          <li key={m.at + m.normalised} className="flex items-center gap-3 text-lg">
            <span className="w-8 text-right text-zinc-500">{moves.length - i}.</span>
            <span>{m.city}</span>
            {m.manual && (
              <span className="rounded border border-zinc-500 px-1.5 text-xs text-zinc-500">
                manual
              </span>
            )}
          </li>
        ))}
      </ol>

      <button
        type="button"
        onClick={newGame}
        disabled={status !== null}
        className="self-center rounded border border-zinc-400 px-4 py-2 text-sm disabled:opacity-50"
      >
        New game
      </button>
    </main>
  );
}
