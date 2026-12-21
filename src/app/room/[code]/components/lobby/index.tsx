import classNames from "classnames";
import Link from "next/link";
import { useCallback, useState } from "react";
import { PiCheckBold, PiCopyBold, PiCrownSimpleFill } from "react-icons/pi";
import HowToPlay from "@/app/common/how-to-play";
import Segmented from "@/app/common/segmented";
import { roboto_mono } from "@/app/fonts";
import { GameMode, Player, Room } from "@/app/types";
import {
  copyText,
  getEffectiveHostID,
  getOnlinePlayers,
  getPlayers,
  removePlayer,
  roomLink,
  setGameMode,
  startGame,
} from "@/app/utils";

import styles from "./lobby.module.css";

const MIN_PLAYERS = 2;

const MODE_RULES: Record<GameMode, string[]> = {
  CASUAL: ["no round time limit", "first correct guess scores, and ends the round"],
  COMPETITIVE: [
    "3 minute rounds",
    "round continues until time runs out or everyone gets it",
    "faster guesses and harder clues score more",
    // with two players, one gives clues and one guesses, so nobody races (docs/ideas.md: 1v1)
    "recommended players: 3+",
  ],
};
const MODE_NAMES: Record<GameMode, string> = { CASUAL: "casual", COMPETITIVE: "competitive" };

interface Props {
  room: Room;
  me: Player;
}

export default function Lobby({ room, me }: Props) {
  const [copied, setCopied] = useState(false);
  const [starting, setStarting] = useState(false);

  const players = getPlayers(room);
  const onlineCount = getOnlinePlayers(room).length;
  const hostID = getEffectiveHostID(room);
  const isHost = hostID === me.id;
  const hasScores = players.some((p) => p.score > 0);
  const canStart = onlineCount >= MIN_PLAYERS;
  const mode = room.mode ?? "CASUAL";

  const handleCopy = useCallback(async () => {
    try {
      await copyText(roomLink(room.code));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch (e) {
      console.error(e);
    }
  }, [room.code]);

  const handleStart = useCallback(async () => {
    setStarting(true);
    try {
      await startGame(room);
    } finally {
      setStarting(false);
    }
  }, [room]);

  const handleLeave = useCallback(() => {
    removePlayer(room.code, me.id);
  }, [me.id, room.code]);

  return (
    <div className={styles.lobby}>
      <div className={styles.codeBlock}>
        <span className="muted">room code</span>
        <span className={classNames(styles.code, roboto_mono.className)}>{room.code}</span>
        <button className={classNames("button", styles.copy)} onClick={handleCopy}>
          {copied ? <PiCheckBold /> : <PiCopyBold />}
          {copied ? "copied" : "copy invite link"}
        </button>
      </div>

      <div className={styles.players}>
        <h2 className={styles.heading}>
          players <span className="muted">({onlineCount})</span>
        </h2>
        <ul className={styles.list}>
          {players.map((player) => (
            <li
              key={player.id}
              className={classNames(styles.player, { [styles.offline]: !player.online })}
            >
              <span className={styles.swatch} style={{ backgroundColor: player.color }} />
              <span className={classNames(styles.playerName, "ellipsis")}>
                {player.name}
                {player.id === me.id && <span className="muted"> (you)</span>}
              </span>
              {player.id === hostID && <PiCrownSimpleFill title="host" className={styles.crown} />}
              {hasScores && <span className={styles.score}>{player.score}</span>}
            </li>
          ))}
        </ul>
      </div>

      <div className={styles.mode}>
        {isHost ? (
          <>
            <h2 className={styles.heading}>mode</h2>
            <Segmented
              kind="choice"
              aria-label="game mode"
              value={mode}
              onChange={(next) => setGameMode(room.code, next)}
              options={[
                { value: "CASUAL", label: MODE_NAMES.CASUAL },
                { value: "COMPETITIVE", label: MODE_NAMES.COMPETITIVE },
              ]}
            />
          </>
        ) : (
          // only the host picks, so everyone else just sees which mode it is
          <h2 className={styles.heading} data-mode={mode}>
            mode: {MODE_NAMES[mode]}
          </h2>
        )}
        <ul className="dashes muted">
          {MODE_RULES[mode].map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </div>

      <div className={styles.actions}>
        {isHost ? (
          <>
            <button
              className={classNames("button", "button-primary", styles.start)}
              disabled={!canStart || starting}
              onClick={handleStart}
            >
              {hasScores ? "start a new game" : "start game"}
            </button>
            {!canStart && <p className="muted">waiting for at least {MIN_PLAYERS} players...</p>}
          </>
        ) : (
          <p className="muted">waiting for the host to start...</p>
        )}
        <Link href="/" className={classNames("muted", styles.leave)} onClick={handleLeave}>
          leave room
        </Link>
      </div>

      <hr className="rule" />

      <HowToPlay />
    </div>
  );
}
