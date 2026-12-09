"use client";

import { useEffect, useState } from "react";
import { normalise } from "@/lib/normalise";

// One entry per city typed. Shape follows the v2 notes in plan.md.
type Move = {
  city: string; // as typed
  normalised: string;
  letter: string; // first letter of the normalised city
  manual: boolean; // true if added with "Accept anyway"
  at: number; // Date.now()
};

type Saved = { startLetter: string; moves: Move[] };

// A start letter must have at least this many cities in the dataset.
const START_MIN_CITIES = 200;

// Chain rule: letters never required as the next letter.
const SKIP_LETTERS = ["x", "q"];
// ...and so are letters that start fewer cities than this in the dataset.
const NEXT_MIN_CITIES = 20;

const STORAGE_KEY = "cities-game-save";

// Last letter of the city; if that letter is skipped or too rare, step back one
// letter and repeat. ("climax" -> x is skipped -> a)
function nextLetter(normalised: string, counts: Record<string, number>): string {
  for (let i = normalised.length - 1; i >= 0; i--) {
    const l = normalised[i];
    if (!SKIP_LETTERS.includes(l) && (counts[l] ?? 0) >= NEXT_MIN_CITIES) return l;
  }
  return normalised[normalised.length - 1]; // every letter was skipped: give up stepping back
}

function pickStartLetter(counts: Record<string, number>): string {
  const eligible = Object.keys(counts).filter((l) => counts[l] >= START_MIN_CITIES);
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

export default function Game() {
  const [cities, setCities] = useState<Set<string> | null>(null);
  const [letterCounts, setLetterCounts] = useState<Record<string, number>>({});
  const [loadError, setLoadError] = useState(false);
  const [startLetter, setStartLetter] = useState<string | null>(null);
  const [moves, setMoves] = useState<Move[]>([]);
  const [input, setInput] = useState("");
  // canAccept = offer "Accept anyway" (only for "not in the city list").
  const [error, setError] = useState<{ text: string; canAccept: boolean } | null>(null);

  // Load the city list once, in the browser. Not `import`ed, so it stays out
  // of the page's JavaScript bundle. The saved game and the random start letter
  // are handled here too (after mount) so the server HTML and first browser
  // render always agree.
  useEffect(() => {
    let cancelled = false;
    fetch("/cities.json")
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.json() as Promise<string[]>;
      })
      .then((list) => {
        if (cancelled) return;

        // How many cities start with each letter?
        const counts: Record<string, number> = {};
        for (const name of list) counts[name[0]] = (counts[name[0]] ?? 0) + 1;

        const saved = loadSaved();
        setCities(new Set(list));
        setLetterCounts(counts);
        if (saved) setMoves(saved.moves);
        setStartLetter(saved ? saved.startLetter : pickStartLetter(counts));
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Save after every change. Waits for startLetter so it can't overwrite a
  // saved game with an empty one before the restore above has run.
  useEffect(() => {
    if (!startLetter) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ startLetter, moves }));
  }, [startLetter, moves]);

  // Derived, not stored: the moves list is the single source of truth.
  const last = moves[moves.length - 1];
  const required = last ? nextLetter(last.normalised, letterCounts) : startLetter;

  function addMove(city: string, normalised: string, manual: boolean) {
    setError(null);
    setMoves((prev) => [
      ...prev,
      { city, normalised, letter: normalised[0], manual, at: Date.now() },
    ]);
    setInput("");
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!cities || !required) return;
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
    if (!normalised || !cities.has(normalised)) {
      setError({ text: `"${city}" isn't in the city list.`, canAccept: normalised !== "" });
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
    setStartLetter(pickStartLetter(letterCounts));
  }

  if (loadError) {
    return <main className="p-10 text-center">Couldn&apos;t load the city list. Try reloading.</main>;
  }
  if (!cities || !required) {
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
          className="w-full rounded-lg border border-zinc-400 bg-transparent px-4 py-3 text-2xl"
        />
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
        className="self-center rounded border border-zinc-400 px-4 py-2 text-sm"
      >
        New game
      </button>
    </main>
  );
}
