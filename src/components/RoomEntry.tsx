"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { NAME_MAX, cleanCode, cleanName, storageKey, type Stored } from "@/lib/room";

// Home-page block: make a new room, or go to one by code. Sits above the v1 game.
export default function RoomEntry() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    <section className="mx-auto flex w-full max-w-md flex-col gap-3 px-4 pt-6">
      <h2 className="text-sm text-zinc-500">Play with friends</h2>
      <form onSubmit={newRoom} className="flex gap-2">
        <input
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
          placeholder="Your name"
          maxLength={NAME_MAX}
          className="min-w-0 flex-1 rounded-lg border border-zinc-400 bg-transparent px-3 py-2"
        />
        <button
          type="submit"
          disabled={busy}
          className="shrink-0 rounded-lg border border-zinc-400 px-3 py-2 disabled:opacity-50"
        >
          {busy ? "Creating…" : "New room"}
        </button>
      </form>
      <form onSubmit={join} className="flex gap-2">
        <input
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            setError(null);
          }}
          placeholder="Room code"
          maxLength={4}
          autoCapitalize="characters"
          autoCorrect="off"
          className="min-w-0 flex-1 rounded-lg border border-zinc-400 bg-transparent px-3 py-2 uppercase"
        />
        <button type="submit" className="shrink-0 rounded-lg border border-zinc-400 px-3 py-2">
          Join with code
        </button>
      </form>
      {error && <p className="text-red-500">{error}</p>}
      <hr className="mt-3 border-zinc-300 dark:border-zinc-700" />
    </section>
  );
}
