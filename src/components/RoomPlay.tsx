"use client";

import { useState } from "react";
import { normalise } from "@/lib/normalise";
import type { Move, Player, Stored } from "@/lib/room";

type Problem = { text: string; canAccept: boolean };

// The server answers with a code; this turns it into the same wording v1 used.
// `spelling` only comes with "alias": the correct spelling of what was typed.
function describe(
  error: string,
  city: string,
  required: string,
  canAccept: boolean,
  spelling?: string,
): Problem {
  switch (error) {
    case "alias": {
      // Never offer Accept anyway here: it would be a way round the rule.
      const intro = "Almost there, but not quite.";
      if (!spelling) return { text: `${intro} "${city}" is another name for a place.`, canAccept: false };
      // The correct spelling can start with a different letter (Gamburg -> Hamburg when G is
      // needed). Say so, or the retry fails on the letter with no explanation.
      const first = normalise(spelling)[0];
      if (first && first !== required.toLowerCase()) {
        return {
          text: `${intro} It's spelled ${spelling}, which starts with ${first.toUpperCase()}, not ${required.toUpperCase()}. Try another city.`,
          canAccept: false,
        };
      }
      return { text: `${intro} It's spelled ${spelling}.`, canAccept: false };
    }
    case "wrong-letter":
      return { text: `"${city}" doesn't start with ${required.toUpperCase()}.`, canAccept: false };
    case "already-used":
      return { text: `"${city}" has already been used.`, canAccept: false };
    case "not-found":
      return { text: `"${city}" isn't in the city list.`, canAccept };
    case "unavailable":
      return { text: `"${city}" isn't in the city list (couldn't check online).`, canAccept: true };
    case "not-your-turn":
      return { text: "It's not your turn.", canAccept: false };
    case "stale":
      return { text: "Someone just played, try again.", canAccept: false };
    case "bad-token":
      return {
        text: "This room doesn't recognise you. Open it on the device you joined from.",
        canAccept: false,
      };
    case "network":
      return { text: "Couldn't reach the server. Try again.", canAccept: false };
    default:
      return { text: "Something went wrong. Try again.", canAccept: false };
  }
}

type Reply =
  | { move: Move }
  | { error: string; required?: string; canAccept: boolean; spelling?: string };

// The playing part of a room. The server judges every move; this only sends them and shows the result.
export default function RoomPlay({
  code,
  me,
  players,
  moves,
  turn,
  required,
  onMove,
}: {
  code: string;
  me: Stored;
  players: Player[];
  moves: Move[];
  turn: Player | undefined; // whose turn it is
  required: string; // the letter the next city must start with
  onMove: (move: Move) => void; // hand back the accepted move so it shows at once
}) {
  const [input, setInput] = useState("");
  const [problem, setProblem] = useState<Problem | null>(null);
  // Text shown while a request is running; null when idle.
  const [status, setStatus] = useState<string | null>(null);

  const myTurn = turn?.id === me.playerId;
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? "?";
  const lastCity = [...moves].reverse().find((m) => m.normalised);
  const lastLetter = lastCity?.normalised?.at(-1);

  async function send(extra: object, busyText: string): Promise<Reply> {
    setStatus(busyText);
    setProblem(null);
    try {
      const res = await fetch(`/api/rooms/${code}/moves`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ playerId: me.playerId, token: me.token, ...extra }),
      });
      const data = await res.json();
      if (res.ok) return { move: data.move as Move };
      return {
        error: String(data.error),
        required: data.required,
        canAccept: data.canAccept === true,
        spelling: typeof data.spelling === "string" ? data.spelling : undefined,
      };
    } catch {
      return { error: "network", canAccept: false };
    } finally {
      setStatus(null);
    }
  }

  async function play(manual: boolean) {
    const city = input.trim();
    if (!city || status || !myTurn) return;
    const reply = await send({ action: "city", city, manual }, manual ? "Adding…" : "Checking…");
    if ("move" in reply) {
      onMove(reply.move);
      setInput("");
    } else {
      setProblem(describe(reply.error, city, reply.required ?? required, reply.canAccept, reply.spelling));
    }
  }

  // Pass (your own turn) and skip (someone else's stuck turn) are the same kind of request.
  async function passOrSkip(extra: object, busyText: string) {
    if (status) return;
    const reply = await send(extra, busyText);
    if ("move" in reply) onMove(reply.move);
    else setProblem(describe(reply.error, "", required, false));
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="text-center">
        <p className="text-sm text-zinc-500">{lastCity ? "Next letter" : "Start with the letter"}</p>
        <p className="text-8xl font-bold uppercase">{required}</p>
        {lastCity && lastLetter && lastLetter !== required && (
          <p className="text-sm text-zinc-500">
            &quot;{lastCity.city}&quot; ends in {lastLetter.toUpperCase()}, so the letter steps back.
          </p>
        )}
        <p className="mt-2 text-lg font-bold">
          {myTurn ? "Your turn" : `${turn?.name ?? "…"}'s turn`}
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          play(false);
        }}
        className="flex flex-col gap-2"
      >
        <input
          value={input}
          onChange={(e) => {
            setInput(e.target.value);
            setProblem(null);
          }}
          placeholder={myTurn ? "Type a city, press Enter" : `Waiting for ${turn?.name ?? "…"}`}
          disabled={!myTurn}
          readOnly={status !== null}
          className="w-full rounded-lg border border-zinc-400 bg-transparent px-4 py-3 text-2xl disabled:opacity-50"
        />
        {status && <p className="text-zinc-500">{status}</p>}
        {problem && (
          <div className="flex items-center justify-between gap-3">
            <p className="text-red-500">{problem.text}</p>
            {problem.canAccept && (
              <button
                type="button"
                onClick={() => play(true)}
                className="shrink-0 rounded border border-zinc-400 px-3 py-1 text-sm"
              >
                Accept anyway
              </button>
            )}
          </div>
        )}
        <div className="flex justify-center gap-2">
          {myTurn ? (
            <button
              type="button"
              onClick={() => passOrSkip({ action: "pass" }, "Passing…")}
              disabled={status !== null}
              className="rounded border border-zinc-400 px-4 py-2 text-sm disabled:opacity-50"
            >
              Pass
            </button>
          ) : (
            turn && (
              <button
                type="button"
                onClick={() => passOrSkip({ action: "skip", target: turn.id }, "Skipping…")}
                disabled={status !== null}
                className="rounded border border-zinc-400 px-4 py-2 text-sm disabled:opacity-50"
              >
                Skip {turn.name}
              </button>
            )
          )}
        </div>
      </form>

      <ol className="flex flex-col gap-1">
        {[...moves].reverse().map((m) => (
          <li key={m.seq} className="flex items-baseline gap-3 text-lg">
            <span className="w-8 shrink-0 text-right text-zinc-500">{m.seq}.</span>
            {m.kind === "city" ? (
              <span>{m.city}</span>
            ) : (
              <span className="italic text-zinc-500">passed</span>
            )}
            {m.manual && (
              <span className="rounded border border-zinc-500 px-1.5 text-xs text-zinc-500">
                manual
              </span>
            )}
            <span className="ml-auto text-sm text-zinc-500">{nameOf(m.player_id)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
