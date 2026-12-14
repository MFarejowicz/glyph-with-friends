import classNames from "classnames";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PiCornersInBold, PiMinusBold, PiPlusBold } from "react-icons/pi";
import GlyphImage from "@/app/common/glyph-tile";
import PieceMark from "@/app/common/piece";
import { BOARD_LAYOUT, TILE_SIZE, TILES_BY_GLYPH_ID } from "@/app/data/board-layout";
import { Room, Round } from "@/app/types";
import { clearPieces, movePiece, placePiece, removePiece } from "@/app/utils";
import MapTooltip from "./map-tooltip";
import Toolbox from "./toolbox";
import { useCamera } from "./use-camera";
import { DragSource, DropTarget, ghostTransform, useTokenDrag } from "./use-token-drag";

import styles from "./glyph-map.module.css";

interface Props {
  room: Room;
  round: Round;
  canPlace: boolean;
}

const POP = { type: "spring", stiffness: 500, damping: 24 } as const;
const SLIDE = { type: "spring", stiffness: 260, damping: 30 } as const;

// The board as a map everyone can pan and zoom on their own. The clue giver
// drags markers on from a floating toolbox; everyone sees them land live.
export default function GlyphMap({ room, round, canPlace }: Props) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<HTMLDivElement>(null);
  const toolboxRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);

  // the how-to hint bows out after the first touch on the map
  const [showHint, setShowHint] = useState(true);
  // set for the one tap that hides the info text. On phones that tap's click lands wherever the
  // finger lifts, which by then is the zoom buttons the text was covering; they skip it.
  const dismissingTap = useRef(false);
  const hideHint = useCallback(() => {
    // only phones put the text over the buttons; on desktop they're visible and work right away
    dismissingTap.current = showHint && window.matchMedia("(width < 900px)").matches;
    setShowHint(false);
  }, [showHint]);
  const unlessDismissing = useCallback(
    (action: () => void) => () => {
      if (dismissingTap.current) dismissingTap.current = false;
      else action();
    },
    []
  );

  // the picture whose meanings are showing; tapping it again or anywhere else closes it
  const [tipID, setTipID] = useState<string | null>(null);
  const tipTile = tipID ? TILES_BY_GLYPH_ID[tipID] : null;

  const handleTap = useCallback(
    (target: EventTarget | null) => {
      const tile = target instanceof Element ? target.closest("[data-glyph]") : null;
      const glyphID = tile?.getAttribute("data-glyph");
      setTipID(!glyphID || tipID === glyphID ? null : glyphID);
    },
    [tipID]
  );

  const closeTip = useCallback(() => setTipID(null), []);

  // a new round starts with the tooltip closed and the whole board in view
  const [tipRoundID, setTipRoundID] = useState(round.id);
  if (tipRoundID !== round.id) {
    setTipRoundID(round.id);
    setTipID(null);
  }

  // dragging the map closes any open tooltip; zooming leaves it open
  const {
    camera,
    screenToWorld,
    panWithinBoard,
    zoomIn,
    zoomOut,
    fit,
    setTopInset,
    onCameraChange,
    gestureHandlers,
  } = useCamera({ viewportRef, worldRef, onTap: handleTap, onPanStart: closeTip });

  // Phones: when a round starts or changes phase (or the screen resizes) the map takes the free
  // space, then holds that height, so the spotlight growing later scrolls the page instead.
  // Re-measuring on the phase matters for the clue giver: picking a clue adds "give up and
  // reveal" to their sheet, which would otherwise cover the spotlight.
  useLayoutEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const phone = window.matchMedia("(width < 900px)");
    const settle = () => {
      el.style.flex = "";
      if (phone.matches) el.style.flex = `0 0 ${el.getBoundingClientRect().height}px`;
    };
    settle();
    window.addEventListener("resize", settle);
    return () => window.removeEventListener("resize", settle);
  }, [round.id, round.phase]);

  const firstRound = useRef(round.id);
  useEffect(() => {
    if (round.id !== firstRound.current) fit();
  }, [round.id, fit]);

  // keep the toolbox from covering pictures when fitting the map
  useEffect(() => {
    const toolbox = toolboxRef.current;
    const viewport = viewportRef.current;
    if (!canPlace || !toolbox || !viewport) return setTopInset(0);
    setTopInset(toolbox.getBoundingClientRect().bottom - viewport.getBoundingClientRect().top + 6);
  }, [canPlace, setTopInset]);

  // later markers draw on top
  const pieces = useMemo(
    () => Object.values(round.pieces ?? {}).sort((a, b) => a.placedAt - b.placedAt),
    [round.pieces]
  );
  const markedIDs = useMemo(() => new Set(pieces.map((p) => p.glyph)), [pieces]);

  const handleDrop = useCallback(
    (source: DragSource, target: DropTarget) => {
      if (!canPlace) return;
      const done = (p: Promise<unknown>) => p.catch((e) => console.error("Error moving marker: ", e));
      if (target.type === "toolbox") {
        if (source.piece) done(removePiece(room.code, source.piece.id));
      } else if (target.type === "map") {
        if (source.piece) done(movePiece(room.code, source.piece, target.x, target.y));
        else done(placePiece({ code: room.code, round, ...source, ...target }));
      }
      // dropped off the map: a new marker goes back, a placed one stays put
    },
    [canPlace, room.code, round]
  );

  const { drag, startDrag } = useTokenDrag({
    viewportRef,
    toolboxRef,
    ghostRef,
    camera,
    screenToWorld,
    panBy: panWithinBoard,
    onDrop: handleDrop,
  });

  const handleClear = useCallback(() => {
    clearPieces(room.code).catch((e) => console.error("Error clearing markers: ", e));
  }, [room.code]);

  return (
    <div
      ref={viewportRef}
      className={classNames(styles.viewport, "no-select")}
      {...gestureHandlers}
      onPointerDownCapture={hideHint}
    >
      <div
        ref={worldRef}
        className={styles.world}
        style={
          {
            width: BOARD_LAYOUT.width,
            height: BOARD_LAYOUT.height,
            "--tile-size": `${TILE_SIZE}px`,
          } as React.CSSProperties
        }
      >
        {BOARD_LAYOUT.tiles.map(({ glyph, x, y }) => (
          <div
            key={glyph.id}
            data-glyph={glyph.id}
            className={classNames(styles.tile, {
              [styles.marked]: markedIDs.has(glyph.id),
              [styles.inspected]: tipID === glyph.id,
            })}
            style={{ left: x, top: y }}
          >
            <GlyphImage glyph={glyph} className={styles.glyph} />
          </div>
        ))}

        <AnimatePresence>
          {pieces.map((piece) => (
            <motion.div
              key={piece.id}
              data-piece={piece.id}
              className={classNames(styles.piece, {
                [styles.draggable]: canPlace,
                [styles.lifted]: drag?.piece?.id === piece.id,
              })}
              initial={{ scale: 0, left: piece.x, top: piece.y }}
              animate={{ scale: 1, left: piece.x, top: piece.y }}
              exit={{ scale: 0 }}
              // the clue giver's own drops land instantly; everyone else sees them slide
              transition={{ scale: POP, default: canPlace ? { duration: 0 } : SLIDE }}
              onPointerDown={
                canPlace
                  ? (e) => startDrag(e, { group: piece.group, kind: piece.kind, piece })
                  : undefined
              }
            >
              <span className={styles.pieceHit}>
                <PieceMark group={piece.group} kind={piece.kind} size="large" />
              </span>
            </motion.div>
          ))}
        </AnimatePresence>

      </div>

      {canPlace && (
        <Toolbox
          toolboxRef={toolboxRef}
          pieces={pieces}
          onStartDrag={startDrag}
          onClear={handleClear}
        />
      )}

      <AnimatePresence>
        {showHint && (
          // covers the zoom buttons until the map is first touched, so it's the thing to read
          <motion.div className={styles.caption} exit={{ opacity: 0 }}>
            <span>
              {canPlace
                ? "drag markers onto the map, and back to remove them."
                : "drag to look around."}
            </span>
            <span>tap a glyph for suggested meanings.</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* hidden under the info text, and not tappable there: a tap meant to dismiss the text
          shouldn't zoom by surprise. The first touch hides the text and brings these back. */}
      <div
        className={classNames(styles.zoom, { [styles.zoomUnder]: showHint })}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <button onClick={unlessDismissing(zoomIn)} title="zoom in">
          <PiPlusBold />
        </button>
        <button onClick={unlessDismissing(zoomOut)} title="zoom out">
          <PiMinusBold />
        </button>
        <button onClick={unlessDismissing(fit)} title="show the whole map">
          {/* a little bigger than + and −, which read fine at their size */}
          <PiCornersInBold size={20} />
        </button>
      </div>

      {tipTile && (
        <MapTooltip
          key={tipTile.glyph.id}
          tile={tipTile}
          camera={camera}
          viewportRef={viewportRef}
          onCameraChange={onCameraChange}
          onClose={closeTip}
        />
      )}

      {drag &&
        createPortal(
          <div
            ref={ghostRef}
            className={styles.ghost}
            style={{ transform: ghostTransform(drag.x, drag.y, drag.scale) }}
          >
            <PieceMark group={drag.group} kind={drag.kind} size="large" />
          </div>,
          document.body
        )}
    </div>
  );
}
