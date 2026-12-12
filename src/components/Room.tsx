"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, IconButton } from "@mahry/ds";
import { ArrowLeft, UserPlus } from "lucide-react";
import ApproveRejoin from "@/components/ApproveRejoin";
import EndedGame from "@/components/EndedGame";
import JoinScreen from "@/components/JoinScreen";
import Lobby from "@/components/Lobby";
import LostSeat from "@/components/LostSeat";
import PlayerGrid from "@/components/PlayerGrid";
import RejoinWaiting from "@/components/RejoinWaiting";
import RoomMenu from "@/components/RoomMenu";
import RoomPlay from "@/components/RoomPlay";
import { screenClass } from "@/components/ui";
import useRejoin from "@/components/useRejoin";
import { supabaseBrowser } from "@/lib/supabase-browser";
import {
  cleanCode,
  storageKey,
  type Move,
  type Player,
  type RejoinRequest,
  type Stored,
} from "@/lib/room";
import { activePlayers, hostOf, requiredLetter, turnStartedAt, whoseTurn } from "@/lib/rules";

// Merge by move number: an update that arrives twice (live AND fetched) is simply ignored.
function mergeMoves(prev: Move[], incoming: Move[]): Move[] {
  const bySeq = new Map(prev.map((m) => [m.seq, m]));
  for (const m of incoming) bySeq.set(m.seq, m);
  return [...bySeq.values()].sort((a, b) => a.seq - b.seq);
}

// The room row: what's needed to start, and to know whether it has.
type RoomState = {
  start_letter: string;
  started_at: string | null;
  ended_at: string | null;
  ended_by: string | null;
};

