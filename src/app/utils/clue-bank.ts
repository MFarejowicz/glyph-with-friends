import { TILE_SIZE, TILES_BY_GLYPH_ID } from "@/app/data/board-layout";
import { GLYPH_SET } from "@/app/data/glyphs";
import { BankedClue, BankedMark, ClueOption, Room, Round } from "@/app/types";
import { getOnlinePlayers } from "./utils";

// a round needing more wrong guesses than this per guesser before the first correct one is
// marked weak. The raw counts are saved too, so this can be judged differently later.
export const WEAK_GUESSES_PER_GUESSER = 5;

const round3 = (n: number) => Math.round(n * 1000) / 1000;

// What to save from a round that just ended, or null if it isn't worth saving: nobody got it,
// or no marker is on a picture.
export function buildBankedClue(
  room: Room,
  round: Round,
  clue: ClueOption,
  playedAt: number
): BankedClue | null {
  const competitive = round.mode === "COMPETITIVE";
  const guesses = Object.values(round.guesses ?? {});
  const solvers = Object.values(round.solvers ?? {}).sort((a, b) => a.order - b.order);
  const firstID = competitive
    ? solvers[0]?.guessID
    : guesses.find((g) => g.playerID === round.winnerID && g.feedback === "CORRECT")?.id;
  const first = guesses.find((g) => g.id === firstID);
  if (!first) return null;

  const marks: BankedMark[] = Object.values(round.pieces ?? {})
    .sort((a, b) => a.placedAt - b.placedAt)
    .filter((piece) => piece.glyph && TILES_BY_GLYPH_ID[piece.glyph])
    .map((piece, order) => {
      const tile = TILES_BY_GLYPH_ID[piece.glyph!];
      return {
        glyph: piece.glyph!,
        group: piece.group,
        kind: piece.kind,
        order,
        x: round3((piece.x - tile.x) / TILE_SIZE),
        y: round3((piece.y - tile.y) / TILE_SIZE),
      };
    });
  if (marks.length === 0) return null;

  const guessers = getOnlinePlayers(room).filter((p) => p.id !== round.clueGiverID).length;
  const guessesBefore = guesses.filter((g) => g.createdAt < first.createdAt).length;
  const solveMs = competitive
    ? solvers[0].elapsedMs
    : round.cluingAt
      ? Math.max(0, first.createdAt - round.cluingAt)
      : undefined;

  return {
    v: 1,
    set: GLYPH_SET,
    clue: clue.text,
    difficulty: clue.difficulty,
    mode: round.mode ?? "CASUAL",
    playedAt,
    marks,
    guessers,
    solvers: competitive ? solvers.length : 1,
    guesses: guesses.length,
    guessesBefore,
    // the database won't store undefined
    ...(solveMs === undefined ? {} : { solveMs }),
    weak: guessesBefore > WEAK_GUESSES_PER_GUESSER * Math.max(1, guessers),
  };
}
