import { useEffect, useRef } from "react";
import { ClueOption, Room, Round } from "@/app/types";
import {
  awardCorrect,
  bankClue,
  endRoundWithoutClue,
  isExactMatch,
  isNearMiss,
  revealRound,
  serverNow,
  setGuessCheck,
} from "@/app/utils";

interface Params {
  room: Room;
  round: Round;
  clue: ClueOption | null;
  isClueGiver: boolean;
  isHost: boolean;
}

// how long past time's up the host waits for the clue giver's device before ending the round
const BACKUP_DELAY_MS = 3000;

// Only the clue giver's device knows the clue, so it referees the round: a guess that matches
// the clue exactly is marked correct, and in competitive rounds it decides which guesses others
// may read (not ones that nearly match) and ends the round when the timer runs out. The host's
// device is the backup for that last part, in case the clue giver left. When a round someone
// guessed ends, it also saves the round to the clue bank.
export function useReferee({ room, round, clue, isClueGiver, isHost }: Params) {
  const active = isClueGiver && round.phase === "CLUING" && !!clue;
  const competitive = round.mode === "COMPETITIVE";

  // guesses this device already acted on, so a write still on its way isn't sent twice
  const handled = useRef(new Set<string>());
  useEffect(() => {
    if (!active || !clue) return;
    for (const guess of Object.values(round.guesses ?? {})) {
      if (handled.current.has(guess.id)) continue;
      const exact = isExactMatch(guess.text, clue.text);
      const needsCheck = competitive && !guess.check;
      const needsMark = exact && !guess.feedback && !round.solvers?.[guess.playerID];
      if (!needsCheck && !needsMark) continue;
      handled.current.add(guess.id);
      if (needsCheck) {
        const near = exact || isNearMiss(guess.text, clue.text);
        setGuessCheck(room.code, guess.id, near ? "NEAR" : "SHOWN").catch((e) =>
          console.error("Error checking guess: ", e)
        );
      }
      if (needsMark) {
        awardCorrect({ room, round, guess, clue }).catch((e) =>
          console.error("Error marking guess: ", e)
        );
      }
    }
  }, [active, clue, competitive, room, round]);

  // competitive: time's up
  const endsAt = round.cluingAt && round.durationMs ? round.cluingAt + round.durationMs : null;
  useEffect(() => {
    if (!active || !competitive || !endsAt) return;
    const timer = window.setInterval(() => {
      if (serverNow() < endsAt) return;
      window.clearInterval(timer);
      revealRound({ code: room.code, clue }).catch((e) => console.error("Error ending round: ", e));
    }, 250);
    return () => window.clearInterval(timer);
  }, [active, clue, competitive, endsAt, room.code]);

  // if the clue giver left, nobody else knows the clue: the host ends the round without it
  const backup = !isClueGiver && isHost && competitive && round.phase === "CLUING";
  useEffect(() => {
    if (!backup || !endsAt) return;
    const timer = window.setInterval(() => {
      if (serverNow() < endsAt + BACKUP_DELAY_MS) return;
      window.clearInterval(timer);
      endRoundWithoutClue(room.code).catch((e) => console.error("Error ending round: ", e));
    }, 500);
    return () => window.clearInterval(timer);
  }, [backup, endsAt, room.code]);

  // save the round once it ends, if this device saw it being played: not after a reload into
  // the round-over card, which would try to save it again
  const sawCluing = useRef<string | null>(null);
  useEffect(() => {
    if (active) {
      sawCluing.current = round.id;
      return;
    }
    const revealed = round.revealedClue ?? clue;
    if (!isClueGiver || round.phase !== "REVEALED" || sawCluing.current !== round.id || !revealed)
      return;
    sawCluing.current = null;
    bankClue(room, round, revealed).catch((e) => console.error("Error saving round: ", e));
  }, [active, clue, isClueGiver, room, round]);
}