// A room: join it (if you haven't), see the code, share it, play, watch players and moves arrive live.
export default function Room({ code }: { code: string }) {
  // An impossible code (wrong length, has O/I/L...) can't be a room: never ask the database.
  const validCode = cleanCode(code) !== null;
  // undefined = haven't looked in localStorage yet (the server has none, so this runs after mount).
  const [me, setMe] = useState<Stored | null | undefined>(undefined);
  const router = useRouter();
  const [status, setStatus] = useState<"loading" | "ready" | "not-found">(
    validCode ? "loading" : "not-found",
  );
  const [players, setPlayers] = useState<Player[]>([]);
  const [moves, setMoves] = useState<Move[]>([]);
  const [room, setRoom] = useState<RoomState | null>(null);

  const [requests, setRequests] = useState<RejoinRequest[]>([]);

  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [lost, setLost] = useState(false); // this device's key has been replaced
  const [welcomeAt, setWelcomeAt] = useState<number | null>(null); // moves played when rejoined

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
        for (const p of incoming) {
          // Once someone has left they stay left, so an older answer can't bring them back.
          const left_at = p.left_at ?? byId.get(p.id)?.left_at ?? null;
          byId.set(p.id, { id: p.id, name: p.name, seat: p.seat, left_at });
        }
        return [...byId.values()].sort((a, b) => a.seat - b.seat);
      });
    }

    // A room only ever moves forward (lobby -> playing -> ended), so an older answer can't undo a newer one.
    function mergeRoom(incoming: RoomState) {
      setRoom((prev) => ({
        start_letter: incoming.start_letter,
        started_at: incoming.started_at ?? prev?.started_at ?? null,
        ended_at: incoming.ended_at ?? prev?.ended_at ?? null,
        ended_by: incoming.ended_by ?? prev?.ended_by ?? null,
      }));
    }

    // A request only moves forward too.
    const rank = { pending: 0, approved: 1, claiming: 2, claimed: 3, declined: 4, cancelled: 4 };
    function mergeRequests(incoming: RejoinRequest[]) {
      setRequests((prev) => {
        const byId = new Map(prev.map((r) => [r.id, r]));
        for (const r of incoming) {
          const old = byId.get(r.id);
          if (!old || rank[r.status] >= rank[old.status]) byId.set(r.id, r);
        }
        return [...byId.values()];
      });
    }

    async function load() {
      const [room, list, played, asks] = await Promise.all([
        supabase.from("rooms").select("start_letter, started_at, ended_at, ended_by").eq("code", code).maybeSingle(),
        supabase.from("players").select("id, name, seat, left_at").eq("room_code", code).order("seat"),
        supabase
          .from("moves")
          .select("seq, player_id, kind, city, normalised, letter, manual, at")
          .eq("room_code", code)
          .order("seq"),
        supabase.from("rejoin_requests").select("id, player_id, status, created_at").eq("room_code", code),
      ]);
      if (cancelled) return;
      if (!room.data) {
        setStatus("not-found");
        return;
      }
      mergeRoom(room.data);
      merge(list.data ?? []);
      setMoves((prev) => mergeMoves(prev, (played.data ?? []) as Move[]));
      mergeRequests((asks.data ?? []) as RejoinRequest[]);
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
        { event: "UPDATE", schema: "public", table: "players", filter: `room_code=eq.${code}` },
        (payload) => merge([payload.new as Player]), // someone left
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
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "rejoin_requests", filter: `room_code=eq.${code}` },
        (payload) => {
          if (payload.eventType !== "DELETE") mergeRequests([payload.new as RejoinRequest]);
        },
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

  const rejoin = useRejoin(code, requests, (stored) => {
    localStorage.setItem(storageKey(code), JSON.stringify(stored));
    setMe(stored);
    setLost(false);
    setWelcomeAt(moves.length);
  });

  // Is my key still good? Asked on arrival, when the tab comes back, and when my seat is claimed.
  const claims = requests.filter((r) => r.player_id === me?.playerId && r.status === "claimed").length;
  useEffect(() => {
    if (!me || !validCode) return;
    let cancelled = false;
    async function check() {
      try {
        const res = await fetch(`/api/rooms/${code}/seat`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(me),
        });
        if (!cancelled && (res.ok || res.status === 401)) setLost(res.status === 401);
      } catch {
        // offline: keep what we had
      }
    }
    check();
    function onVisibilityChange() {
      if (document.visibilityState === "visible") check();
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [code, validCode, me, claims]);

  async function join(clean: string) {
    if (joining) return;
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
        rejoin.cancel();
        setLost(false);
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

  // Phone share sheet if there is one, otherwise copy the same message.
  async function share() {
    const url = `${location.origin}/room/${code}`;
    // The link goes inside the text, not in `url`, so chat apps keep it on its own line.
    const message = `Join my game on Mista\nRoom code: ${code}\n${url}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Mista", text: message });
        return;
      }
      await navigator.clipboard.writeText(message);
      setShareNote("Invite copied");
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

  const present = activePlayers(players);
  const mine = players.find((p) => p.id === me?.playerId);

  function invite() {
    return (
      <IconButton
        type="button"
        variant="tertiary"
        label="Invite player"
        onClick={share}
        icon={<UserPlus aria-hidden="true" className="size-full" />}
      />
    );
  }

  // Forget this device's seat (it has left, or the key is dead anyway).
  function forgetSeat() {
    try {
      localStorage.removeItem(storageKey(code));
    } catch {
      // can't forget it: the seat is unusable from here either way
    }
  }

  function leaveSeat() {
    forgetSeat();
    setLost(false);
    setMe(null);
  }

  function leave() {
    forgetSeat();
    router.push("/");
  }

  // The game is over: the same screen for players and for anyone else opening the link.
  if (room.ended_at) {
    return (
      <main className={screenClass}>
        <RoomHeader code={code} players={present.length} />
        <EndedGame code={code} endedBy={room.ended_by} players={players} moves={moves} />
      </main>
    );
  }

  // Asked for a seat back and not answered yet.
  if (rejoin.waitingFor) {
    return (
      <RejoinWaiting
        name={players.find((p) => p.id === rejoin.waitingFor)?.name ?? "?"}
        others={present.filter((p) => p.id !== rejoin.waitingFor).map((p) => p.name)}
        onCancel={rejoin.cancel}
        onNewPlayer={() => {
          rejoin.cancel();
          leaveSeat();
        }}
      />
    );
  }

  // Not in this room (never joined, or left): the join screen.
  if (me === null || mine?.left_at) {
    return (
      <JoinScreen
        code={code}
        players={present}
        moves={moves}
        started={room.started_at !== null}
        notice={rejoin.notice}
        joining={joining}
        error={error}
        onJoin={join}
        onAsk={rejoin.ask}
      />
    );
  }

  // Derived from the moves, never stored: whose turn it is and which letter is needed.
  const turn = whoseTurn(players, moves);
  const required = requiredLetter(room.start_letter, moves);
  const startedAt = room.started_at;

  // Someone left and nothing has happened since: say what that changed.
  const leaver = players
    .filter((p) => p.left_at)
    .sort((a, b) => Date.parse(b.left_at!) - Date.parse(a.left_at!))[0];
  let notice: string | null = null;
  if (leaver && !moves.some((m) => Date.parse(m.at) > Date.parse(leaver.left_at!))) {
    const newHost = hostOf(players)?.id === me.playerId && mine !== undefined && leaver.seat < mine.seat;
    const myTurn = startedAt !== null && turn?.id === me.playerId;
    notice = `${leaver.name} left the game.`;
    if (newHost) notice += ` You’re the host now${myTurn ? ", and it’s your turn" : ""}.`;
    else if (myTurn) notice += " It’s your turn.";
  }

  return (
    <main className={`${screenClass} flex-1`}>
      <RoomHeader code={code} players={present.length}>
        {invite()}
        {!lost && (
          <RoomMenu
            code={code}
            me={me}
            players={players}
            moves={moves}
            started={startedAt !== null}
            onLeft={leave}
            onEnded={(at) => setRoom({ ...room, ended_at: at, ended_by: me.playerId })}
          />
        )}
      </RoomHeader>
      {shareNote && (
        <p role="status" className="break-all text-right text-body-sm text-fg-secondary">
          {shareNote}
        </p>
      )}

      {notice && (
        <p role="status" className="rounded-xl bg-container-info px-4 py-3 text-body-sm">
          {notice}
        </p>
      )}

      {welcomeAt === moves.length && !lost && (
        <p role="status" className="rounded-xl bg-container-info px-4 py-3 text-body-sm">
          You’re back in.{startedAt !== null && " Your lives and turn are as you left them."}
        </p>
      )}
      {rejoin.notice && lost && (
        <p role="alert" className="rounded-xl bg-container-info px-4 py-3 text-body-sm">
          {rejoin.notice}
        </p>
      )}

      {startedAt === null && lost ? (
        <LostSeat name={mine?.name ?? "?"} onRejoin={() => rejoin.ask(me.playerId)} />
      ) : startedAt === null ? (
        <Lobby
          code={code}
          me={me}
          players={players}
          onShare={share}
          onStarted={(at) => setRoom({ ...room, started_at: at })}
        />
      ) : (
        <>
          <PlayerGrid players={present} moves={moves} turnId={turn?.id} myId={me.playerId} />
          <RoomPlay
            code={code}
            me={me}
            players={players}
            moves={moves}
            turn={turn}
            required={required}
            since={new Date(turnStartedAt(startedAt, moves, players)).toISOString()}
            lost={lost}
            onRejoin={() => rejoin.ask(me.playerId)}
            onBadToken={() => setLost(true)}
            onMove={(m) => setMoves((prev) => mergeMoves(prev, [m]))}
          />
        </>
      )}
      {!lost && mine && <ApproveRejoin code={code} me={me} players={present} requests={requests} />}
    </main>
  );
}

// Back link, room code and player count, with any buttons on the right.
function RoomHeader({ code, players, children }: { code: string; players: number; children?: ReactNode }) {
  return (
    <header className="flex min-h-11 items-center justify-between gap-2">
      <div className="flex items-center gap-1">
        <Link href="/" aria-label="Home" className="flex h-11 w-9 items-center">
          <ArrowLeft aria-hidden="true" className="size-5" />
        </Link>
        <div className="flex flex-col leading-tight">
          <h1 className="text-label-lg">Room {code}</h1>
          <p className="text-body-sm text-fg-secondary">
            {players} {players === 1 ? "player" : "players"}
          </p>
        </div>
      </div>
      <div className="flex items-center gap-2">{children}</div>
    </header>
  );
}
