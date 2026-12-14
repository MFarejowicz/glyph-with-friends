import { AnimatePresence, motion } from "motion/react";
import { useCallback, useRef, useState } from "react";
import { useMediaQuery } from "usehooks-ts";
import { ClueOption, Player, Room, Round } from "@/app/types";
import GuessFeed from "../guess-feed";
import Scoreboard from "../scoreboard";

import styles from "./dock.module.css";

interface Props {
  room: Room;
  round: Round;
  me: Player;
  clue: ClueOption | null;
}

// how far the handle has to be dragged to open or close the drawer
const SWIPE = 16;

// Guessing and the guess list always stay in view. On wide screens this is the
// right-hand column with the scores pinned at the bottom; on phones it's a bottom
// sheet with the scores in a drawer you pull up.
export default function Dock({ room, round, me, clue }: Props) {
  // matches the phone breakpoint in the css
  const isWide = useMediaQuery("(min-width: 900px)");
  const [scoresOpen, setScoresOpen] = useState(false);
  const pressY = useRef<number | null>(null);

  // The open drawer should slide up over the page, not take space from it (on a short
  // page the map would shrink). So as the drawer grows, pull the sheet's top edge up by
  // the same amount, which keeps its footprint in the layout unchanged.
  const dockRef = useRef<HTMLElement>(null);
  const drawerObserver = useRef<ResizeObserver | null>(null);
  const trackDrawer = useCallback((drawer: HTMLDivElement | null) => {
    drawerObserver.current?.disconnect();
    const dock = dockRef.current;
    if (!drawer) {
      if (dock) dock.style.marginTop = "";
      return;
    }
    // the drawer cancels the sheet's gap and keeps its divider and padding inside (see the
    // css), so its height is all it adds and it shrinks all the way to 0 when closing
    drawerObserver.current = new ResizeObserver(() => {
      if (dock) dock.style.marginTop = `${-drawer.getBoundingClientRect().height}px`;
    });
    drawerObserver.current.observe(drawer);
  }, []);

  // set when a press turned out to be a swipe, so the click that may follow is ignored
  const swiped = useRef(false);

  const handlePointerDown = useCallback((e: React.PointerEvent<HTMLButtonElement>) => {
    pressY.current = e.clientY;
    swiped.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
  }, []);

  // swipe up opens, swipe down closes
  const handlePointerUp = useCallback((e: React.PointerEvent) => {
    const start = pressY.current;
    pressY.current = null;
    if (start === null) return;
    const dy = e.clientY - start;
    if (Math.abs(dy) <= SWIPE) return;
    swiped.current = true;
    setScoresOpen(dy < 0);
  }, []);

  // A tap toggles on the click, not on pointer up: the sheet moves when the drawer opens,
  // and a click arriving after that move would land on whatever slid under the finger
  // (for the clue giver, "give up and reveal"). Keyboard presses arrive here too.
  const handleClick = useCallback(() => {
    if (swiped.current) {
      swiped.current = false;
      return;
    }
    setScoresOpen((open) => !open);
  }, []);

  return (
    <aside ref={dockRef} className={styles.dock}>
      <GuessFeed room={room} round={round} me={me} clue={clue} />

      {isWide ? (
        <div className={styles.scores}>
          <Scoreboard room={room} round={round} me={me} />
        </div>
      ) : (
        <>
          <button
            className={styles.handle}
            aria-expanded={scoresOpen}
            title={scoresOpen ? "hide scores" : "show scores"}
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onPointerCancel={() => (pressY.current = null)}
            onClick={handleClick}
          >
            <span className={styles.pill} />
          </button>

          <AnimatePresence initial={false}>
            {scoresOpen && (
              <motion.div
                ref={trackDrawer}
                className={styles.drawer}
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ type: "spring", stiffness: 420, damping: 38 }}
              >
                <div className={styles.drawerBody}>
                  <Scoreboard room={room} round={round} me={me} />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
    </aside>
  );
}
