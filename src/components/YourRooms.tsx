"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Badge, Card } from "@mahry/ds";
import { cleanCode, type Player, type Stored } from "@/lib/room";
import { activePlayers, whoseTurn } from "@/lib/rules";
import { supabaseBrowser } from "@/lib/supabase-browser";

type Status = "your-turn" | "waiting" | "finished";
type Row = { code: string; players: number; status: Status; at: string };

const BADGES: Record<Status, { label: string; className: string }> = {
  "your-turn": { label: "Your turn", className: "bg-container-success text-fg-success" },
  waiting: { label: "Waiting", className: "bg-container-warning text-fg-warning" },
  finished: { label: "Finished", className: "border border-border-secondary bg-container-high text-fg-secondary" },
};
const ORDER: Status[] = ["your-turn", "waiting", "finished"];

// Every room this browser has a seat in, from its "cities:room:ABCD" entries.
function storedRooms(): { code: string; playerId: string }[] {
  const rooms = [];
  for (const key of Object.keys(localStorage)) {
    const match = key.match(/^cities:room:([A-Z]{4})$/);
    if (!match || !cleanCode(match[1])) continue;
    try {
      const data = JSON.parse(localStorage.getItem(key) ?? "") as Partial<Stored>;
      if (typeof data.playerId === "string") rooms.push({ code: match[1], playerId: data.playerId });
    } catch {
      // corrupt entry: leave it out
    }
  }
  return rooms;
}

async function loadRow({ code, playerId }: { code: string; playerId: string }): Promise<Row | null> {
  const db = supabaseBrowser();
  const [room, players, played] = await Promise.all([
    db.from("rooms").select("created_at, started_at, ended_at").eq("code", code).maybeSingle(),
    db.from("players").select("id, name, seat, left_at").eq("room_code", code),
    // All of them: whose turn it is depends on who has passed. Newest first, so a cap drops the oldest.
    db.from("moves").select("player_id, kind, at").eq("room_code", code).order("seq", { ascending: false }),
  ]);
  if (!room.data || !players.data || !played.data) return null; // gone, or couldn't be read
  // Not in the room, or left it: it isn't one of my rooms.
  if (!players.data.some((p) => p.id === playerId && !p.left_at)) return null;
  const turn = whoseTurn(players.data as Player[], [...played.data].reverse());
  return {
    code,
    players: activePlayers(players.data as Player[]).length,
    // In the lobby it's nobody's turn yet.
    status: room.data.ended_at
      ? "finished"
      : room.data.started_at && turn?.id === playerId
        ? "your-turn"
        : "waiting",
    at: played.data[0]?.at ?? room.data.created_at,
  };
}

// "Your rooms" on the home page. Shows nothing until there is something to show.
export default function YourRooms() {
  const [rows, setRows] = useState<Row[]>([]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const found = await Promise.all(storedRooms().map(loadRow));
      if (cancelled) return;
      setRows(
        found
          .filter((r) => r !== null)
          // Your turn first, then the most recently played.
          .sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || Date.parse(b.at) - Date.parse(a.at)),
      );
    }
    load();
    function onVisibilityChange() {
      if (document.visibilityState === "visible") load();
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  if (rows.length === 0) return null;

  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-heading text-heading-sm">Your rooms</h2>
      <ul className="flex flex-col gap-2">
        {rows.map((r) => (
          <li key={r.code}>
            <Link href={`/room/${r.code}`} className="block rounded-2xl">
              <Card className="flex items-center justify-between gap-2 p-3">
                <span className="flex flex-col leading-snug">
                  <span className="font-mono text-label-lg font-semibold">{r.code}</span>
                  <span className="text-body-sm text-fg-secondary">
                    {r.players} {r.players === 1 ? "player" : "players"}
                  </span>
                </span>
                <Badge className={BADGES[r.status].className}>{BADGES[r.status].label}</Badge>
              </Card>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
