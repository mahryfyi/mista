import type { Player } from "@/lib/room";

// Everyone in the room, two to a row. The black border marks whose turn it is.
export default function PlayerGrid({
  players,
  turnId,
  myId,
}: {
  players: Player[];
  turnId: string | undefined;
  myId: string;
}) {
  return (
    <ol aria-label="Players" className="grid grid-cols-2 gap-1">
      {players.map((p) => (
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
        </li>
      ))}
    </ol>
  );
}
