"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button, IconButton } from "@mahry/ds";
import { ArrowLeft, Menu, UserPlus } from "lucide-react";
import Lobby from "@/components/Lobby";
import PlayerGrid from "@/components/PlayerGrid";
import RoomPlay from "@/components/RoomPlay";
import { BrandHeader, inputClass, screenClass } from "@/components/ui";
import { supabaseBrowser } from "@/lib/supabase-browser";
import {
  NAME_MAX,
  cleanCode,
  cleanName,
  storageKey,
  type Move,
  type Player,
  type Stored,
} from "@/lib/room";
import { requiredLetter, whoseTurn } from "@/lib/rules";

// Merge by move number: an update that arrives twice (live AND fetched) is simply ignored.
function mergeMoves(prev: Move[], incoming: Move[]): Move[] {
  const bySeq = new Map(prev.map((m) => [m.seq, m]));
  for (const m of incoming) bySeq.set(m.seq, m);
  return [...bySeq.values()].sort((a, b) => a.seq - b.seq);
}

// The room row: what's needed to start, and to know whether it has.
type RoomState = { start_letter: string; started_at: string | null };

// A room: join it (if you haven't), see the code, share it, play, watch players and moves arrive live.
export default function Room({ code }: { code: string }) {
  // An impossible code (wrong length, has O/I/L...) can't be a room: never ask the database.
  const validCode = cleanCode(code) !== null;
  // undefined = haven't looked in localStorage yet (the server has none, so this runs after mount).
  const [me, setMe] = useState<Stored | null | undefined>(undefined);
  const [status, setStatus] = useState<"loading" | "ready" | "not-found">(
    validCode ? "loading" : "not-found",
  );
  const [players, setPlayers] = useState<Player[]>([]);
  const [moves, setMoves] = useState<Move[]>([]);
  const [room, setRoom] = useState<RoomState | null>(null);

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

  // Live players and moves. Subscribe FIRST, fetch once the subscription is live, and merge
  // (players by id, moves by seq), so anything that happens in between can't be missed and
  // duplicates are harmless.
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

    // A room only ever moves forward (lobby -> playing), so an older answer can't undo a newer one.
    function mergeRoom(incoming: RoomState) {
      setRoom((prev) => ({
        start_letter: incoming.start_letter,
        started_at: incoming.started_at ?? prev?.started_at ?? null,
      }));
    }

    async function load() {
      const [room, list, played] = await Promise.all([
        supabase.from("rooms").select("start_letter, started_at").eq("code", code).maybeSingle(),
        supabase.from("players").select("id, name, seat").eq("room_code", code).order("seat"),
        supabase
          .from("moves")
          .select("seq, player_id, kind, city, normalised, letter, manual, at")
          .eq("room_code", code)
          .order("seq"),
      ]);
      if (cancelled) return;
      if (!room.data) {
        setStatus("not-found");
        return;
      }
      mergeRoom(room.data);
      merge(list.data ?? []);
      setMoves((prev) => mergeMoves(prev, (played.data ?? []) as Move[]));
      setStatus("ready");
    }

    const channel = supabase
      .channel(`room:${code}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "players", filter: `room_code=eq.${code}` },
        (payload) => merge([payload.new as Player]),
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "moves", filter: `room_code=eq.${code}` },
        (payload) => setMoves((prev) => mergeMoves(prev, [payload.new as Move])),
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "rooms", filter: `code=eq.${code}` },
        (payload) => mergeRoom(payload.new as RoomState),
      )
      .subscribe((s) => {
        // Also loads if live updates fail, so the page still works (just without live updates).
        // Runs again after a reconnect, which refetches anything missed.
        if (s === "SUBSCRIBED" || s === "CHANNEL_ERROR" || s === "TIMED_OUT") load();
      });

    // Live updates sent while this tab was hidden (a locked phone) are lost for good: nothing
    // asks for them again. So when the tab comes back, fetch everything. Merging makes it safe.
    function onVisibilityChange() {
      if (document.visibilityState === "visible") load();
    }
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibilityChange);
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
      <main className={`${screenClass} items-center py-16 text-center`}>
        <p className="font-heading text-heading-sm">Room not found</p>
        <p className="text-fg-secondary">
          There&apos;s no room with the code {code}. Check it and try again.
        </p>
        <Button asChild variant="tertiary">
          <Link href="/">Back to home</Link>
        </Button>
      </main>
    );
  }

  if (me === undefined || status === "loading" || room === null) {
    return <main className="p-10 text-center text-fg-secondary">Loading…</main>;
  }

  // Not in this room yet: the join screen.
  if (me === null) {
    return (
      <main className={`${screenClass} gap-5`}>
        <BrandHeader />
        <h1 className="font-heading text-heading-md font-bold">Join room {code}</h1>
        {players.length > 0 && (
          <p className="text-body-sm text-fg-secondary">
            Playing now: {players.map((p) => p.name).join(", ")}
          </p>
        )}
        <form onSubmit={join} className="flex flex-col gap-3.5">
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
              autoFocus
              className={inputClass}
            />
          </label>
          <Button
            type="submit"
            variant="secondary"
            disabled={joining}
            label={joining ? "Joining…" : "Join"}
          />
          {error && (
            <p role="alert" className="text-body-sm text-fg-error">
              {error}
            </p>
          )}
        </form>
      </main>
    );
  }

  // Derived from the moves, never stored: whose turn it is and which letter is needed.
  const turn = whoseTurn(players, moves);
  const required = requiredLetter(room.start_letter, moves);
  const startedAt = room.started_at;

  return (
    <main className={`${screenClass} flex-1`}>
      <header className="flex min-h-11 items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Link href="/" aria-label="Home" className="flex h-11 w-9 items-center">
            <ArrowLeft aria-hidden="true" className="size-5" />
          </Link>
          <div className="flex flex-col leading-tight">
            <h1 className="text-label-lg">Room {code}</h1>
            <p className="text-body-sm text-fg-secondary">
              {players.length} {players.length === 1 ? "player" : "players"}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <IconButton
            type="button"
            variant="tertiary"
            label="Invite player"
            onClick={share}
            icon={<UserPlus aria-hidden="true" className="size-full" />}
          />
          {/* Opens nothing yet: leaving and ending arrive in step 5. */}
          <IconButton
            type="button"
            variant="tertiary"
            label="Room options"
            icon={<Menu aria-hidden="true" className="size-full" />}
          />
        </div>
      </header>
      {shareNote && (
        <p role="status" className="break-all text-right text-body-sm text-fg-secondary">
          {shareNote}
        </p>
      )}

      {startedAt === null ? (
        <Lobby
          code={code}
          me={me}
          players={players}
          onShare={share}
          onStarted={(at) => setRoom({ ...room, started_at: at })}
        />
      ) : (
        <>
          <PlayerGrid players={players} turnId={turn?.id} myId={me.playerId} />
          <RoomPlay
            code={code}
            me={me}
            players={players}
            moves={moves}
            turn={turn}
            required={required}
            since={moves.at(-1)?.at ?? startedAt}
            onMove={(m) => setMoves((prev) => mergeMoves(prev, [m]))}
          />
        </>
      )}
    </main>
  );
}
