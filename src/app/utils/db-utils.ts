import {
  child,
  endAt,
  get,
  increment,
  limitToFirst,
  onValue,
  orderByValue,
  push,
  query,
  ref,
  remove,
  runTransaction,
  serverTimestamp,
  set,
  update,
} from "firebase/database";
import { findGlyphUnder } from "@/app/data/board-layout";
import { database } from "@/app/firebase";
import {
  ClueOption,
  Feedback,
  GameMode,
  Guess,
  MAX_DOTS_PER_GROUP,
  Piece,
  PieceKind,
  Player,
  Room,
  ROOM_TTL_MS,
  Round,
  Secret,
  Solver,
  TEST_KEY,
} from "@/app/types";
import { buildBankedClue } from "@/app/utils/clue-bank";
import { AFTER_FIRST_SOLVE_MS, giverPoints, guesserPoints, ROUND_MS } from "@/app/utils/scoring";
import {
  clueKey,
  generateRoomCode,
  pickNextClueGiver,
  getOnlinePlayers,
  getPlayers,
  pickClueOptions,
  pickPlayerColor,
  randomItem,
} from "@/app/utils/utils";

export const roomRef = (code: string) => ref(database, `rooms/${code}`);
export const secretRef = (code: string) => ref(database, `secrets/${code}`);
// last activity per room, kept apart from rooms so cleanup can scan it cheaply
export const activityRef = (code: string) => ref(database, `activity/${code}`);

// ---------- activity & cleanup ----------

// fire-and-forget; a missed touch only matters if a room sits idle for days
export function touchRoom(code: string) {
  set(activityRef(code), serverTimestamp()).catch((e) => console.log("Error touching room: ", e));
}

// small buffer so a skewed client clock can't trip the database rule
const CLEANUP_MARGIN_MS = 10 * 60 * 1000;
const CLEANUP_BATCH_SIZE = 25;

// Deletes rooms that have been idle longer than ROOM_TTL_MS. Runs opportunistically
// from the landing page, so there's no server or scheduler to maintain.
export async function cleanupStaleRooms() {
  // .info paths can't be read with get(), only with a listener
  const offset = await new Promise<number>((resolve) =>
    onValue(ref(database, ".info/serverTimeOffset"), (snap) => resolve(snap.val() ?? 0), {
      onlyOnce: true,
    })
  );
  const serverNow = Date.now() + offset;
  const cutoff = serverNow - ROOM_TTL_MS - CLEANUP_MARGIN_MS;

  const stale = await get(
    query(ref(database, "activity"), orderByValue(), endAt(cutoff), limitToFirst(CLEANUP_BATCH_SIZE))
  );
  if (!stale.exists()) return 0;

  const updates: Record<string, null> = {};
  stale.forEach((room) => {
    updates[`rooms/${room.key}`] = null;
    updates[`secrets/${room.key}`] = null;
    updates[`activity/${room.key}`] = null;
  });
  // one atomic write; rules see the pre-delete activity time for each secret
  await update(ref(database), updates);
  return stale.size;
}

// ---------- rooms & players ----------

interface CreateRoomParams {
  userID: string;
  name: string;
}
export async function createRoom({ userID, name }: CreateRoomParams) {
  // codes are short, so make sure we don't collide with a live room
  let code = generateRoomCode();
  for (let attempts = 0; attempts < 10; attempts++) {
    const existing = await get(roomRef(code));
    if (!existing.exists()) break;
    code = generateRoomCode();
  }

  const now = Date.now();
  const host: Player = {
    id: userID,
    name,
    color: pickPlayerColor([]),
    score: 0,
    joinedAt: now,
    online: true,
  };
  const room: Room = {
    code,
    hostID: userID,
    createdAt: now,
    status: "LOBBY",
    players: { [userID]: host },
  };

  await update(ref(database), {
    [`rooms/${code}`]: room,
    [`activity/${code}`]: serverTimestamp(),
  });
  return code;
}

export async function roomExists(code: string) {
  const snapshot = await get(child(roomRef(code), "code"));
  return snapshot.exists();
}

interface JoinRoomParams {
  room: Room;
  userID: string;
  name: string;
}
export async function joinRoom({ room, userID, name }: JoinRoomParams) {
  touchRoom(room.code);

  const existing = room.players?.[userID];
  if (existing) {
    await update(child(roomRef(room.code), `players/${userID}`), { name, online: true });
    return;
  }

  const player: Player = {
    id: userID,
    name,
    color: pickPlayerColor(getPlayers(room)),
    score: 0,
    joinedAt: Date.now(),
    online: true,
  };
  await set(child(roomRef(room.code), `players/${userID}`), player);
}

export async function renamePlayer(code: string, userID: string, name: string) {
  await set(child(roomRef(code), `players/${userID}/name`), name);
}

export async function removePlayer(code: string, userID: string) {
  await remove(child(roomRef(code), `players/${userID}`));
}

// ---------- server clock ----------

