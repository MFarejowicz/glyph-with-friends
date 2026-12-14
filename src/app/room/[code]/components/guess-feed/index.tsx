import classNames from "classnames";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ClueOption, Feedback, Guess, Player, Room, Round } from "@/app/types";
import { revealRound, setGuessFeedback, submitGuess } from "@/app/utils";

import styles from "./guess-feed.module.css";

const MAX_GUESS_LENGTH = 60;

const FEEDBACK_LABELS: Record<Feedback, string> = {
  CORRECT: "correct!",
  CLOSE: "close",
  OFF: "way off",
};

interface Props {
  room: Room;
  round: Round;
  me: Player;
  clue: ClueOption | null;
}

export default function GuessFeed({ room, round, me, clue }: Props) {
  const isClueGiver = round.clueGiverID === me.id;
  const isCluing = round.phase === "CLUING";

  const [draft, setDraft] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  // a half-typed guess doesn't carry over into the next round
  const [draftRoundID, setDraftRoundID] = useState(round.id);
  if (draftRoundID !== round.id) {
    setDraftRoundID(round.id);
    setDraft("");
  }
  const listRef = useRef<HTMLOListElement>(null);

  // newest first, right under the input
  const guesses = useMemo(
    () => Object.values(round.guesses ?? {}).sort((a, b) => b.createdAt - a.createdAt),
    [round.guesses]
  );

  // keep the newest guess in view
  useEffect(() => {
    const list = listRef.current;
    if (list) list.scrollTop = 0;
  }, [guesses.length]);

  const handleSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const text = draft.trim();
      if (!text || !isCluing) return;
      setDraft("");
      // keep the keyboard up on phones for the next guess
      inputRef.current?.focus();
      submitGuess(room.code, me.id, text).catch((error) => {
        console.error("Error guessing: ", error);
        setDraft(text);
      });
    },
    [draft, isCluing, me.id, room.code]
  );

  const handleFeedback = useCallback(
    (guess: Guess, feedback: Feedback) => {
      if (feedback === "CORRECT") {
        revealRound({ code: room.code, clue, winningGuess: guess });
        return;
      }
      // clicking the active feedback again clears it
      setGuessFeedback(room.code, guess.id, guess.feedback === feedback ? null : feedback);
    },
    [clue, room.code]
  );

  const handleGiveUp = useCallback(() => {
    if (confirm("reveal the answer and end this round with no points?")) {
      revealRound({ code: room.code, clue });
    }
  }, [clue, room.code]);

  return (
    <div className={styles.feed}>
      {isClueGiver ? (
        isCluing && (
          <button className={classNames("button", styles.giveUp)} onClick={handleGiveUp}>
            give up and reveal
          </button>
        )
      ) : (
        <form className={styles.form} onSubmit={handleSubmit}>
          <input
            ref={inputRef}
            className={classNames("input", styles.input)}
            autoCapitalize="none"
            autoComplete="off"
            data-1p-ignore
            data-lpignore="true"
            data-bwignore
            data-form-type="other"
            autoCorrect="off"
            spellCheck="false"
            placeholder={isCluing ? "your guess..." : "hang tight..."}
            maxLength={MAX_GUESS_LENGTH}
            disabled={!isCluing}
            value={draft}
            onChange={(e) => setDraft(e.currentTarget.value)}
          />
          <button
            className="button button-primary"
            type="submit"
            disabled={!isCluing || !draft.trim()}
            // pressing the button mustn't take focus from the input, or phones drop the keyboard
            onMouseDown={(e) => e.preventDefault()}
          >
            guess
          </button>
        </form>
      )}

      <ol ref={listRef} className={styles.list}>
        {guesses.length === 0 && (
          <li className={classNames("muted", styles.empty)}>
            {round.phase === "CHOOSING"
              ? "waiting for a clue..."
              : isClueGiver
                ? "guesses will show up here for you to mark"
                : "everyone's guesses show up here"}
          </li>
        )}
        {/* keyed by round, so a new round starts with an empty list right away: last round's
            guesses lingering for their exit made the map measure itself around a tall sheet */}
        <AnimatePresence key={round.id} initial={false}>
          {guesses.map((guess) => {
            const player = room.players?.[guess.playerID];
            return (
              <motion.li
                key={guess.id}
                // only slide when a guess arrives, not when the panel itself moves
                layout="position"
                layoutDependency={guesses.length}
                className={classNames(styles.guess, guess.feedback && styles[guess.feedback])}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <span
                  className={styles.swatch}
                  style={{ backgroundColor: player?.color ?? "#ccc" }}
                  title={player?.name}
                />
                <span className={styles.body}>
                  <span className={styles.name}>
                    {guess.playerID === me.id ? "you" : (player?.name ?? "someone")}
                  </span>
                  <span className={styles.text}>{guess.text}</span>
                </span>
                {guess.feedback && !(isClueGiver && isCluing) && (
                  <span className={classNames(styles.badge, styles[guess.feedback])}>
                    {FEEDBACK_LABELS[guess.feedback]}
                  </span>
                )}
                {isClueGiver && isCluing && (
                  <span className={styles.marks}>
                    {(["CORRECT", "CLOSE", "OFF"] as Feedback[]).map((feedback) => (
                      <button
                        key={feedback}
                        className={classNames(styles.mark, styles[feedback], {
                          [styles.active]: guess.feedback === feedback,
                        })}
                        onClick={() => handleFeedback(guess, feedback)}
                        title={FEEDBACK_LABELS[feedback]}
                      >
                        {FEEDBACK_LABELS[feedback]}
                      </button>
                    ))}
                  </span>
                )}
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ol>
    </div>
  );
}
