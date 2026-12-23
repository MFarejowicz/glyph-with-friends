# glyph-with-friends

A web party game inspired by the board game Concept: one player picks a secret clue and places
markers on a board of pictures; everyone else guesses. Next.js (app router) + Firebase Realtime
Database with anonymous auth, deployed on Vercel. Structure and conventions mirror the sibling
project `../nikki`. See `README.md` for the directory map and game flow.

## Working on this repo

- `docs/ideas.md` holds the owner's ambitious future ideas. They're not planned work; check there
  before proposing a big feature, and add new ones there when the owner shares them.

- **Commit straight to `main` and push** when asked to ship; Vercel deploys `main` to
  https://glyph-with-friends.vercel.app automatically. No PR flow.
- **Verify in a real browser before calling something done.** Run the e2e suites
  (`e2e/README.md`) and look at the screenshots, at desktop and phone sizes. Prefer adding a check
  to a suite over a one-off script.
- **Play-testing is how features get judged.** The owner often plays real rounds (sometimes
  against Claude via `e2e/player.mjs`) and sends notes mid-game. Collect them as a list, don't
  rebuild a server mid-game, then work through the list afterwards.
- UI copy is **all lowercase** and short.
- Lint needs TypeScript 6 (`typescript` is pinned to `^6`) because typescript-eslint doesn't support
  TS 7 yet. Don't bump it until it does.
- `next.config.js` strips `console.log` in production builds. Use `console.error` for anything that
  must show up in prod.
- The React Compiler is on: don't read `ref.current` during render.
- The app is installable (web manifest in `src/app/manifest.ts`). Home screen icons are PNGs rendered
  from `src/app/icon.svg` by `e2e/make-icons.mjs`; rerun it if the logo changes. No service worker:
  it's a live multiplayer game, so there's nothing useful to do offline.
- `/assets` (original board game art and rules) is git-ignored and must stay out of the repo. All
  pictures come from react-icons (phosphor and tabler, both MIT, no on-screen credit needed; the README
  credits them) or are drawn in `data/custom-icons.tsx`.

## Design decisions (from play-testing)

- Guessers should deduce from the **visuals only**: no text summary of what's marked, no labels
  under spotlight pictures. Meanings are available on demand by tapping a picture.
- Placing markers should feel physical: drag from the floating toolbox, drag back to remove.
  Nothing should move the page or the map unexpectedly while someone is placing markers.
- The board is one evenly spaced grid with no categories, in the owner's chosen order. Each picture
  stands for one idea (`data/glyphs.ts`, meanings most important first). A few pictures start a
  fresh row (`ROW_STARTS` in `data/board-layout.ts`) and the colors get the bottom row. While the owner is choosing between two
  candidate pictures for an idea, both are on the board, back to back, with ids `x` and `x-2`.
  Shapes the icon sets lack are drawn in `data/custom-icons.tsx`.
- Guess input and guesses are always visible. Scores are secondary: on desktop they sit at the
  bottom of the guess column, always showing; on phones they're in a pull-up drawer.

## The map (`room/[code]/components/glyph-map`)

- `data/board-layout.ts` lays out every picture once in fixed **map units** (tile = 56), the same
  for every player. Marker positions are stored in map units (`Piece.x/y`), so **changing layout
  constants moves the markers in any live room**.
