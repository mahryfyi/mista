"use client";

import { useState } from "react";
import { Button, Card } from "@mahry/ds";
import { ChevronRight } from "lucide-react";
import { BrandHeader, inputClass, screenClass } from "@/components/ui";
import { NAME_MAX, cleanName, type Move, type Player } from "@/lib/room";
import { hostOf, livesLeft } from "@/lib/rules";

// Browsers built into chat apps often forget what was saved, taking the seat with it. This spots
// the usual ones by user agent: a helpful extra, not reliable (WhatsApp on iPhone looks like Safari).
const CHAT_APP = /Instagram|FBAN|FBAV|FB_IAB|WhatsApp/;

// Not in this room (yet, or any more): take a seat back, or join as someone new.
export default function JoinScreen({
  code,
  players,
  moves,
  started,
  notice,
  joining,
  error,
  onJoin,
  onAsk,
}: {
  code: string;
  players: Player[]; // the ones still in the game
  moves: Move[];
  started: boolean;
  notice: string | null; // why a rejoin didn't work
  joining: boolean;
  error: string | null;
  onJoin: (name: string) => void;
  onAsk: (playerId: string) => void;
}) {
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState<string | null>(null);
  const hostId = hostOf(players)?.id;
  // Someone else has to let you in, so a lone seat can't be claimed back.
  const claimable = players.length >= 2;
  // Only ever drawn in the browser (the room shows "Loading…" on the server), so this is safe.
  const inChatApp = CHAT_APP.test(navigator.userAgent);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const clean = cleanName(name);
    if (!clean) return setNameError("Type your name (1–20 characters).");
    onJoin(clean);
  }

  const detail = (p: Player) => {
    const lives = livesLeft(moves, p.id);
    return [p.id === hostId ? "Host" : null, started ? `${lives} ${lives === 1 ? "life" : "lives"}` : null]
      .filter(Boolean)
      .join(" · ");
  };

  return (
    <main className={`${screenClass} gap-5`}>
      <BrandHeader />
      <h1 className="font-heading text-heading-md font-bold">Join room {code}</h1>
      {inChatApp && (
        <p className="rounded-xl bg-container-info px-4 py-3 text-body-sm">
          Opened from a chat app? Open this page in your browser first, so your seat is saved.
        </p>
      )}
      {notice && (
        <p role="alert" className="rounded-xl bg-container-info px-4 py-3 text-body-sm">
          {notice}
        </p>
      )}

      {claimable && (
        <section className="flex flex-col gap-2">
          <h2 className="font-heading text-heading-sm">Already playing?</h2>
          <p className="text-body-sm text-fg-secondary">
            Tap your name. Someone in the game will let you in.
          </p>
          <Card className="px-3">
            <ul>
              {players.map((p) => (
                <li key={p.id} className="border-b border-border-tertiary last:border-b-0">
                  <button
                    type="button"
                    onClick={() => onAsk(p.id)}
                    className="flex min-h-14 w-full items-center gap-2 py-1.5 text-left"
                  >
                    <span className="flex min-w-0 flex-1 flex-col leading-snug">
                      <span className="truncate text-label-lg">{p.name}</span>
                      <span className="text-body-sm text-fg-secondary">{detail(p)}</span>
                    </span>
                    <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-fg-secondary" />
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      )}

      <section className="flex flex-col gap-2">
        {claimable && <h2 className="font-heading text-heading-sm">New here?</h2>}
        {!claimable && players.length > 0 && (
          <p className="text-body-sm text-fg-secondary">
            Playing now: {players.map((p) => p.name).join(", ")}
          </p>
        )}
        <form onSubmit={submit} className="flex flex-col gap-3.5">
          <label className="flex flex-col gap-1.5">
            <span className="text-label-md">Your name</span>
            <input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setNameError(null);
              }}
              placeholder="e.g. Adam"
              maxLength={NAME_MAX}
              autoFocus={!claimable}
              className={inputClass}
            />
          </label>
          <Button
            type="submit"
            variant="secondary"
            disabled={joining}
            label={joining ? "Joining…" : "Join"}
          />
          {(nameError || error) && (
            <p role="alert" className="text-body-sm text-fg-error">
              {nameError ?? error}
            </p>
          )}
        </form>
      </section>
    </main>
  );
}
