import Link from "next/link";
import { Button } from "@mahry/ds";
import History from "@/components/History";
import type { Move, Player } from "@/lib/room";
import { winnerOf } from "@/lib/rules";

// The game is over: who won, or who ended it, and the whole chain.
export default function EndedGame({
  code,
  endedBy,
  players,
  moves,
}: {
  code: string;
  endedBy: string | null;
  players: Player[];
  moves: Move[];
}) {
  const host = players.find((p) => p.id === endedBy)?.name;
  // Nobody pressed End: it came down to one player.
  const winner = endedBy ? undefined : winnerOf(players, moves)?.name;
  const cities = moves.filter((m) => m.kind === "city").length;

  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-col gap-2">
        <h2 className="font-heading text-heading-md font-bold">
          {winner ? `${winner} wins` : host ? `${host} ended the game` : "Game over"}
        </h2>
        <p className="text-fg-secondary">
          Room {code} · {cities} {cities === 1 ? "city" : "cities"}.
        </p>
      </div>
      <History moves={moves} players={players} />
      <Button asChild variant="tertiary">
        <Link href="/">Back to home</Link>
      </Button>
    </section>
  );
}
