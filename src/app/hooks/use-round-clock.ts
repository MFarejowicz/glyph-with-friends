import { useEffect, useState } from "react";
import { Round } from "@/app/types";
import { serverNow } from "@/app/utils";

// Competitive: milliseconds left on the round's timer, ticking; null when there's no timer
// running (casual rounds, before the clue is picked, after the round ends).
export function useRoundClock(round: Round) {
  const endsAt =
    round.mode === "COMPETITIVE" && round.phase === "CLUING" && round.cluingAt && round.durationMs
      ? round.cluingAt + round.durationMs
      : null;
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    if (endsAt === null) return;
    const tick = () => setLeft(Math.max(0, endsAt - serverNow()));
    tick();
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [endsAt]);

  return endsAt === null ? null : left;
}
