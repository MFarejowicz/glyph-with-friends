// Matching guesses against the clue, and competitive scoring. Pure functions, no database.
import type { Difficulty } from "@/app/types";

// ---------- matching ----------

// Case, spacing, accents and punctuation don't matter: "Ice-cream" matches "ice cream".
export function normalizeGuess(text: string) {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}]/gu, "");
}

export function isExactMatch(guess: string, clue: string) {
  const g = normalizeGuess(guess);
  return g.length > 0 && g === normalizeGuess(clue);
}

// Edits (insert, delete, replace, or swap two neighbors) to turn one string into the other.
export function editDistance(a: string, b: string) {
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0))
  );
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

// How many edits away still counts as nearly the answer: longer clues allow more typos.
// Very short clues allow none, or "cat" would hide "car" and "bat".
export function nearMissAllowance(clueLength: number) {
  if (clueLength <= 3) return 0;
  if (clueLength <= 6) return 1;
  if (clueLength <= 10) return 2;
  return 3;
}

// A typo or two away from the clue (but not the clue itself)
export function isNearMiss(guess: string, clue: string) {
  const g = normalizeGuess(guess);
  const c = normalizeGuess(clue);
  if (!g || g === c) return false;
  const allowed = nearMissAllowance(c.length);
  return Math.abs(g.length - c.length) <= allowed && editDistance(g, c) <= allowed;
}

// ---------- competitive scoring ----------

// a round's timer once the clue is picked, and what it drops to after the first correct guess
export const ROUND_MS = 3 * 60 * 1000;
export const AFTER_FIRST_SOLVE_MS = 60 * 1000;

export const GUESSER_MAX: Record<Difficulty, number> = { EASY: 100, MEDIUM: 200, HARD: 300 };
export const GIVER_MAX: Record<Difficulty, number> = { EASY: 120, MEDIUM: 240, HARD: 360 };
// a correct guess always scores at least this
export const GUESSER_MIN = 10;

// 1 when the clue is picked, falling slowly at first and faster near the end, to 0 at 3:00
// (a reversed exponential). Keeps counting after the timer drops to 1:00.
export function timeWeight(elapsedMs: number) {
  const f = Math.min(1, Math.max(0, elapsedMs / ROUND_MS));
  const k = 2;
  return (Math.exp(k) - Math.exp(k * f)) / (Math.exp(k) - 1);
}

export function guesserPoints(difficulty: Difficulty, elapsedMs: number) {
  return Math.max(GUESSER_MIN, Math.round(GUESSER_MAX[difficulty] * timeWeight(elapsedMs)));
}

// Each correct guesser earns the clue giver half as much as the one before. The first is sized
// so that everyone getting it instantly adds up to exactly the max (3 guessers on easy: 69, 34,
// 17). `order` counts from 0; `guessers` is how many people are guessing.
export function giverPoints(
  difficulty: Difficulty,
  order: number,
  guessers: number,
  elapsedMs: number
) {
  const n = Math.max(1, guessers);
  const first = GIVER_MAX[difficulty] / (2 * (1 - 2 ** -n));
  return Math.round(first * 2 ** -order * timeWeight(elapsedMs));
}
