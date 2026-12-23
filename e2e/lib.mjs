// Shared helpers for the browser tests: each "player" is an isolated Chrome
// context, so it signs in to Firebase as its own anonymous user.
import fs from "node:fs";
import puppeteer from "puppeteer-core";

export const URL = process.env.BASE_URL ?? "http://localhost:3123";
export const OUT = new globalThis.URL("./screenshots/", import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });

const CHROME =
  process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const log = (...a) => console.log("•", ...a);

const failures = [];
export const check = (label, ok, extra = "") => {
  if (!ok) failures.push(label);
  log(`${ok ? "PASS" : "FAIL"} ${label}${extra ? " — " + extra : ""}`);
};

const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  defaultViewport: { width: 1300, height: 900 },
});
const errors = [];

export async function newPlayer(label) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  // test rounds go to clueBankTest, not the real clue bank (TEST_KEY in src/app/types.ts)
  await page.evaluateOnNewDocument(() => localStorage.setItem("glyph_test", "1"));
  page.on("pageerror", (e) => errors.push(`${label} pageerror: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && errors.push(`${label} console: ${m.text()}`));
  return page;
}

export const clickText = async (page, text, sel = "button") => {
  const h = await page.waitForFunction(
    (sel, text) =>
      [...document.querySelectorAll(sel)].find((b) => b.textContent.trim().includes(text) && !b.disabled),
    { timeout: 15000 },
    sel,
    text
  );
  await h.asElement().click();
};
export const hasText = (page, text) => page.evaluate((t) => document.body.innerText.includes(t), text);
export const waitText = (page, text) =>
  page.waitForFunction((t) => document.body.innerText.includes(t), { timeout: 15000 }, text);

export const rect = (page, sel) =>
  page.$eval(sel, (el) => {
    const r = el.getBoundingClientRect();
    return { l: r.left, t: r.top, r: r.right, b: r.bottom, cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width };
  });
// the map's zoom, measured from a tile (tiles are 56 map units wide)
export const scaleOf = async (page) => (await rect(page, '[data-glyph="sun"]')).w / 56;
export const worldTransform = (page) =>
  page.$eval('[data-glyph="sun"]', (el) => el.parentElement.style.transform);

export async function mouseDrag(page, from, to, steps = 18) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps);
    await sleep(8);
  }
  await page.mouse.up();
  await sleep(700);
}

// markers on the map (map-unit positions) and the pictures in the spotlight
export const guesserState = (page) =>
  page.evaluate(() => ({
    pieces: [...document.querySelectorAll("[data-piece]")].map((el) => ({
      id: el.dataset.piece,
      left: parseFloat(el.style.left),
      top: parseFloat(el.style.top),
    })),
    marked: [...document.querySelectorAll("[data-marked]")].map((el) => el.dataset.marked),
  }));
export const piecesInDOM = (page) =>
  page.evaluate(() => [...document.querySelectorAll("[data-piece]")].map((el) => el.dataset.piece));

// ana hosts, ben joins, ana starts. Returns before the clue giver picks a clue.
export async function startGame({ clipboard = false } = {}) {
  const A = await newPlayer("ana");
  const B = await newPlayer("ben");
  if (clipboard) {
    await A.browserContext().overridePermissions(URL, ["clipboard-read", "clipboard-write", "clipboard-sanitized-write"]);
  }
  await A.goto(URL);
  await A.waitForSelector('input[placeholder="nickname"]');
  await A.type('input[placeholder="nickname"]', "ana");
  await clickText(A, "host a game");
  await A.waitForFunction(() => location.pathname.startsWith("/room/"), { timeout: 15000 });
  const code = (await A.evaluate(() => location.pathname)).split("/").pop();
  await B.goto(URL);
  await B.waitForSelector('input[placeholder="nickname"]');
  await B.type('input[placeholder="nickname"]', "ben");
  await B.type('input[placeholder="ABCD"]', code);
  await clickText(B, "join");
  await waitText(A, "ben");
  await clickText(A, "start game");
  await Promise.all([waitText(A, "round 1"), waitText(B, "round 1")]);
  await sleep(1500);
  const aGives = await hasText(A, "you're giving clues");
  const [G, Q, gName, qName] = aGives ? [A, B, "ana", "ben"] : [B, A, "ben", "ana"];
  log("room", code, "| clue giver:", gName);
  return { code, A, B, G, Q, gName, qName };
}

export async function pickEasyClue(G, Q) {
  // the options appear once the clue giver's client has dealt them
  await G.waitForFunction(
    () => [...document.querySelectorAll("button")].some((x) => x.textContent.startsWith("easy")),
    { timeout: 15000 }
  );
  await G.evaluate(() =>
    [...document.querySelectorAll("button")].find((x) => x.textContent.startsWith("easy")).click()
  );
  await waitText(Q, "is giving clues");
  await sleep(800);
}

// reads the database directly, signed in as one more anonymous user
let db = null;
export async function readDb(path) {
  if (!db) {
    const [{ initializeApp }, { getAuth, signInAnonymously }, { getDatabase }] = await Promise.all([
      import("firebase/app"),
      import("firebase/auth"),
      import("firebase/database"),
    ]);
    const src = fs.readFileSync(new globalThis.URL("../src/app/firebase.ts", import.meta.url), "utf8");
    const config = Function(`return ${src.match(/const firebaseConfig = (\{[\s\S]*?\});/)[1]}`)();
    const app = initializeApp(config, "e2e-reader");
    await signInAnonymously(getAuth(app));
    db = getDatabase(app);
  }
  const { get, ref } = await import("firebase/database");
  return (await get(ref(db, path))).val();
}

// the key a clue is saved under (clueKey in src/app/utils/utils.ts)
export const clueKey = (text) => text.toLowerCase().replace(/[.#$[\]/\s']+/g, "-");

// runs a test body, then reports and exits non-zero if anything failed
export async function run(body) {
  try {
    await body();
  } catch (e) {
    failures.push(`crashed: ${e.message}`);
    console.log("CRASHED:", e.message);
  } finally {
    console.log("console errors:", errors.length ? "\n  " + errors.join("\n  ") : "none");
    console.log(failures.length ? `\n${failures.length} FAILED` : "\nall passed");
    await browser.close();
    process.exit(failures.length || errors.length ? 1 : 0);
  }
}
