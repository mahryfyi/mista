"use client";

import { useState } from "react";
import { Badge, Button, Card } from "@mahry/ds";
import { Share } from "lucide-react";
import type { Player, Stored } from "@/lib/room";
import { activePlayers, hostOf } from "@/lib/rules";

// Before the game: the code to pass round, who's in, and the host's Start button.
export default function Lobby({
  code,
  me,
  players,
  onShare,
  onStarted,
}: {
  code: string;
  me: Stored;
  players: Player[];
  onShare: () => void;
  onStarted: (startedAt: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const host = hostOf(players);
  const isHost = host?.id === me.playerId;
  const myName = players.find((p) => p.id === me.playerId)?.name;
  const active = activePlayers(players);
  const enough = active.length >= 2;

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/rooms/${code}/start`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ playerId: me.playerId, token: me.token }),
      });
      const data = await res.json();
      if (res.ok) return onStarted(data.startedAt);
      setError("Couldn’t start the game. Try again.");
    } catch {
      setError("Couldn’t reach the server. Try again.");
    }
    setBusy(false);
  }

  return (
    <section className="flex flex-1 flex-col gap-3">
      <Card className="flex flex-col items-center gap-1.5 px-4 py-6">
        <p className="text-body-sm text-fg-secondary">Room code</p>
        <p className="font-mono text-display-md font-bold">{code}</p>
        <Button type="button" variant="tertiary" onClick={onShare} hasIconLeft iconLeft={<Share aria-hidden="true" className="size-4" />} label="Share invite" />
      </Card>

      <h2 className="font-heading text-heading-sm">Players</h2>
      <Card className="px-3">
        <ol>
          {active.map((p, i) => (
            <li
              key={p.id}
              className="flex min-h-13 items-center gap-3 border-b border-border-tertiary last:border-b-0"
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-recessed text-body-sm">
                {i + 1}
              </span>
              <span className="min-w-0 flex-1 truncate text-body-md">{p.name}</span>
              {p.id === host?.id && <Badge>Host</Badge>}
            </li>
          ))}
        </ol>
      </Card>

      <div className="mt-auto flex flex-col gap-1 pt-6 text-center">
        {isHost ? (
          <>
            {!enough && (
              <p className="text-body-sm text-fg-secondary">Waiting for someone else to join</p>
            )}
            <Button
              type="button"
              variant="secondary"
              onClick={start}
              disabled={busy || !enough}
              label={busy ? "Starting…" : "Start"}
            />
          </>
        ) : (
          <>
            <p className="text-label-lg">Waiting for {host?.name ?? "the host"} to start the game</p>
            <p className="text-body-sm text-fg-secondary">
              You’re in as {myName}. You can leave this screen and come back.
            </p>
          </>
        )}
        {error && (
          <p role="alert" className="text-body-sm text-fg-error">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}