- Which picture a marker counts for (`Piece.glyph`) is computed by the clue giver's client on drop
  (`findGlyphUnder`): any overlap counts, the biggest overlap wins, and open space counts for
  nothing (the marker stays but isn't in the spotlight).
- `use-camera.ts` keeps pan/zoom in a ref and writes the transform **straight to the DOM**. Never
  put the camera in React state. Things outside the map that follow it (tooltips) subscribe with
  `onCameraChange`.
- `use-token-drag.ts` moves a floating ghost by writing its style directly. On touch the marker
  rides 22px above the finger and **lands where it's drawn**, not under the finger.
- The clue giver's toolbox floats over the map; `setTopInset` reserves room under it so fitting the
  map never hides the top row.
- Map tooltips render in a portal on `document.body` (`map-tooltip.tsx`) so the map's
  `overflow: hidden` can't clip them. They clamp to the window, and close when the map is dragged
  or their picture leaves the view; zooming alone keeps them open.

## Modes and refereeing

- Only the clue giver can read the clue (`secrets/{code}`), so **the clue giver's client
  referees** (`game/use-referee.ts`): it marks exact matches correct, decides which competitive
  guesses other guessers may read (`guess.check`), and ends a competitive round when time's up.
  If the clue giver leaves, the host's device still ends a competitive round 3 seconds after
  time's up (without the clue, which only the clue giver could read); otherwise the host's
  "skip turn" is the way out.
- Competitive timers and points use **the database's clock**: `serverNow()` is this device's
  clock plus the offset the database reports, and stamps guesses' `createdAt` and
  `round.cluingAt`. **Don't use `serverTimestamp()` in round writes**: when the database
  confirmed one, the SDK re-applied that write over a newer one from the same device (picking
  a clue then quickly giving up brought the round back).
- Scoring and matching rules live in `utils/scoring.ts` as pure functions.

## The clue bank

- When a round someone guessed ends, the clue giver's device saves it to
  `clueBank/{clueKey}/{room code}-{round id}` (`utils/clue-bank.ts`, `BankedClue` in `types.ts`),
  for practice mode and competitive 1v1 later. Casual saves the winning round; competitive saves
  at round end if anyone got it, including markers placed after the first correct guess. Rounds
  without a marker on a picture, or whose clue giver left, aren't saved. Weak rounds (lots of
  wrong guesses) are saved with `weak: true`.
- Records are **write-once** (rules) and outlive rooms, so they must keep making sense as the game
  changes: markers are stored relative to their picture (layout changes don't matter), the clue
  is stored as text (readers should skip clues no longer in `data/clues.ts`), and `v` is the
  format version.
- **A glyph id must keep its meaning for good.** A picture that means something new gets a new
  id. When an id is retired in favor of another (an `x` / `x-2` pick), add it to
  `GLYPH_ALIASES` in `data/glyphs.ts`. Removed ids are fine: replays leave those markers out.
- e2e browsers set `glyph_test` in local storage, so their rounds go to `clueBankTest`
  (deletable, cleaned up by `e2e/cleanup.mjs`). Any other scripted browser (like the fillet
  capture scripts) should set it too.

## Layout gotchas

- `globals.css` uses `overflow-x: clip` on `html, body`, **not `hidden`**: `hidden` turns `body`
  into a scroll container and silently breaks every `position: sticky`.
- On phones (`< 900px`) the game screen is a **flex column, not a grid**: a sticky grid item can't
  leave its grid row, so the guess sheet (`dock`) wouldn't stick to the bottom. The game is
  exactly one screen tall and **the page never scrolls**: the guess sheet keeps one height all
  round (room for the guess box and ~4 guesses, even when empty), and the board takes the rest.
  The map and spotlight take turns in the board via tabs (`board-tabs`); the spotlight covers
  the map rather than replacing it, so the map keeps its size and camera. Wide screens show
  both, with no tabs (`.stage` is `display: contents` there).
- **On phones, a tap's click is aimed where the finger lifts.** If the tap changes the layout
  first (on pointerdown or pointerup), the click lands on whatever moved under the finger. This
  hit "give up and reveal" from the scores handle and "+" from under the map's info text.
  Toggle on `click`, or have the newly exposed control skip that one tap.
- Anything that animates its height (the scores drawer) must keep its padding, borders and
  scrolling on an inner element, or it can't reach 0 and the sheet jumps when it's removed.

## Firebase

- `database.rules.json` is the source of truth, but it's **published by hand** in the Firebase
  console. When code depends on a rules change, publish the rules first, then deploy.
- `rooms/{code}` is public to signed-in users; `secrets/{code}` (the clue options) is readable only
  by the current clue giver.
- Rooms idle for 48 hours are deleted opportunistically from the landing page
  (`cleanupStaleRooms`), using last-activity times in `activity/{code}`. `ROOM_TTL_MS` in `types.ts`
  must match the `172800000` in the rules.
- Clue givers are picked at random from online players who haven't had a turn this cycle
  (`room.cluedThisCycle`); a new cycle starts once everyone has gone, never repeating the last
  clue giver if anyone else is online. Joining mid-game works: a late joiner starts at 0 points and
  is eligible to give clues in the current cycle.
- The clipboard API needs https, so invite-link copying falls back to `execCommand` when testing
  over a LAN address (`copyText` in `utils/utils.ts`).
