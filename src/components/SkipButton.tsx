"use client";

import { useEffect, useState } from "react";
import { Button } from "@mahry/ds";
import { SKIP_WAIT_MS } from "@/lib/rules";

// "Skip Bo in 0:24", then "Skip Bo". The server enforces the wait; this only shows it.
export default function SkipButton({
  name,
  since,
  busy,
  onSkip,
}: {
  name: string;
  since: string; // when the turn began
  busy: boolean;
  onSkip: () => Promise<number | undefined>; // seconds still to wait, if the server says too soon
}) {
  // Never more than one full wait from now, in case this phone's clock is behind.
  const [opensAt, setOpensAt] = useState(() =>
    Math.min(Date.parse(since) + SKIP_WAIT_MS, Date.now() + SKIP_WAIT_MS),
  );
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);

  const left = Math.max(0, Math.ceil((opensAt - now) / 1000));

  return (
    <Button
      type="button"
      variant="tertiary"
      className="self-start tabular-nums"
      disabled={busy || left > 0}
      onClick={async () => {
        const wait = await onSkip();
        if (wait) {
          // This phone's clock was ahead: count down what the server says instead.
          setNow(Date.now());
          setOpensAt(Date.now() + wait * 1000);
        }
      }}
      label={left > 0 ? `Skip ${name} in 0:${String(left).padStart(2, "0")}` : `Skip ${name}`}
    />
  );
}
