"use client";

import { useEffect, useState } from "react";
import { Button } from "@mahry/ds";
import { BrandHeader, screenClass } from "@/components/ui";

const STILL_WAITING_MS = 30_000;

// "Bo", "Bo or Cai", "Bo, Cai or Dee"
const anyOf = (names: string[]) =>
  names.length < 2 ? (names[0] ?? "someone") : `${names.slice(0, -1).join(", ")} or ${names.at(-1)}`;

// The asker's side: nothing to do until another player answers.
export default function RejoinWaiting({
  name,
  others,
  onNewPlayer,
  onCancel,
}: {
  name: string; // the seat asked for
  others: string[]; // who can answer
  onNewPlayer: () => void;
  onCancel: () => void;
}) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), STILL_WAITING_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <main className={`${screenClass} gap-5`}>
      <BrandHeader />
      <div role="status" className="flex flex-col gap-2">
        <h1 className="font-heading text-heading-md font-bold">Waiting for someone to let you in</h1>
        <p className="text-fg-secondary">
          You asked to rejoin as {name}. Ask {anyOf(others)} to look at their phone.
        </p>
        {slow && <p className="text-body-sm">Still waiting. Nobody has answered yet.</p>}
      </div>
      <div className="flex flex-col gap-2">
        {slow && (
          <Button type="button" variant="secondary" onClick={onNewPlayer} label="Join as a new player" />
        )}
        <Button type="button" variant="tertiary" onClick={onCancel} label="Cancel" />
      </div>
    </main>
  );
}
