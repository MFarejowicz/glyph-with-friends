import classNames from "classnames";
import { motion } from "motion/react";
import { useCallback, useState } from "react";
import { Player, Room, Round } from "@/app/types";
import { getEffectiveHostID, startNextRound } from "@/app/utils";

import styles from "./reveal.module.css";

interface Props {
  room: Room;
  round: Round;
  me: Player;
  isHost: boolean;
}

// End of round: show the answer and who got it
export default function Reveal({ room, round, me, isHost }: Props) {
  const [advancing, setAdvancing] = useState(false);

  const winner = round.winnerID ? room.players?.[round.winnerID] : null;
  const clueGiver = room.players?.[round.clueGiverID];
  const nameOf = (id: string) => (id === me.id ? "you" : (room.players?.[id]?.name ?? "someone"));
  // competitive: everyone who got it, first first
  const solvers = Object.entries(round.solvers ?? {}).sort(([, a], [, b]) => a.order - b.order);
  const mySolve = round.solvers?.[me.id];
  const giverTotal = solvers.reduce((sum, [, s]) => sum + s.giverPoints, 0);
  // the clue giver or host moves things along, so two people can't double-advance
  const canAdvance = isHost || round.clueGiverID === me.id;

  const handleNext = useCallback(async () => {
    setAdvancing(true);
    try {
      await startNextRound(room);
    } catch (e) {
      console.error("Error starting round: ", e);
      setAdvancing(false);
    }
  }, [room]);

  return (
    <motion.div
      className={classNames(styles.reveal, { [styles.won]: !!winner || solvers.length > 0 })}
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
    >
      <strong className={styles.result}>
        {round.mode === "COMPETITIVE" ? (
          mySolve ? (
            <>you got it! +{mySolve.points} 🎉</>
          ) : solvers.length > 0 ? (
            <>{listNames(solvers.map(([id]) => nameOf(id)))} got it!</>
          ) : (
            "nobody got it this time"
          )
        ) : winner ? (
          <>
            {winner.id === me.id ? "you" : winner.name} got it! +1
            {winner.id === me.id && " 🎉"}
          </>
        ) : (
          "nobody got it this time"
        )}
      </strong>
      {round.revealedClue || clueGiver?.online ? (
        <span className={styles.clueLine}>
          <span className="muted">the clue was</span>
          <strong className={styles.clue}>{round.revealedClue?.text ?? "(skipped)"}</strong>
        </span>
      ) : (
        // the round ended on time without them, and only their device could read the clue
        <span className="muted">
          {clueGiver?.name ?? "the clue giver"} left, so the clue stays a secret
        </span>
      )}
      {solvers.length > 0 && (
        <span className={classNames("muted", styles.points)}>
          {solvers.map(([id, s]) => (
            <span key={id}>
              {nameOf(id)} +{s.points}
            </span>
          ))}
          <span>
            {nameOf(round.clueGiverID)} +{giverTotal} for the clues
          </span>
        </span>
      )}
      {canAdvance ? (
        <button className={styles.next} disabled={advancing} onClick={handleNext}>
          next round
        </button>
      ) : (
        <span className={classNames("muted", styles.waiting)}>
          waiting for{" "}
          {clueGiver?.online
            ? clueGiver.name
            : (room.players?.[getEffectiveHostID(room) ?? ""]?.name ?? "the host")}
          ...
        </span>
      )}
    </motion.div>
  );
}

// "ben", "ben and cleo", "ben, cleo and dan"; past three, just how many
function listNames(names: string[]) {
  if (names.length > 3) return `${names.length} people`;
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
