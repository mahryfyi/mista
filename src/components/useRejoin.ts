"use client";

import { useEffect, useRef, useState } from "react";
import { rejoinKey, type Asking, type RejoinRequest, type Stored } from "@/lib/room";

function post(path: string, body: object) {
  return fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

// The asking device's side of getting a seat back: ask, wait for the answer, then take the key.
// The answer arrives through `requests`, which the room keeps live.
export default function useRejoin(
  code: string,
  requests: RejoinRequest[],
  onClaimed: (stored: Stored) => void,
) {
  const [asking, setAsking] = useState<Asking | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const claiming = useRef<string | null>(null);
  const claimed = useRef(onClaimed);
  useEffect(() => {
    claimed.current = onClaimed;
  });

  // A reload keeps waiting.
  useEffect(() => {
    try {
      const data = JSON.parse(localStorage.getItem(rejoinKey(code)) ?? "null");
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (typeof data?.requestId === "string") setAsking(data);
    } catch {
      // corrupt entry: start again
    }
  }, [code]);

  const status = requests.find((r) => r.id === asking?.requestId)?.status;
  // "cancelled" here means another request for the seat won.
  const refused = status === "declined" || status === "cancelled";

  useEffect(() => {
    if (!asking || status !== "approved" || claiming.current === asking.requestId) return;
    claiming.current = asking.requestId;
    async function claim(a: Asking) {
      try {
        const res = await post(`/api/rooms/${code}/rejoin/claim`, {
          requestId: a.requestId,
          secret: a.secret,
        });
        if (!res.ok) throw new Error();
        const data = await res.json();
        localStorage.removeItem(rejoinKey(code));
        claimed.current({ playerId: data.playerId, token: data.token });
      } catch {
        localStorage.removeItem(rejoinKey(code));
        setProblem("Couldn’t get you back in. Tap your name to try again.");
      }
      setAsking(null);
    }
    claim(asking);
  }, [asking, status, code]);

  // A refused request is finished: forget it, so a reload starts clean.
  useEffect(() => {
    if (refused) localStorage.removeItem(rejoinKey(code));
  }, [refused, code]);

  async function ask(playerId: string) {
    setProblem(null);
    try {
      const res = await post(`/api/rooms/${code}/rejoin`, { playerId });
      if (!res.ok) throw new Error();
      const data = await res.json();
      const next: Asking = { requestId: data.requestId, secret: data.secret, playerId };
      localStorage.setItem(rejoinKey(code), JSON.stringify(next));
      setAsking(next);
    } catch {
      setProblem("Couldn’t ask to rejoin. Try again.");
    }
  }

  function cancel() {
    if (asking && !refused) {
      post(`/api/rooms/${code}/rejoin/cancel`, {
        requestId: asking.requestId,
        secret: asking.secret,
      }).catch(() => {});
    }
    localStorage.removeItem(rejoinKey(code));
    setAsking(null);
    setProblem(null);
  }

  return {
    waitingFor: asking && !refused ? asking.playerId : null,
    notice: refused ? "You weren’t let in. Check you picked your own name, then try again." : problem,
    ask,
    cancel,
  };
}
