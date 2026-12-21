import classNames from "classnames";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import GlyphImage from "@/app/common/glyph-tile";
import PieceMark from "@/app/common/piece";
import { TILE_SIZE, TILES_BY_GLYPH_ID } from "@/app/data/board-layout";
import { GLYPHS_BY_ID } from "@/app/data/glyphs";
import { Round } from "@/app/types";
import { getMarkedGlyphs } from "@/app/utils";

import styles from "./spotlight.module.css";

// how big each picture is drawn here on wide screens, in px. Phones fit 4 to a row, as big as
// the width allows, and the grid measures them (see trackGrid).
const DISPLAY_SIZE = 48;

interface Props {
  round: Round;
}

// Just the pictures that have markers on them, each with its markers exactly
// where they sit on the map, so nothing gets lost while panning around.
export default function Spotlight({ round }: Props) {
  const marked = useMemo(() => getMarkedGlyphs(round.pieces), [round.pieces]);
  // pictures slide into place only when the set of pictures changes, not when
  // something else moves the page (like the round-over card appearing)
  const markedKey = marked.map((m) => m.glyphID).join(",");
  const [tip, setTip] = useState<{ id: string; align: "start" | "center" | "end" } | null>(null);
  const tipID = tip?.id ?? null;
  const gridRef = useRef<HTMLDivElement>(null);

  // each picture is a scaled copy of its map tile, so the scale follows the pictures' size
  const gridObserver = useRef<ResizeObserver | null>(null);
  const trackGrid = useCallback((grid: HTMLDivElement | null) => {
    gridRef.current = grid;
    gridObserver.current?.disconnect();
    if (!grid) return;
    gridObserver.current = new ResizeObserver(() => {
      // offsetWidth, not the on-screen box: a picture popping in is scaled down for a moment
      const item = grid.querySelector<HTMLElement>("[data-marked]");
      if (item) grid.style.setProperty("--picture-scale", String(item.offsetWidth / TILE_SIZE));
    });
    gridObserver.current.observe(grid);
  }, []);

  const handleTap = useCallback(
    (glyphID: string, item: HTMLElement) => {
      if (tipID === glyphID) return setTip(null);
      // pictures near either side open their meanings toward the middle
      const grid = gridRef.current!.getBoundingClientRect();
      const box = item.getBoundingClientRect();
      const align =
        box.left - grid.left < 70 ? "start" : grid.right - box.right < 70 ? "end" : "center";
      setTip({ id: glyphID, align });
    },
    [tipID]
  );

  // a tap anywhere outside the open picture closes its meanings
  useEffect(() => {
    if (!tipID) return;
    const close = (e: PointerEvent) => {
      const item = (e.target as Element | null)?.closest?.("[data-marked]");
      if (item?.getAttribute("data-marked") !== tipID) setTip(null);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [tipID]);

  // its picture lost all its markers
  const shownTipID = marked.some((m) => m.glyphID === tipID) ? tipID : null;

  return (
    <div className={styles.spotlight}>
      <span className={styles.title}>spotlight</span>
      {marked.length === 0 ? (
        <span className={styles.empty}>pictures with markers on them show up here</span>
      ) : (
        <div ref={trackGrid} className={styles.grid}>
          <AnimatePresence initial={false}>
            {marked.map(({ glyphID, pieces }) => {
              const tile = TILES_BY_GLYPH_ID[glyphID];
              const glyph = GLYPHS_BY_ID[glyphID];
              if (!tile || !glyph) return null;

              return (
                <motion.button
                  key={glyphID}
                  data-marked={glyphID}
                  layout
                  layoutDependency={markedKey}
                  className={classNames(styles.item, { [styles.open]: shownTipID === glyphID })}
                  aria-label={glyph.label}
                  onClick={(e) => handleTap(glyphID, e.currentTarget)}
                  initial={{ opacity: 0, scale: 0.6 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.6 }}
                >
                  {/* a copy of the map tile in map units, scaled to fit */}
                  <span
                    className={styles.replica}
                    style={{
                      width: TILE_SIZE,
                      height: TILE_SIZE,
                      transform: `scale(var(--picture-scale, ${DISPLAY_SIZE / TILE_SIZE}))`,
                    }}
                  >
                    <span className={styles.tile}>
                      <GlyphImage glyph={glyph} className={styles.glyph} />
                    </span>
                    {pieces.map((piece) => (
                      <span
                        key={piece.id}
                        className={styles.piece}
                        style={{ left: piece.x - tile.x, top: piece.y - tile.y }}
                      >
                        <PieceMark group={piece.group} kind={piece.kind} size="large" />
                      </span>
                    ))}
                  </span>

                  {shownTipID === glyphID && (
                    <span className={classNames(styles.tooltip, styles[tip!.align])}>
                      {glyph.label.split(",").map((meaning) => (
                        <span key={meaning} className={styles.meaning}>
                          {meaning.trim()}
                        </span>
                      ))}
                    </span>
                  )}
                </motion.button>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