// Timers have to agree across devices, so they run on the database's clock: this device's
// clock plus the offset the database reports.
let serverOffset = 0;
let watchingOffset = false;
export function serverNow() {
  if (!watchingOffset) {
    watchingOffset = true;
    onValue(ref(database, ".info/serverTimeOffset"), (snap) => (serverOffset = snap.val() ?? 0));
  }
  return Date.now() + serverOffset;
}

// ---------- game flow ----------

function newRound(number: number, clueGiverID: string, mode: GameMode): Round {
  return {
    id: push(ref(database, "ids")).key ?? `${Date.now()}`,
    number,
    clueGiverID,
    phase: "CHOOSING",
    startedAt: Date.now(),
    mode,
  };
}

// only in the lobby, by the host
export async function setGameMode(code: string, mode: GameMode) {
  await set(child(roomRef(code), "mode"), mode);
}

export async function startGame(room: Room) {
  const online = getOnlinePlayers(room);
  if (online.length === 0) return;

  const firstID = randomItem(online).id;
  const updates: Record<string, unknown> = {
    status: "PLAYING",
    round: newRound(1, firstID, room.mode ?? "CASUAL"),
    // a new game starts a new cycle of turns
    cluedThisCycle: { [firstID]: true },
  };
  // fresh scores for a fresh game
  for (const player of getPlayers(room)) {
    updates[`players/${player.id}/score`] = 0;
  }
  await update(roomRef(room.code), updates);
  touchRoom(room.code);
}

export async function startNextRound(room: Room) {
  const next = pickNextClueGiver(room);
  if (!next) return;
  await update(roomRef(room.code), {
    round: newRound((room.round?.number ?? 0) + 1, next.id, room.mode ?? "CASUAL"),
    ...(next.newCycle
      ? { cluedThisCycle: { [next.id]: true } }
      : { [`cluedThisCycle/${next.id}`]: true }),
  });
  touchRoom(room.code);
}

export async function endGame(room: Room) {
  await update(roomRef(room.code), { status: "LOBBY", round: null });
}

// ---------- clue giver secrets ----------

export async function dealClueOptions(room: Room, round: Round) {
  const secret: Secret = {
    roundID: round.id,
    options: pickClueOptions(room.usedClues),
    clue: null,
  };
  await set(secretRef(room.code), secret);
}

export async function chooseClue(code: string, clue: ClueOption, mode: GameMode) {
  await set(child(secretRef(code), "clue"), clue);
  await update(roomRef(code), {
    "round/phase": "CLUING",
    // the database's clock as this device knows it, not serverTimestamp(): when the database
    // confirmed a write holding a serverTimestamp, it re-applied this "CLUING" over a quick
    // "give up" that came after it, and the round came back
    "round/cluingAt": serverNow(),
    ...(mode === "COMPETITIVE" ? { "round/durationMs": ROUND_MS } : {}),
  });
}

// Ends the round and makes the clue public. Pass a guess to award its player.
interface RevealRoundParams {
  code: string;
  clue: ClueOption | null;
  winningGuess?: Guess;
}
export async function revealRound({ code, clue, winningGuess }: RevealRoundParams) {
  const updates: Record<string, unknown> = {
    "round/phase": "REVEALED",
    "round/revealedClue": clue,
    "round/winnerID": winningGuess?.playerID ?? null,
  };
  if (clue) {
    updates[`usedClues/${clueKey(clue.text)}`] = true;
  }
  if (winningGuess) {
    updates[`round/guesses/${winningGuess.id}/feedback`] = "CORRECT";
    updates[`players/${winningGuess.playerID}/score`] = increment(1);
  }
  await update(roomRef(code), updates);
}

// Competitive backup, when time's up and the clue giver's device hasn't ended the round (they
// left). Only their device can read the clue, so it stays a secret. Ends the round only if it's
// still going, so it can't overwrite the clue giver ending it a moment earlier.
export async function endRoundWithoutClue(code: string) {
  await runTransaction(child(roomRef(code), "round/phase"), (phase: Round["phase"] | null) =>
    phase === "CLUING" ? "REVEALED" : undefined
  );
}

// ---------- clue bank ----------

// Saves a round someone guessed, for practice mode and competitive 1v1 later. Called once by
// the clue giver's device (the only one that knows the clue) as the round ends. The key is
// fixed per round, and the rules only let a record be written once.
export async function bankClue(room: Room, round: Round, clue: ClueOption) {
  const record = buildBankedClue(room, round, clue, serverNow());
  if (!record) return;
  const path = localStorage.getItem(TEST_KEY) ? "clueBankTest" : "clueBank";
  await set(ref(database, `${path}/${clueKey(clue.text)}/${room.code}-${round.id}`), record);
}

// ---------- pieces ----------

const piecesPath = (code: string) => child(roomRef(code), "round/pieces");

