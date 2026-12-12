"use client";

import { useState, type ReactNode } from "react";
import { Button, Card, IconButton } from "@mahry/ds";
import { Clock3, Send } from "lucide-react";
import History from "@/components/History";
import LostSeat from "@/components/LostSeat";
import SkipButton from "@/components/SkipButton";
import { inputClass } from "@/components/ui";
import { normalise } from "@/lib/normalise";
import type { Move, Player, Stored } from "@/lib/room";
import { livesLeft, stillIn } from "@/lib/rules";

// `spelling` is offered as a button; `usable` is false when it starts with the wrong letter.
type Problem = { text: ReactNode; suggestion?: { spelling: string; usable: boolean } };

// The server answers with a code; this turns it into words.
// `spelling` only comes with "alias": the correct spelling of what was typed.
function describe(error: string, city: string, required: string, spelling?: string): Problem {
  switch (error) {
    case "alias": {
      if (!spelling) return { text: `"${city}" is another name for a place.` };
      // The correct spelling can start with a different letter (Gamburg -> Hamburg when G is
      // needed). Say so, and don't offer a button that would only fail.
      const first = normalise(spelling)[0];
      const usable = !first || first === required.toLowerCase();
      return {
        text: (
          <>
            Did you mean <b>{spelling}</b>?
            {!usable && ` It starts with ${first.toUpperCase()}, not ${required.toUpperCase()}.`}
          </>
        ),
        suggestion: { spelling, usable },
      };
    }
    case "wrong-letter":
      return { text: `"${city}" doesn't start with ${required.toUpperCase()}.` };
    case "already-used":
      return { text: `"${city}" has already been used.` };
    case "not-found":
      return { text: `"${city}" isn't in the city list.` };
    case "unavailable":
      return { text: "Couldn't check that city right now. Try again in a moment." };
    case "out":
      return { text: "You’re out of lives." };
    case "ended":
      return { text: "This game has ended." };
    case "left":
      return { text: "You’ve left this game." };
    case "not-started":
      return { text: "The game hasn’t started yet." };
    case "not-your-turn":
      return { text: "It's not your turn." };
    case "stale":
      return { text: "Someone just played, try again." };
    case "bad-token":
      return { text: "This device has lost your seat." };
    case "network":
      return { text: "Couldn't reach the server. Try again." };
    default:
      return { text: "Something went wrong. Try again." };
  }
}

type Reply = { move: Move } | { error: string; required?: string; spelling?: string; wait?: number };

// Cut a city around the letter the next one starts with, so it can be underlined. Usually the
// last letter, but not when the rule steps back ("Climax" -> the "a").
function markLetter(city: string, letter: string): [string, string, string] {
  const chars = [...city];
  for (let i = chars.length - 1; i >= 0; i--) {
    if (normalise(chars[i]) === letter) {
      return [chars.slice(0, i).join(""), chars[i], chars.slice(i + 1).join("")];
    }
  }
  return [city, "", ""];
}

