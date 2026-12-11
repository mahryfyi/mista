"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabaseBrowser } from "@/lib/supabase-browser";
import {
  NAME_MAX,
  cleanCode,
  cleanName,
  storageKey,
  type Player,
  type Stored,
} from "@/lib/room";

// A room: join it (if you haven't), see the code, share it, watch players arrive live.
export default function Room({ code }: { code: string }) {
  // An impossible code (wrong length, has O/I/L...) can't be a room: never ask the database.
  const validCode = cleanCode(code) !== null;
  // undefined = haven't looked in localStorage yet (the server has none, so this runs after mount).
  const [me, setMe] = useState<Stored | null | undefined>(undefined);
  const [status, setStatus] = useState<"loading" | "ready" | "not-found">(
    validCode ? "loading" : "not-found",
  );
  const [players, setPlayers] = useState<Player[]>([]);

  const [name, setName] = useState("");
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);

  // Who am I in this room? Only the browser knows.
  useEffect(() => {
    let stored: Stored | null = null;
    try {
      const raw = localStorage.getItem(storageKey(code));
      const data = raw ? JSON.parse(raw) : null;
      if (typeof data?.playerId === "string" && typeof data?.token === "string") stored = data;
    } catch {
      // corrupt JSON: treat as not joined
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMe(stored);
  }, [code]);

  // Live player list. Subscribe FIRST, fetch once the subscription is live, and merge by id,
  // so a player who joins in between can't be missed (and duplicates are harmless).
  useEffect(() => {
    if (!validCode) return;
    const supabase = supabaseBrowser();
    let cancelled = false;

    function merge(incoming: Player[]) {
      setPlayers((prev) => {
        const byId = new Map(prev.map((p) => [p.id, p]));
        for (const p of incoming) byId.set(p.id, { id: p.id, name: p.name, seat: p.seat });
        return [...byId.values()].sort((a, b) => a.seat - b.seat);
      });
    }

    async function load() {
      const room = await supabase.from("rooms").select("code").eq("code", code).maybeSingle();
      if (cancelled) return;
      if (!room.data) {
        setStatus("not-found");
        return;
      }
      const list = await supabase
        .from("players")
        .select("id, name, seat")
        .eq("room_code", code)
        .order("seat");
      if (cancelled) return;
      merge(list.data ?? []);
      setStatus("ready");
    }

    const channel = supabase
      .channel(`room:${code}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "players", filter: `room_code=eq.${code}` },
        (payload) => merge([payload.new as Player]),
      )
      .subscribe((s) => {
        // Also loads if live updates fail, so the page still works (just without live updates).
        // Runs again after a reconnect, which refetches anything missed.
        if (s === "SUBSCRIBED" || s === "CHANNEL_ERROR" || s === "TIMED_OUT") load();
      });

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [code, validCode]);

  async function join(e: React.FormEvent) {
    e.preventDefault();
    if (joining) return;
    const clean = cleanName(name);
    if (!clean) {
      setError("Type your name (1–20 characters).");
      return;
    }
    setJoining(true);
    setError(null);
    let problem: string | null = null;
    try {
      const res = await fetch(`/api/rooms/${code}/join`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: clean }),
      });
      if (res.status === 404) {
        setStatus("not-found");
      } else if (res.ok) {
        const data = await res.json();
        const stored: Stored = { playerId: data.playerId, token: data.token };
        localStorage.setItem(storageKey(code), JSON.stringify(stored));
        setMe(stored);
      } else {
        problem =
          res.status === 409 ? "Lots of people joined at once. Try again." : "Couldn't join. Try again.";
      }
    } catch {
      problem = "Couldn't join. Try again."; // offline, or the server sent something unreadable
    }
    setJoining(false);
    if (problem) setError(problem);
  }

  // Phone share sheet if there is one, otherwise copy the link.
  async function share() {
    const url = `${location.origin}/room/${code}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Cities", text: `Join my Cities game: ${code}`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setShareNote("Link copied");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return; // closed the share sheet
      setShareNote(url); // couldn't copy: show it so it can be copied by hand
    }
  }

  if (status === "not-found") {
    return (
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center gap-4 px-4 py-16 text-center">
        <p className="text-2xl font-bold">Room not found</p>
        <p className="text-zinc-500">
          There&apos;s no room with the code {code}. Check it and try again.
        </p>
        <Link href="/" className="rounded border border-zinc-400 px-4 py-2 text-sm">
          Back to start
        </Link>
      </main>
    );
  }

  if (me === undefined || status === "loading") {
    return <main className="p-10 text-center text-zinc-500">Loading…</main>;
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-10">
      <div className="text-center">
        <p className="text-sm text-zinc-500">Room code</p>
        <p className="text-7xl font-bold tracking-widest">{code}</p>
        <button
          type="button"
          onClick={share}
          className="mt-3 rounded border border-zinc-400 px-4 py-2 text-sm"
        >
          Share link
        </button>
        {shareNote && <p className="mt-2 break-all text-sm text-zinc-500">{shareNote}</p>}
      </div>

      {me === null && (
        <form onSubmit={join} className="flex flex-col gap-2">
          <p className="text-zinc-500">Pick a name to join this room.</p>
          <input
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            placeholder="Your name"
            maxLength={NAME_MAX}
            autoFocus
            className="w-full rounded-lg border border-zinc-400 bg-transparent px-4 py-3 text-xl"
          />
          <button
            type="submit"
            disabled={joining}
            className="rounded-lg border border-zinc-400 px-4 py-2 disabled:opacity-50"
          >
            {joining ? "Joining…" : "Join"}
          </button>
          {error && <p className="text-red-500">{error}</p>}
        </form>
      )}

      <div>
        <h2 className="mb-2 text-sm text-zinc-500">Players ({players.length})</h2>
        <ol className="flex flex-col gap-1">
          {players.map((p) => (
            <li key={p.id} className="flex items-center gap-3 text-lg">
              <span className="w-8 text-right text-zinc-500">{p.seat + 1}.</span>
              <span>{p.name}</span>
              {me?.playerId === p.id && <span className="text-sm text-zinc-500">(you)</span>}
            </li>
          ))}
        </ol>
      </div>
    </main>
  );
}
