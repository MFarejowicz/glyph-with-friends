import { motion } from "motion/react";
import Segmented from "@/app/common/segmented";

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
    <Segmented
      kind="tabs"
      className={styles.tabs}
      value={view}
      onChange={onChange}
      options={[
        { value: "map", label: "map" },
        {
          value: "spotlight",
          label: (
            <>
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
            </>
          ),
        },
      ]}
    />
  );
}
