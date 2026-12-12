import { Heart } from "lucide-react";
import type { Move, Player } from "@/lib/room";
import { LIVES, livesLeft } from "@/lib/rules";

// Everyone in the room, two to a row. The black border marks whose turn it is; hearts are lives.
export default function PlayerGrid({
  players,
  moves,
  turnId,
  myId,
}: {
  players: Player[];
  moves: Move[];
  turnId: string | undefined;
  myId: string;
}) {
  return (
    <ol aria-label="Players" className="grid grid-cols-2 gap-1">
      {players.map((p) => {
        const lives = livesLeft(moves, p.id);
        return (
          <li
            key={p.id}
            aria-current={p.id === turnId ? "true" : undefined}
            className={`min-w-0 rounded-xl border-2 bg-container-high px-2.5 py-1.5 ${
              p.id === turnId ? "border-action-secondary" : "border-transparent"
            }`}
          >
            <p className="truncate text-label-md">
              {p.name}
              {p.id === myId && <span className="font-normal text-fg-secondary"> (you)</span>}
            </p>
            <span role="img" aria-label={`${lives} of ${LIVES} lives`} className="flex gap-0.5">
              {Array.from({ length: LIVES }, (_, i) => (
                <Heart
                  key={i}
                  aria-hidden="true"
                  strokeWidth={0}
                  className={`size-3.5 ${i < lives ? "fill-[#dc2626]" : "fill-[#fecaca]"}`}
                />
              ))}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
