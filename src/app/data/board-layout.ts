import { PieceKind } from "@/app/types";
import { Glyph, GLYPHS } from "./glyphs";
import { PIECE_SIZE } from "./markers";

// The map is laid out once in fixed units so every player sees each picture,
// and each marker, in exactly the same place. Players pan and zoom their own view.

export const TILE_SIZE = 56;
const TILE_GAP = 10;
const TILE_PITCH = TILE_SIZE + TILE_GAP;
// one evenly spaced grid, in glyph order, about as wide as it is tall (colors get their own row)
const COLUMNS = Math.ceil(Math.sqrt(GLYPHS.length));
const MAP_PADDING = 40;
// these pictures start a new row
const ROW_STARTS = new Set(["slow", "zero"]);

export interface TilePlacement {
  glyph: Glyph;
  x: number; // top-left corner
  y: number;
}

// Pictures fill the grid in order, wrapping at COLUMNS. A picture in ROW_STARTS, and
// the first color, begin a fresh row.
function buildLayout() {
  const tiles: TilePlacement[] = [];
  let row = 0;
  let col = 0;
  GLYPHS.forEach((glyph, i) => {
    const startsRow = ROW_STARTS.has(glyph.id) || (glyph.swatch && !GLYPHS[i - 1]?.swatch);
    if ((startsRow && col > 0) || col === COLUMNS) {
      row += 1;
      col = 0;
    }
    tiles.push({ glyph, x: MAP_PADDING + col * TILE_PITCH, y: MAP_PADDING + row * TILE_PITCH });
    col += 1;
  });
  const rows = row + 1;
  return {
    tiles,
    width: MAP_PADDING * 2 + COLUMNS * TILE_PITCH - TILE_GAP,
    height: MAP_PADDING * 2 + rows * TILE_PITCH - TILE_GAP,
  };
}

export const BOARD_LAYOUT = buildLayout();

export const TILES_BY_GLYPH_ID: Record<string, TilePlacement> = Object.fromEntries(
  BOARD_LAYOUT.tiles.map((tile) => [tile.glyph.id, tile])
);

// Which picture a marker centered at (x, y) counts for. Any overlap at all counts;
// when it touches several pictures, the one it covers most wins.
export function findGlyphUnder(kind: PieceKind, x: number, y: number): string | null {
  const half = PIECE_SIZE[kind] / 2;
  let best: { id: string; area: number } | null = null;

  for (const tile of BOARD_LAYOUT.tiles) {
    const overlapW = Math.min(x + half, tile.x + TILE_SIZE) - Math.max(x - half, tile.x);
    const overlapH = Math.min(y + half, tile.y + TILE_SIZE) - Math.max(y - half, tile.y);
    if (overlapW <= 0 || overlapH <= 0) continue;

    // pins are round, so a box overlap at the corner may not be a real one
    if (kind === "PIN") {
      const nearestX = Math.max(tile.x, Math.min(x, tile.x + TILE_SIZE));
      const nearestY = Math.max(tile.y, Math.min(y, tile.y + TILE_SIZE));
      if ((nearestX - x) ** 2 + (nearestY - y) ** 2 >= half * half) continue;
    }

    const area = overlapW * overlapH;
    if (!best || area > best.area) best = { id: tile.glyph.id, area };
  }
  return best?.id ?? null;
}
