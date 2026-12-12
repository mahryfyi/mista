"use client";

import { useState } from "react";
import { Button } from "@mahry/ds";
import Sheet from "@/components/Sheet";
import type { Player, RejoinRequest, Stored } from "@/lib/room";

// Asks a player already in the game: should this person get that seat back?
export default function ApproveRejoin({
  code,
  me,
  players,
  requests,
}: {
  code: string;
  me: Stored;
  players: Player[]; // the ones still in the game
  requests: RejoinRequest[];
}) {
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // One at a time, oldest first, and never for your own seat.
  const request = requests
    .filter(
      (r) =>
        r.status === "pending" &&
        r.player_id !== me.playerId &&
        !dismissed.includes(r.id) &&
        players.some((p) => p.id === r.player_id),
    )
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))[0];
  const name = players.find((p) => p.id === request?.player_id)?.name;

  function dismiss() {
    if (request) setDismissed((prev) => [...prev, request.id]);
    setError(null);
  }

  async function answer(approve: boolean) {
    if (!request) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/rooms/${code}/rejoin/answer`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ playerId: me.playerId, token: me.token, requestId: request.id, approve }),
      });
      // 409: someone else answered first. Either way there's nothing left to ask.
      if (res.ok || res.status === 409) dismiss();
      else setError("That didn’t work. Try again.");
    } catch {
      setError("Couldn’t reach the server. Try again.");
    }
    setBusy(false);
  }

  return (
    <Sheet open={request !== undefined} onDismiss={dismiss} labelledBy="rejoin-title">
      <h2 id="rejoin-title" className="font-heading text-heading-sm">
        Someone wants to rejoin as {name}
      </h2>
      <p className="text-fg-secondary">
        Let them in? {name} keeps their lives and turn. The old device loses access.
      </p>
      <Button type="button" variant="secondary" disabled={busy} onClick={() => answer(true)} label="Let them in" />
      <Button
        type="button"
        variant="tertiary"
        disabled={busy}
        onClick={() => answer(false)}
        label="Don’t let them in"
      />
      {error && (
        <p role="alert" className="text-body-sm text-fg-error">
          {error}
        </p>
      )}
    </Sheet>
  );
}
