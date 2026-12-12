"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, IconButton } from "@mahry/ds";
import { Menu } from "lucide-react";
import type { Move, Player, Stored } from "@/lib/room";
import { activePlayers, hostOf, whoseTurn, winnerOf } from "@/lib/rules";

type View = "closed" | "options" | "leave" | "end";

// "Ana, Bo and Cai"
const list = (names: string[]) =>
  names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

// The ☰ button and its bottom sheet: leave, or (host only) end the game. Both ask first.
export default function RoomMenu({
  code,
  me,
  players,
  moves,
  started,
  onLeft,
  onEnded,
}: {
  code: string;
  me: Stored;
  players: Player[];
  moves: Move[];
  started: boolean;
  onLeft: () => void;
  onEnded: (endedAt: string) => void;
}) {
  const [view, setView] = useState<View>("closed");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  // <dialog> traps focus and closes on Escape by itself; this only keeps it in step with `view`.
  useEffect(() => {
    if (view === "closed") dialog.current?.close();
    else if (!dialog.current?.open) dialog.current?.showModal();
  }, [view]);

  const active = activePlayers(players);
  const host = hostOf(players);
  const isHost = host?.id === me.playerId;

  // What happens to the game if I go: who plays next, and who becomes host.
  const without = players.map((p) => (p.id === me.playerId ? { ...p, left_at: "now" } : p));
  const myTurn = started && whoseTurn(players, moves)?.id === me.playerId;
  const nextUp = whoseTurn(without, moves)?.name;
  const nextHost = hostOf(without)?.name;
  let handover = "";
  const winner = started ? winnerOf(without, moves)?.name : undefined;
  if (winner) {
    handover = ` ${winner} wins the game.`;
  } else if (myTurn && nextUp) {
    handover = ` Play moves to ${nextUp}${isHost ? ", who becomes host" : ""}.`;
  } else if (isHost && nextHost) {
    handover = ` ${nextHost} becomes host.`;
  }

  function open(next: View) {
    setError(null);
    setView(next);
  }

  async function send(action: "leave" | "end") {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/rooms/${code}/${action}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ playerId: me.playerId, token: me.token }),
      });
      const data = await res.json();
      if (res.ok) {
        setView("closed");
        if (action === "leave") onLeft();
        else onEnded(data.endedAt);
      } else {
        setError("That didn’t work. Try again.");
      }
    } catch {
      setError("Couldn’t reach the server. Try again.");
    }
    setBusy(false);
  }

  return (
    <>
      <IconButton
        type="button"
        variant="tertiary"
        label="Room options"
        onClick={() => open("options")}
        icon={<Menu aria-hidden="true" className="size-full" />}
      />
      <dialog
        ref={dialog}
        onClose={() => setView("closed")}
        // A click on the dimmed backdrop lands on the dialog itself: close.
        onClick={(e) => e.target === dialog.current && setView("closed")}
        aria-labelledby="room-menu-title"
        className="mx-auto mb-0 mt-auto w-full max-w-md rounded-t-2xl bg-container-high p-0 text-fg-primary backdrop:bg-black/45"
      >
        <div className="flex flex-col gap-3 px-5 py-6">
          {view === "options" && (
            <>
              <h2 id="room-menu-title" className="font-heading text-heading-sm">
                Room options
              </h2>
              <p className="text-body-sm text-fg-secondary">
                Room {code} · {isHost ? "you’re the host" : `${host?.name} is the host`}
              </p>
              <Option title="Leave game" note="You’ll lose your seat and lives." onClick={() => open("leave")} />
              {isHost && (
                <Option
                  title={<span className="text-fg-error">End game for everyone</span>}
                  note="Only you, the host, can do this."
                  onClick={() => open("end")}
                />
              )}
              <Button type="button" variant="ghost" onClick={() => setView("closed")} label="Keep playing" />
            </>
          )}
          {(view === "leave" || view === "end") && (
            <>
              <h2 id="room-menu-title" className="font-heading text-heading-sm">
                {view === "leave" ? `Leave room ${code}?` : `End the game for ${list(active.map((p) => p.name))}?`}
              </h2>
              <p className="text-fg-secondary">
                {view === "leave"
                  ? `You’ll lose your seat and lives.${handover}`
                  : "This can’t be undone. Everyone can still read the chain."}
              </p>
              <Button
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => send(view)}
                label={view === "leave" ? "Leave game" : "End game for everyone"}
              />
              <Button
                type="button"
                variant="tertiary"
                onClick={() => setView("closed")}
                label={view === "leave" ? "Stay" : "Keep playing"}
              />
              {error && (
                <p role="alert" className="text-body-sm text-fg-error">
                  {error}
                </p>
              )}
            </>
          )}
        </div>
      </dialog>
    </>
  );
}

function Option({ title, note, onClick }: { title: ReactNode; note: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-h-14 flex-col gap-0.5 rounded-xl border border-border-secondary px-4 py-2.5 text-left"
    >
      <span className="text-label-lg">{title}</span>
      <span className="text-body-sm text-fg-secondary">{note}</span>
    </button>
  );
}
