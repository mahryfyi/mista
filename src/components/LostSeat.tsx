import { Button, Card } from "@mahry/ds";
import { Smartphone } from "lucide-react";

// Shown to the old device once the seat has been rejoined from somewhere else.
export default function LostSeat({ name, onRejoin }: { name: string; onRejoin: () => void }) {
  return (
    <Card className="flex flex-col items-start gap-2 px-3 py-3.5">
      <Smartphone aria-hidden="true" className="size-5 text-fg-secondary" />
      <p className="text-body-sm">
        <b>This device has lost your seat.</b> Your lives are safe.
      </p>
      <Button type="button" variant="secondary" onClick={onRejoin} label={`Rejoin as ${name}`} />
    </Card>
  );
}
