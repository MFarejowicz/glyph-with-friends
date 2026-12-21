import classNames from "classnames";
import { motion } from "motion/react";

import styles from "./board-tabs.module.css";

export type BoardView = "map" | "spotlight";

interface Props {
  view: BoardView;
  onChange: (view: BoardView) => void;
  // how many pictures have markers on them
  markedCount: number;
}

// Phones only: the map and the spotlight take turns filling the board, so the page never has to
// scroll. The count tells you markers arrived while you're on the map.
export default function BoardTabs({ view, onChange, markedCount }: Props) {
  return (
    <div className={styles.tabs} role="tablist">
      <button
        role="tab"
        aria-selected={view === "map"}
        className={classNames(styles.tab, { [styles.active]: view === "map" })}
        onClick={() => onChange("map")}
      >
        map
      </button>
      <button
        role="tab"
        aria-selected={view === "spotlight"}
        className={classNames(styles.tab, { [styles.active]: view === "spotlight" })}
        onClick={() => onChange("spotlight")}
      >
        spotlight
        {markedCount > 0 && (
          // pops each time the count changes
          <motion.span
            key={markedCount}
            className={styles.count}
            initial={{ scale: 1.5 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 500, damping: 18 }}
          >
            {markedCount}
          </motion.span>
        )}
      </button>
    </div>
  );
}