interface PlacePieceParams {
  code: string;
  round: Round;
  group: number;
  kind: PieceKind;
  x: number;
  y: number;
}
// Drops a new marker from the toolbox onto the map
export async function placePiece({ code, round, group, kind, x, y }: PlacePieceParams) {
  const pieces = Object.values(round.pieces ?? {}).filter(
    (p) => p.group === group && p.kind === kind
  );
  // each group has one pin and MAX_DOTS_PER_GROUP dots
  if (pieces.length >= (kind === "PIN" ? 1 : MAX_DOTS_PER_GROUP)) return false;

  const id = push(piecesPath(code)).key;
  if (!id) return false;
  const piece: Piece = {
    id,
    group,
    kind,
    ...roundPosition(x, y),
    placedAt: Date.now(),
  };
  const glyph = findGlyphUnder(kind, piece.x, piece.y);
  if (glyph) piece.glyph = glyph;

  await set(child(piecesPath(code), id), piece);
  return true;
}

// Moves a marker that's already on the map; it lands on top of the others
export async function movePiece(code: string, piece: Piece, x: number, y: number) {
  const position = roundPosition(x, y);
  await update(child(piecesPath(code), piece.id), {
    ...position,
    glyph: findGlyphUnder(piece.kind, position.x, position.y),
    placedAt: Date.now(),
  });
}

export async function removePiece(code: string, pieceID: string) {
  await remove(child(piecesPath(code), pieceID));
}

export async function clearPieces(code: string) {
  await remove(piecesPath(code));
}

const roundPosition = (x: number, y: number) => ({
  x: Math.round(x * 10) / 10,
  y: Math.round(y * 10) / 10,
});

// ---------- guesses ----------

export async function submitGuess(code: string, playerID: string, text: string) {
  const guessesRef = child(roomRef(code), "round/guesses");
  const newRef = push(guessesRef);
  if (!newRef.key) return;
  const guess: Guess = {
    id: newRef.key,
    playerID,
    text,
    // the database's clock (see chooseClue for why not serverTimestamp()), so competitive
    // points don't depend on the guesser's own clock
    createdAt: serverNow(),
    feedback: null,
  };
  await set(newRef, guess);
}

// competitive: the clue giver's device marks whether others may see a guess's text
export async function setGuessCheck(code: string, guessID: string, check: Guess["check"]) {
  await set(child(roomRef(code), `round/guesses/${guessID}/check`), check);
}

// Competitive: a guess is correct. Records its player as a solver with their points, gives
// the clue giver theirs, and drops the timer to a minute after the first. Returns everyone who
// has solved it so far. `guessers` is how many people are guessing.
interface MarkSolvedParams {
  code: string;
  guess: Guess;
  clue: ClueOption;
  guessers: number;
}
export async function markSolved({ code, guess, clue, guessers }: MarkSolvedParams) {
  let solver: Solver | null = null;
  let clueGiverID = "";
  const result = await runTransaction(child(roomRef(code), "round"), (round: Round | null) => {
    // the first run may see nothing cached yet; the database then retries with the real value
    if (!round) return round;
    solver = null;
    if (round.phase !== "CLUING" || round.solvers?.[guess.playerID] || !round.cluingAt) return;
    const order = Object.keys(round.solvers ?? {}).length;
    const elapsedMs = Math.max(0, guess.createdAt - round.cluingAt);
    solver = {
      guessID: guess.id,
      order,
      elapsedMs,
      points: guesserPoints(clue.difficulty, elapsedMs),
      giverPoints: giverPoints(clue.difficulty, order, guessers, elapsedMs),
    };
    clueGiverID = round.clueGiverID;
    round.solvers = { ...round.solvers, [guess.playerID]: solver };
    if (round.guesses?.[guess.id]) round.guesses[guess.id].feedback = "CORRECT";
    if (order === 0) {
      const leftMs = serverNow() - round.cluingAt + AFTER_FIRST_SOLVE_MS;
      round.durationMs = Math.min(round.durationMs ?? ROUND_MS, leftMs);
    }
    return round;
  });
  const solvers: Record<string, Solver> = result.snapshot.val()?.solvers ?? {};
  const added = solver as Solver | null;
  if (!result.committed || !added) return solvers;
  await update(roomRef(code), {
    [`players/${guess.playerID}/score`]: increment(added.points),
    [`players/${clueGiverID}/score`]: increment(added.giverPoints),
  });
  return solvers;
}

// A guess is correct, marked by the clue giver or matched exactly. Casual: its player wins the
// round. Competitive: they score, and the round ends once every guesser has it.
interface AwardCorrectParams {
  room: Room;
  round: Round;
  guess: Guess;
  clue: ClueOption | null;
}
export async function awardCorrect({ room, round, guess, clue }: AwardCorrectParams) {
  if (round.mode !== "COMPETITIVE" || !clue) {
    await revealRound({ code: room.code, clue, winningGuess: guess });
    return;
  }
  const guessers = getOnlinePlayers(room).filter((p) => p.id !== round.clueGiverID);
  const solvers = await markSolved({ code: room.code, guess, clue, guessers: guessers.length });
  if (guessers.every((p) => solvers[p.id])) await revealRound({ code: room.code, clue });
}

export async function setGuessFeedback(code: string, guessID: string, feedback: Feedback | null) {
  await set(child(roomRef(code), `round/guesses/${guessID}/feedback`), feedback);
}