// The playing part of a room. The server judges every move; this only sends them and shows the result.
export default function RoomPlay({
  code,
  me,
  players,
  moves,
  turn,
  required,
  since,
  lost,
  onRejoin,
  onBadToken,
  onMove,
}: {
  code: string;
  me: Stored;
  players: Player[];
  moves: Move[];
  turn: Player | undefined; // whose turn it is
  required: string; // the letter the next city must start with
  since: string; // when this turn began: the last move, or the start of the game
  lost: boolean; // this device's key no longer works
  onRejoin: () => void;
  onBadToken: () => void; // the server refused the key
  onMove: (move: Move) => void; // hand back the accepted move so it shows at once
}) {
  const [input, setInput] = useState("");
  const [problem, setProblem] = useState<Problem | null>(null);
  // Text shown while a request is running; null when idle.
  const [status, setStatus] = useState<string | null>(null);

  const myTurn = turn?.id === me.playerId;
  // What was typed and refused belongs to that turn: clear it once the turn moves on.
  const [wasMyTurn, setWasMyTurn] = useState(myTurn);
  if (wasMyTurn !== myTurn) {
    setWasMyTurn(myTurn);
    if (!myTurn) {
      setInput("");
      setProblem(null);
    }
  }

  // Who plays just before me: "You are up after Cai."
  const outOfLives = livesLeft(moves, me.playerId) === 0;
  const bySeat = stillIn(players, moves);
  const myPlace = bySeat.findIndex((p) => p.id === me.playerId);
  const before = bySeat[(myPlace - 1 + bySeat.length) % bySeat.length];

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
      if (data.error === "bad-token") onBadToken();
      return {
        error: String(data.error),
        required: data.required,
        wait: typeof data.wait === "number" ? data.wait : undefined,
        spelling: typeof data.spelling === "string" ? data.spelling : undefined,
      };
    } catch {
      return { error: "network" };
    } finally {
      setStatus(null);
    }
  }

  async function play(typed: string) {
    const city = typed.trim();
    if (!city || status || !myTurn) return;
    const reply = await send({ action: "city", city }, "Checking…");
    if ("move" in reply) {
      onMove(reply.move);
      setInput("");
    } else {
      setProblem(describe(reply.error, city, reply.required ?? required, reply.spelling));
    }
  }

  // Pass (your own turn) and skip (someone else's stuck turn) are the same kind of request.
  // Returns the seconds still to wait if a skip came too soon: the countdown shows that itself.
  async function passOrSkip(extra: object, busyText: string) {
    if (status) return;
    const reply = await send(extra, busyText);
    if ("move" in reply) onMove(reply.move);
    else if (reply.error === "too-soon") return reply.wait;
    else setProblem(describe(reply.error, "", required));
  }

  const [start, mark, end] = lastCity?.city ? markLetter(lastCity.city, required) : ["", "", ""];
  const message = (
    <>
      {status && (
        <p role="status" className="text-body-sm text-fg-secondary">
          {status}
        </p>
      )}
      {problem && (
        <Card className="flex flex-wrap items-center gap-2 p-2 pl-3">
          <p role="alert" className={`min-w-40 flex-1 text-body-sm ${problem.suggestion ? "" : "text-fg-error"}`}>
            {problem.text}
          </p>
          {problem.suggestion && (
            <>
              {problem.suggestion.usable && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    const { spelling } = problem.suggestion!;
                    setInput(spelling);
                    play(spelling);
                  }}
                  label="Use it"
                />
              )}
              <Button
                type="button"
                variant="tertiary"
                onClick={() => passOrSkip({ action: "pass" }, "Passing…")}
                label="I’ll pass"
              />
            </>
          )}
        </Card>
      )}
    </>
  );

  return (
    <section className="flex flex-col gap-3">
      <Card className="flex items-center justify-between gap-2 px-4 py-3.5">
        <div className="min-w-0 flex-1">
          {lastCity ? (
            <>
              <p className="text-body-sm text-fg-secondary">{nameOf(lastCity.player_id)} played</p>
              <p className="break-words font-heading text-heading-md font-medium">
                {start}
                <span className="underline underline-offset-4 [text-decoration-skip-ink:none]">{mark}</span>
                {end}
              </p>
              {lastLetter && lastLetter !== required && (
                <p className="text-caption-default text-fg-secondary">
                  It ends in {lastLetter.toUpperCase()}, so the letter steps back.
                </p>
              )}
            </>
          ) : (
            <p className="text-body-md text-fg-secondary">Start with the letter</p>
          )}
        </div>
        <span aria-hidden="true" className="text-heading-sm text-fg-secondary">
          →
        </span>
        <p
          aria-label={`Next letter: ${required.toUpperCase()}`}
          className="flex size-18 shrink-0 items-center justify-center rounded-xl bg-surface-recessed font-heading text-heading-lg font-bold uppercase"
        >
          {required}
        </p>
      </Card>

      {lost ? (
        <LostSeat name={nameOf(me.playerId)} onRejoin={onRejoin} />
      ) : myTurn ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            play(input);
          }}
          className="flex flex-col gap-2"
        >
          <div className="flex items-center gap-2">
            <input
              value={input}
              onChange={(e) => {
                setInput(e.target.value);
                setProblem(null);
              }}
              aria-label="Your city"
              placeholder={`City starting with ${required.toUpperCase()}`}
              readOnly={status !== null}
              maxLength={100}
              className={inputClass}
            />
            <IconButton
              type="submit"
              variant="secondary"
              label="Send"
              disabled={status !== null || !input.trim()}
              icon={<Send aria-hidden="true" className="size-full" />}
            />
          </div>
          {message}
          <Button
            type="button"
            variant="ghost"
            className="self-center"
            onClick={() => passOrSkip({ action: "pass" }, "Passing…")}
            disabled={status !== null}
            label="Pass"
          />
        </form>
      ) : (
        <Card className="flex flex-col gap-2 px-3 py-3.5">
          <Clock3 aria-hidden="true" className="size-5 text-fg-secondary" />
          <p className="text-body-sm">
            <b>
              {turn?.name ?? "…"} is thinking of a city with {required.toUpperCase()}.
            </b>{" "}
            {outOfLives
              ? "You’re out of lives, but you can keep watching."
              : before && before.id !== turn?.id
                ? `You are up after ${before.name}.`
                : "You are up next."}
          </p>
          {turn && !outOfLives && (
            // The key restarts the countdown for every new turn.
            <SkipButton
              key={since}
              name={turn.name}
              since={since}
              busy={status !== null}
              onSkip={() => passOrSkip({ action: "skip", target: turn.id }, "Skipping…")}
            />
          )}
          {message}
        </Card>
      )}

      <History moves={moves} players={players} />
    </section>
  );
}
