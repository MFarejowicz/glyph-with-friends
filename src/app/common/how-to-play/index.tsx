import Image from "next/image";

import styles from "./how-to-play.module.css";

// each step shows a short recording of it (public/how-to-play)
// a step's text is one paragraph, or several lines
const HOW_TO_PLAY: { text: string | string[]; gif: string; width: number; height: number; alt: string }[] = [
  {
    text: "each round, one player is the clue giver and secretly picks a word or phrase. everyone else is a guesser.",
    gif: "select",
    width: 784,
    height: 512,
    alt: "the clue giver picking one of three clues",
  },
  {
    text: "without talking, the clue giver places markers on the board of glyphs. the ★ pin marks the main idea, numbered pins mark supporting ideas, and dots add detail to the pin of the same color.",
    gif: "clue",
    width: 708,
    height: 928,
    alt: "the clue giver dragging markers onto pictures on the board",
  },
  {
    text: "everyone else types guesses. the clue giver marks them correct, close, or way off. exact matches are marked correct automatically.",
    gif: "guess",
    width: 726,
    height: 372,
    alt: "a guesser typing a guess under the marked pictures",
  },
  {
    text: [
      "casual: the first correct guess scores a point and ends the round.",
      "competitive: timed rounds that reward harder clues, speed, and number of correct guesses.",
      "after each round, another player becomes the clue giver, chosen randomly.",
    ],
    gif: "correct",
    width: 712,
    height: 1442,
    alt: "a correct guess ending the round",
  },
];

// the rules, each step with its recording; on the home screen and in the lobby
export default function HowToPlay() {
  return (
    <details className={styles.howTo}>
      <summary>how to play</summary>
      <ol>
        {HOW_TO_PLAY.map((step) => (
          <li key={step.gif}>
            {typeof step.text === "string"
              ? step.text
              : step.text.map((line) => (
                  <span key={line} className={styles.line}>
                    {line}
                  </span>
                ))}
            {/* unoptimized: next's image optimizer would flatten the animation */}
            <Image
              className={styles.demo}
              src={`/how-to-play/${step.gif}.gif`}
              width={step.width}
              height={step.height}
              alt={step.alt}
              unoptimized
            />
          </li>
        ))}
      </ol>
    </details>
  );
}
