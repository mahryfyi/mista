"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Divider } from "@mahry/ds";
import { inputClass } from "@/components/ui";
import { NAME_MAX, cleanCode, cleanName, storageKey, type Stored } from "@/lib/room";

// Home-page block: make a new room, or go to one by code.
export default function RoomEntry() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Next keeps this page alive while you're in a room. Coming back, the button must work again.
  useEffect(() => () => setBusy(false), []);

  async function newRoom(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const clean = cleanName(name);
    if (!clean) {
      setError("Type your name first (1–20 characters).");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: clean }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const stored: Stored = { playerId: data.playerId, token: data.token };
      localStorage.setItem(storageKey(data.code), JSON.stringify(stored));
      router.push(`/room/${data.code}`);
    } catch {
      setError("Couldn't create a room. Try again.");
      setBusy(false);
    }
  }

  function join(e: React.FormEvent) {
    e.preventDefault();
    const clean = cleanCode(code);
    if (!clean) {
      setError("Room codes are 4 letters.");
      return;
    }
    router.push(`/room/${clean}`);
  }

  return (
    <section className="flex flex-col gap-3.5">
      <h2 className="font-heading text-heading-sm">Start playing</h2>
      <form onSubmit={newRoom} className="flex flex-col gap-3.5">
        <label className="flex flex-col gap-1.5">
          <span className="text-label-md">Your name</span>
          <input
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            placeholder="e.g. Adam"
            maxLength={NAME_MAX}
            className={inputClass}
          />
        </label>
        <Button
          type="submit"
          variant="secondary"
          disabled={busy}
          label={busy ? "Creating…" : "Create a room"}
        />
      </form>
      <div className="flex items-center gap-2.5">
        <Divider className="flex-1" />
        <span className="text-caption-default text-fg-secondary">or join with a code</span>
        <Divider className="flex-1" />
      </div>
      <form onSubmit={join} className="flex flex-col gap-1.5">
        <label htmlFor="code" className="text-label-md">
          Room code
        </label>
        <div className="flex items-center gap-2">
          <input
            id="code"
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setError(null);
            }}
            placeholder="e.g. RZHY"
            maxLength={4}
            autoCapitalize="characters"
            autoCorrect="off"
            className={`${inputClass} uppercase placeholder:normal-case`}
          />
          <Button type="submit" variant="secondary" className="w-20 shrink-0" label="Join" />
        </div>
      </form>
      {error && (
        <p role="alert" className="text-body-sm text-fg-error">
          {error}
        </p>
      )}
    </section>
  );
}
