"use client";

import { useEffect, useState } from "react";
import { Card } from "@mahry/ds";
import type { Move, Player } from "@/lib/room";

// "a minute ago" for fresh moves, the clock time for older ones, the date before today.
function when(at: string, now: number): string {
  const then = new Date(at);
  const minutes = Math.floor((now - then.getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes === 1) return "a minute ago";
  if (minutes < 5) return `${minutes} minutes ago`;
  if (then.toDateString() !== new Date(now).toDateString()) {
    return then.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  }
  return then.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

// The chain so far, newest first. Players who left keep their names on their moves.
export default function History({ moves, players }: { moves: Move[]; players: Player[] }) {
  // For the "a minute ago" times.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  if (moves.length === 0) return null;
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? "?";

  return (
    <Card className="px-3">
      <ol>
        {[...moves].reverse().map((m) => (
          <li
            key={m.seq}
            className="flex min-h-12 items-center gap-2 border-b border-border-tertiary py-1 last:border-b-0"
          >
            <span className="w-7 shrink-0 font-mono text-body-sm text-fg-secondary">{m.seq}</span>
            <span className="min-w-0 flex-1 break-words text-body-md">
              {m.kind === "city" ? m.city : <span className="italic text-fg-secondary">passed</span>}
              {m.manual && (
                <span className="ml-2 rounded border border-border-secondary px-1.5 text-caption-default text-fg-secondary">
                  manual
                </span>
              )}
            </span>
            <span className="flex flex-col items-end leading-tight">
              <span className="text-label-md">{nameOf(m.player_id)}</span>
              <span className="text-caption-default text-fg-secondary">{when(m.at, now)}</span>
            </span>
          </li>
        ))}
      </ol>
    </Card>
  );
}
