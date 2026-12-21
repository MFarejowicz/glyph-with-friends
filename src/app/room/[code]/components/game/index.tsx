import { useEffect, useMemo, useRef, useState } from "react";
import { useSecret } from "@/app/hooks";
import { Player, Room, Round } from "@/app/types";
import { dealClueOptions, getEffectiveHostID, getMarkedGlyphs, serverNow } from "@/app/utils";
import BoardTabs, { BoardView } from "../board-tabs";
import ClueChoice from "../clue-choice";
import GlyphMap from "../glyph-map";
import Dock from "../dock";
import Spotlight from "../spotlight";
import Reveal from "../reveal";
import RoundHeader from "../round-header";

import { useReferee } from "./use-referee";

import styles from "./game.module.css";

interface Props {
  room: Room;
  round: Round;
  me: Player;
}

export default function Game({ room, round, me }: Props) {
  const isClueGiver = round.clueGiverID === me.id;
  const isHost = getEffectiveHostID(room) === me.id;
  const { secret, loading: secretLoading } = useSecret(room.code, round.id, isClueGiver);

  // The new clue giver deals their own options, so nobody else ever sees them
  const dealtForRound = useRef<string | null>(null);
  useEffect(() => {
    if (!isClueGiver || round.phase !== "CHOOSING") return;
    if (secretLoading || secret || dealtForRound.current === round.id) return;
    dealtForRound.current = round.id;
    dealClueOptions(room, round).catch((e) => {
      console.error("Error dealing clues: ", e);
      dealtForRound.current = null;
    });
  }, [isClueGiver, room, round, secret, secretLoading]);

  useReferee({ room, round, clue: secret?.clue ?? null, isClueGiver, isHost });
  // start learning the database's clock early, so it's known by the time a clue is picked
  useEffect(() => void serverNow(), []);

  const canPlace = isClueGiver && round.phase === "CLUING";
  const markedCount = useMemo(() => getMarkedGlyphs(round.pieces).length, [round.pieces]);

  // phones show the map or the spotlight. Guessers keep the one they chose from round to round;
  // a new clue giver goes back to the map, where the markers are placed.
  const [view, setView] = useState<BoardView>("map");
  const [viewRoundID, setViewRoundID] = useState(round.id);
  if (viewRoundID !== round.id) {
    setViewRoundID(round.id);
    if (isClueGiver) setView("map");
  }

  return (
    <div className={styles.game}>
      <RoundHeader room={room} round={round} me={me} isHost={isHost} clue={secret?.clue ?? null} />

      <div className={styles.boardColumn}>
        {round.phase === "REVEALED" && (
          <Reveal room={room} round={round} me={me} isHost={isHost} />
        )}
        <BoardTabs view={view} onChange={setView} markedCount={markedCount} />
        {/* on phones the spotlight covers the map rather than replacing it, so the map keeps
            its size, position and zoom while you look at the spotlight */}
        <div className={styles.stage}>
          <GlyphMap room={room} round={round} canPlace={canPlace} />
          <div className={styles.spotlightPane} data-shown={view === "spotlight" || undefined}>
            <Spotlight round={round} />
          </div>
        </div>
      </div>

      <Dock room={room} round={round} me={me} clue={secret?.clue ?? null} />

      {isClueGiver && round.phase === "CHOOSING" && (
        <ClueChoice code={room.code} options={secret?.options ?? null} mode={round.mode ?? "CASUAL"} />
      )}
    </div>
  );
}
