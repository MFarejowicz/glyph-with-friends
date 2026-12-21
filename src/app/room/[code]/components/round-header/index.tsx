import classNames from "classnames";
import { motion } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { PiDotsThreeBold } from "react-icons/pi";
import { useMediaQuery } from "usehooks-ts";
import { roboto_mono } from "@/app/fonts";
import { useRoundClock } from "@/app/hooks";
import { ClueOption, Player, Room, Round } from "@/app/types";
import { copyText, endGame, roomLink, startNextRound } from "@/app/utils";

import styles from "./round-header.module.css";

interface Props {
  room: Room;
  round: Round;
  me: Player;
  isHost: boolean;
  clue: ClueOption | null;
}

export default function RoundHeader({ room, round, me, isHost, clue }: Props) {
  // phones get a single compact line so the map and spotlight get the room
  const wide = useMediaQuery("(min-width: 600px)");
  const clueGiver = room.players?.[round.clueGiverID];
  const isClueGiver = round.clueGiverID === me.id;
  const clueGiverName = clueGiver?.name ?? "someone";
  // the top bar is one line on phones, so a long name gives way, not the rest of the status
  const shortName = shortenName(clueGiverName);
  const clueGiverAway = !clueGiver?.online;
  const timeLeft = useRoundClock(round);

  const handleSkip = useCallback(() => {
    if (confirm(`skip ${clueGiverName}'s turn?`)) startNextRound(room);
  }, [clueGiverName, room]);

  // the room code doubles as a copy-invite-link button
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timeout = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(timeout);
  }, [copied]);
  const handleCopy = useCallback(() => {
    copyText(roomLink(room.code))
      .then(() => setCopied(true))
      .catch((e) => console.error("Error copying link: ", e));
  }, [room.code]);

  const handleEnd = useCallback(() => {
    if (confirm("end the game for everyone and go back to the lobby?")) endGame(room);
  }, [room]);

  let status: React.ReactNode;
  if (round.phase === "CHOOSING") {
    status = isClueGiver ? "pick your clue" : <>{shortName} is picking a clue...</>;
  } else if (round.phase === "CLUING") {
    status = isClueGiver ? (
      <>
        {wide && "your clue: "}
        <strong className={styles.clue}>{clue?.text ?? "..."}</strong>
      </>
    ) : (
      <>
        <strong title={clueGiverName}>{shortName}</strong> is giving clues
        {wide && ". start guessing!"}
      </>
    );
  } else {
    status = "round over";
  }

  const actions = isHost && (
    <>
      {!isClueGiver && round.phase !== "REVEALED" && (
        <button
          className={classNames("button", styles.small, { [styles.attention]: clueGiverAway })}
          onClick={handleSkip}
          title={clueGiverAway ? `${clueGiverName} seems to have left` : undefined}
        >
          skip turn
        </button>
      )}
      <button className={classNames("button", styles.small)} onClick={handleEnd}>
        end game
      </button>
    </>
  );

  return (
    <header className={classNames(styles.header, { [styles.compact]: !wide })}>
      <Link href="/" className={styles.logo}>
        glyph
      </Link>
      <button
        className={classNames(styles.code, roboto_mono.className, { [styles.copied]: copied })}
        onClick={handleCopy}
        title="copy invite link"
      >
        {copied ? "copied!" : room.code}
      </button>
      {wide && <span className="muted">round {round.number}</span>}
      <span
        className={classNames(styles.status, {
          [styles.clueStatus]: isClueGiver && round.phase === "CLUING",
        })}
      >
        {status}
      </span>
      {timeLeft !== null && (
        // pops when the timer drops to a minute after the first correct guess
        <motion.span
          key={round.durationMs}
          className={classNames(styles.timer, roboto_mono.className, {
            [styles.timerLow]: timeLeft <= 30_000,
          })}
          title="time left this round"
          initial={{ scale: round.solvers ? 1.25 : 1 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", stiffness: 400, damping: 15 }}
        >
          {formatClock(timeLeft)}
        </motion.span>
      )}
      {wide ? (
        <span className={styles.actions}>{actions}</span>
      ) : (
        actions && <HostMenu attention={clueGiverAway && !isClueGiver}>{actions}</HostMenu>
      )}
    </header>
  );
}

// names past 10 characters end in "..."
const NAME_LIMIT = 10;
function shortenName(name: string) {
  return name.length > NAME_LIMIT ? `${name.slice(0, NAME_LIMIT).trimEnd()}...` : name;
}

// 2:41, rounding up so it reads 0:00 only when time is actually up
function formatClock(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

// phones: the host's buttons tucked behind a ⋯ button
function HostMenu({ attention, children }: { attention: boolean; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);

  // a tap anywhere else closes it
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  return (
    <span ref={ref} className={styles.menu}>
      <button
        className={classNames("button", styles.small, styles.menuButton, {
          [styles.attention]: attention,
        })}
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        title="host options"
      >
        <PiDotsThreeBold />
      </button>
      {open && (
        <span className={styles.menuList} onClick={() => setOpen(false)}>
          {children}
        </span>
      )}
    </span>
  );
}
