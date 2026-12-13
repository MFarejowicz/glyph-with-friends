import { CLUES, DIFFICULTIES } from "@/app/data/clues";
import { ClueOption, Piece, Player, Room } from "@/app/types";

// letters only, minus ones that are easy to mix up (I/O)
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ";
export const CODE_LENGTH = 4;

export function generateRoomCode() {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

export function normalizeCode(code: string) {
  return code
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .slice(0, CODE_LENGTH);
}

export const PLAYER_COLORS = [
  "#e2574c",
  "#3b82c4",
  "#e0a526",
  "#4c9f70",
  "#9b5fc0",
  "#e57aa6",
  "#3fb0b0",
  "#8a6a4a",
  "#6b7bd6",
  "#c46b2d",
];

export function pickPlayerColor(players: Player[]) {
  const taken = new Set(players.map((p) => p.color));
  return PLAYER_COLORS.find((color) => !taken.has(color)) ?? randomItem(PLAYER_COLORS);
}

export function randomItem<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

export function clueKey(text: string) {
  // firebase keys can't contain . # $ [ ] /
  return text.toLowerCase().replace(/[.#$[\]/\s']+/g, "-");
}

// One option per difficulty, avoiding clues this room has already played
export function pickClueOptions(usedClues: Record<string, boolean> = {}): ClueOption[] {
  return DIFFICULTIES.map((difficulty) => {
    const unused = CLUES[difficulty].filter((text) => !usedClues[clueKey(text)]);
    const pool = unused.length > 0 ? unused : CLUES[difficulty];
    return { text: randomItem(pool), difficulty };
  });
}

export function getPlayers(room: Room | null | undefined) {
  return Object.values(room?.players ?? {})
    .filter((p) => !!p.id)
    .sort((a, b) => a.joinedAt - b.joinedAt);
}

export function getOnlinePlayers(room: Room | null | undefined) {
  return getPlayers(room).filter((p) => p.online);
}

// The host can drop off; if so the longest-tenured online player takes over
export function getEffectiveHostID(room: Room | null | undefined) {
  if (!room) return null;
  if (room.players?.[room.hostID]?.online) return room.hostID;
  return getOnlinePlayers(room)[0]?.id ?? room.hostID;
}

// The next clue giver: a random online player who hasn't given clues yet this cycle.
// Once everyone online has had a turn a new cycle starts, and then the player who just
// went is skipped if anyone else is online, so nobody gets two turns in a row.
export function pickNextClueGiver(room: Room): { id: string; newCycle: boolean } | null {
  const online = getOnlinePlayers(room);
  if (online.length === 0) return null;

  const clued = room.cluedThisCycle ?? {};
  const waiting = online.filter((p) => !clued[p.id]);
  if (waiting.length > 0) return { id: randomItem(waiting).id, newCycle: false };

  const others = online.filter((p) => p.id !== room.round?.clueGiverID);
  return { id: randomItem(others.length > 0 ? others : online).id, newCycle: true };
}

export interface MarkedGlyph {
  glyphID: string;
  pieces: Piece[];
}

// Pictures that have markers on them, in the order they were first marked.
// Pieces stay in placement order so later ones draw on top, as on the map.
export function getMarkedGlyphs(pieces: Record<string, Piece> = {}): MarkedGlyph[] {
  const byGlyph = new Map<string, Piece[]>();
  const sorted = Object.values(pieces).sort((a, b) => a.placedAt - b.placedAt);
  for (const piece of sorted) {
    if (!piece.glyph) continue;
    const list = byGlyph.get(piece.glyph);
    if (list) list.push(piece);
    else byGlyph.set(piece.glyph, [piece]);
  }
  return [...byGlyph.entries()].map(([glyphID, list]) => ({ glyphID, pieces: list }));
}

// Copies text, falling back to a hidden textarea where the clipboard API isn't
// available (it needs https, so it's missing when testing over a local network)
export async function copyText(text: string) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  const ok = document.execCommand("copy");
  area.remove();
  if (!ok) throw new Error("copy failed");
}

export const roomLink = (code: string) => `${window.location.origin}/room/${code}`;
