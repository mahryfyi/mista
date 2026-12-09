"use client";

import { useEffect, useState } from "react";
import { normalise } from "@/lib/normalise";

// One entry per city typed. Shape follows the v2 notes in plan.md.
type Move = {
  city: string; // as typed
  normalised: string;
  letter: string; // first letter of the normalised city
  manual: boolean; // true once "Accept anyway" exists (Step 5)
  at: number; // Date.now()
};

// A start letter must have at least this many cities in the dataset.
const START_MIN_CITIES = 200;

// Chain rule: letters never required as the next letter.
const SKIP_LETTERS = ["x", "q"];
// ...and so are letters that start fewer cities than this in the dataset.
const NEXT_MIN_CITIES = 20;

// Last letter of the city; if that letter is skipped or too rare, step back one
// letter and repeat. ("climax" -> x is skipped -> a)
function nextLetter(normalised: string, counts: Record<string, number>): string {
  for (let i = normalised.length - 1; i >= 0; i--) {
    const l = normalised[i];
    if (!SKIP_LETTERS.includes(l) && (counts[l] ?? 0) >= NEXT_MIN_CITIES) return l;
  }
  return normalised[normalised.length - 1]; // every letter was skipped: give up stepping back
}

export default function Game() {
  const [cities, setCities] = useState<Set<string> | null>(null);
  const [letterCounts, setLetterCounts] = useState<Record<string, number>>({});
  const [loadError, setLoadError] = useState(false);
  const [startLetter, setStartLetter] = useState<string | null>(null);
  const [moves, setMoves] = useState<Move[]>([]);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Load the city list once, in the browser. Not `import`ed, so it stays out
  // of the page's JavaScript bundle. The random start letter is picked here too
  // (after mount) so the server HTML and first browser render always agree.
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
        const eligible = Object.keys(counts).filter((l) => counts[l] >= START_MIN_CITIES);

        setCities(new Set(list));
        setLetterCounts(counts);
        setStartLetter(eligible[Math.floor(Math.random() * eligible.length)]);
      })
      .catch(() => {
        if (!cancelled) setLoadError(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Derived, not stored: the moves list is the single source of truth.
  const last = moves[moves.length - 1];
  const required = last ? nextLetter(last.normalised, letterCounts) : startLetter;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!cities || !required) return;
    const city = input.trim();
    if (!city) return;
    const normalised = normalise(city);

    if (normalised && normalised[0] !== required) {
      setError(`"${city}" doesn't start with ${required.toUpperCase()}.`);
      return;
    }
    // Checked before "not found" so a manually accepted city (Step 5) can't be added twice.
    if (moves.some((m) => m.normalised === normalised)) {
      setError(`"${city}" has already been used.`);
      return;
    }
    if (!normalised || !cities.has(normalised)) {
      setError(`"${city}" isn't in the city list.`);
      return;
    }

    setError(null);
    setMoves((prev) => [
      ...prev,
      { city, normalised, letter: normalised[0], manual: false, at: Date.now() },
    ]);
    setInput("");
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
        {error && <p className="text-red-500">{error}</p>}
      </form>

      <ol className="flex flex-col gap-1">
        {[...moves].reverse().map((m, i) => (
          <li key={m.at + m.normalised} className="flex gap-3 text-lg">
            <span className="w-8 text-right text-zinc-500">{moves.length - i}.</span>
            <span>{m.city}</span>
          </li>
        ))}
      </ol>
    </main>
  );
}
