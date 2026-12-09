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

const ALPHABET = "abcdefghijklmnopqrstuvwxyz";

export default function Game() {
  const [startLetter, setStartLetter] = useState<string | null>(null);
  const [moves, setMoves] = useState<Move[]>([]);
  const [input, setInput] = useState("");

  // Random value must be picked after mount, not during render, otherwise the
  // server HTML and the browser's first render disagree (hydration mismatch).
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStartLetter(ALPHABET[Math.floor(Math.random() * ALPHABET.length)]);
  }, []);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const city = input.trim();
    if (!city) return;
    const normalised = normalise(city);
    setMoves((prev) => [
      ...prev,
      { city, normalised, letter: normalised[0] ?? "", manual: false, at: Date.now() },
    ]);
    setInput("");
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-10">
      <div className="text-center">
        <p className="text-sm text-zinc-500">Start with the letter</p>
        <p className="text-8xl font-bold uppercase">{startLetter ?? "–"}</p>
      </div>

      <form onSubmit={handleSubmit}>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Type a city, press Enter"
          autoFocus
          className="w-full rounded-lg border border-zinc-400 bg-transparent px-4 py-3 text-2xl"
        />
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
