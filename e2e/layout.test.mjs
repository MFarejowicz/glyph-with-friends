// Game screen layout: spotlight, guess panel, scores drawer, phone sheet, invite link,
// late joiners and the round-over card.
import {
  check,
  clickText,
  hasText,
  mouseDrag,
  newPlayer,
  OUT,
  pickEasyClue,
  rect,
  run,
  sleep,
  startGame,
  URL,
  waitText,
} from "./lib.mjs";

await run(async () => {
  const { code, A, G, Q, qName } = await startGame({ clipboard: true });

  // phone-sized players while the clue is being picked: no gap under the sheet
  await Q.setViewport({ width: 392, height: 770, isMobile: true, hasTouch: true });
  await G.setViewport({ width: 392, height: 770, isMobile: true, hasTouch: true });
  await sleep(700);
  const pickPhone = await Q.evaluate(() => {
    const d = document.querySelector("aside").getBoundingClientRect();
    return { bottom: d.bottom, vh: innerHeight, page: document.documentElement.scrollHeight, sheet: Math.round(d.height) };
  });
  check("phone, picking phase: guess sheet reaches the bottom of the screen", Math.abs(pickPhone.bottom - pickPhone.vh) < 1.5, JSON.stringify(pickPhone));
  await Q.screenshot({ path: `${OUT}/v2-picking-phone.png` });
  // opening the scores drawer slides over the page; it mustn't shrink the map
  const mapH = () => Q.$eval("[data-glyph]", (el) => el.parentElement.parentElement.getBoundingClientRect().height);
  const mapBefore = await mapH();
  await Q.click('button[title="show scores"]');
  await sleep(700);
  const mapOpen = await mapH();
  const sheetBottom = await Q.$eval("aside", (el) => el.getBoundingClientRect().bottom);
  await Q.screenshot({ path: `${OUT}/v2-picking-phone-scores.png` });
  await Q.click('button[title="hide scores"]');
  await sleep(700);
  const mapClosed = await mapH();
  check("phone, short page: opening scores doesn't change the map's height", Math.abs(mapOpen - mapBefore) < 1 && Math.abs(mapClosed - mapBefore) < 1, `${mapBefore} -> ${mapOpen} -> ${mapClosed}`);
  check("phone, short page: open sheet still reaches the bottom of the screen", Math.abs(sheetBottom - 770) < 1.5, `bottom ${sheetBottom}`);
  // the first marker fills the spotlight; that mustn't shrink the guesser's map either
  const mapPicking = await mapH();
  await pickEasyClue(G, Q);
  const dotTool = await rect(G, '[title$="main idea dots left"]');
  const group = await rect(G, '[data-glyph="group"]');
  await mouseDrag(G, { x: dotTool.cx, y: dotTool.cy }, { x: group.cx, y: group.cy });
  await Q.waitForSelector('[data-marked="group"]');
  await sleep(700);
  const mapMarked = await mapH();
  await Q.screenshot({ path: `${OUT}/v2-first-marker-phone.png` });
  check("phone, short page: the first marker in the spotlight doesn't change the map's height", Math.abs(mapMarked - mapPicking) < 1, `${mapPicking} -> ${mapMarked}`);
  // phones never scroll the page: the sheet keeps one height all round, and the map and the
  // spotlight take turns in what's left, switched with tabs
  const phonePage = (p) => p.evaluate(() => ({
    page: document.documentElement.scrollHeight,
    vh: innerHeight,
    sheet: Math.round(document.querySelector("aside").getBoundingClientRect().height),
  }));
  for (const [who, p] of [["clue giver", G], ["guesser", Q]]) {
    const pg = await phonePage(p);
    check(`phone, ${who}: the page fits the screen, no scrolling`, pg.page <= pg.vh, JSON.stringify(pg));
    check(`phone, ${who}: the sheet is as tall as when the clue was being picked`, pg.sheet === pickPhone.sheet, `${pickPhone.sheet} -> ${pg.sheet}`);
  }
  const tabs = (p) => p.evaluate(() => {
    const pane = document.querySelector('[class*="spotlightPane"]');
    return {
      labels: [...document.querySelectorAll('[role="tab"]')].map((t) => t.innerText.replace(/\n/g, " ")),
      selected: document.querySelector('[role="tab"][aria-selected="true"]')?.innerText.split("\n")[0],
      spotlightShown: getComputedStyle(pane).visibility === "visible",
      pane: pane.getBoundingClientRect().toJSON(),
      map: document.querySelector("[data-glyph]").parentElement.parentElement.getBoundingClientRect().toJSON(),
    };
  });
  const t0 = await tabs(Q);
  check("phone: map and spotlight tabs, map first, spotlight shows its count", t0.selected === "map" && !t0.spotlightShown && t0.labels[0] === "map" && t0.labels[1] === "spotlight 1", JSON.stringify(t0.labels));
  await Q.click('[role="tab"]:nth-child(2)');
  await sleep(400);
  const t1 = await tabs(Q);
  check("phone: the spotlight tab covers the map, which keeps its size", t1.spotlightShown && Math.abs(t1.pane.top - t1.map.top) < 1 && Math.abs(t1.pane.bottom - t1.map.bottom) < 1 && Math.abs(t1.map.height - t0.map.height) < 1, JSON.stringify({ pane: t1.pane, map: t1.map }));
  check("phone: the spotlight tab shows the marked picture", await Q.$eval('[data-marked="group"]', (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest("[data-marked]") === el; }));
  await Q.screenshot({ path: `${OUT}/v2-spotlight-tab-phone.png` });
  await Q.click('[role="tab"]:nth-child(1)');
  await sleep(400);
  check("phone: back to the map tab", !(await tabs(Q)).spotlightShown);
  await G.screenshot({ path: `${OUT}/v2-giver-phone-first-marker.png` });
  await Q.setViewport({ width: 1300, height: 900 });
  await G.setViewport({ width: 1300, height: 900 });
  await sleep(700);

  // room code copies the invite link
  await A.click(`button[title="copy invite link"]`);
  await sleep(200);
  const clip = await A.evaluate(() => navigator.clipboard.readText()).catch((e) => "ERR " + e.message);
  check("tapping the room code copies the room link", clip === `${URL}/room/${code}`, clip);
  check("room code shows 'copied!'", await hasText(A, "copied!"));

  // the toolbox doesn't cover any picture in the starting or fitted view
  const covered = () => G.evaluate(() => {
    const box = document.querySelector('[title="clear every marker"]').closest('[class*="toolbox"]').getBoundingClientRect();
    return [...document.querySelectorAll("[data-glyph]")].filter((t) => {
      const r = t.getBoundingClientRect();
      return r.bottom > box.top && r.top < box.bottom && r.right > box.left && r.left < box.right;
    }).map((t) => t.dataset.glyph);
  });
  check("starting view: toolbox covers no pictures", (await covered()).length === 0, (await covered()).join(","));
  await G.click('[title="show the whole map"]');
  await sleep(500);
  check("whole-map view: toolbox covers no pictures", (await covered()).length === 0, (await covered()).join(","));

  // place on a top-row picture without panning, plus a few more
  const place = async (tool, glyph, dx = 0, dy = 0) => {
    const t = await rect(G, tool);
    const tile = await rect(G, `[data-glyph="${glyph}"]`);
    const s = tile.w / 56;
    await mouseDrag(G, { x: t.cx, y: t.cy }, { x: tile.cx + dx * s, y: tile.cy + dy * s });
  };
  await place('[title="main idea pin"]', "box");
  await place('[title$="main idea dots left"]', "fire", 12, 12);
  await place('[title$="main idea dots left"]', "sun", -14, -14);
  await place('[title="idea 1 pin"]', "water");
  await place('[title$="idea 1 dots left"]', "circle", 10, -12);
  const marked = await Q.$$eval("[data-marked]", (els) => els.map((e) => e.dataset.marked));
  check("top-row picture (box) can be marked straight from the fitted view", marked.includes("box"), marked.join(","));

  // spotlight
  const spot = await Q.evaluate(() => {
    const grid = document.querySelector("[data-marked]").parentElement;
    const items = [...grid.children];
    const tops = [...new Set(items.map((i) => Math.round(i.getBoundingClientRect().top)))];
    return {
      title: grid.parentElement.firstElementChild.textContent,
      text: items.map((i) => i.innerText.trim()).join(""),
      perRow: items.filter((i) => Math.round(i.getBoundingClientRect().top) === tops[0]).length,
      rows: tops.length,
      scrolls: grid.scrollWidth > grid.clientWidth,
    };
  });
  check("section is called spotlight", spot.title === "spotlight");
  check("no text under spotlight pictures (pin symbols aside)", spot.text.replace(/[★1-4]/g, "") === "", JSON.stringify(spot.text));
  check("spotlight doesn't scroll sideways", !spot.scrolls);
  check("idea summary box is gone", !(await Q.$('[class*="summary"]')));
  const look = await Q.$eval('[data-marked="fire"]', (el) => ({
    opacity: getComputedStyle(el.querySelector('span[style*="left"]')).opacity,
    fill: el.querySelector("svg").getBoundingClientRect().width / el.getBoundingClientRect().width,
  }));
  check("spotlight markers are see-through", Number(look.opacity) < 1, look.opacity);
  check("spotlight pictures fill ~90-95% of the box", look.fill >= 0.88 && look.fill <= 0.96, look.fill.toFixed(2));

  const fireItem = await rect(Q, '[data-marked="fire"]');
  await Q.mouse.click(fireItem.cx, fireItem.cy);
  await sleep(200);
  const tipText = await Q.$eval('[data-marked="fire"]', (el) => el.innerText.replace(/\n/g, " "));
  check("tapping a spotlight picture shows its meanings", tipText.includes("fire") && tipText.includes("cooking"), tipText);
  await Q.screenshot({ path: `${OUT}/v2-guesser-desktop.png` });
  await Q.mouse.click(5, 5);
  await sleep(200);
  check("tapping elsewhere closes it", (await Q.$eval('[data-marked="fire"]', (el) => el.innerText.trim())) === "");

  // guessing keeps focus in the input, so a phone keyboard stays up for the next guess
  await Q.type('input[placeholder="your guess..."]', "zero");
  await Q.click('form button[type="submit"]');
  await sleep(300);
  check("the guess input keeps focus after pressing guess", await Q.evaluate(() => document.activeElement?.tagName === "INPUT"));

  // guesses: newest first, under the input
  for (const g of ["one", "two", "three", "four", "five", "six"]) {
    await Q.type('input[placeholder="your guess..."]', g);
    await Q.keyboard.press("Enter");
    await sleep(150);
  }
  await sleep(600);
  const feed = await Q.evaluate(() => {
    const form = document.querySelector("form").getBoundingClientRect();
    const list = document.querySelector("ol");
    return { first: list.querySelector("li").innerText.replace(/\n/g, " "), listTop: list.getBoundingClientRect().top, formBottom: form.bottom };
  });
  check("guess list sits under the input", feed.listTop >= feed.formBottom, `${feed.listTop} vs ${feed.formBottom}`);
  check("newest guess is first and says 'you'", feed.first.startsWith("you") && feed.first.includes("six"), feed.first);
  const gFirst = await G.$eval("ol li", (li) => li.innerText.replace(/\n/g, " "));
  check("clue giver sees the guesser's name", gFirst.startsWith(qName), gFirst);

  // desktop: guesses fill the column, scores always showing at the bottom
  const scoresShown = (p) => p.evaluate(() => [...document.querySelectorAll("ul li")].some((li) => li.innerText.includes("(you)")));
  const column = await Q.evaluate(() => {
    const dock = document.querySelector("aside").getBoundingClientRect();
    const scores = document.querySelector("aside ul").getBoundingClientRect();
    return { dockH: dock.height, gapUnderScores: dock.bottom - scores.bottom, vh: innerHeight, handle: !!document.querySelector('button[title="show scores"]') };
  });
  check("desktop: guess panel fills the column", column.dockH > column.vh * 0.75, `${column.dockH.toFixed(0)} of ${column.vh}`);
  check("desktop: scores always showing, at the bottom", (await scoresShown(Q)) && column.gapUnderScores < 20, `gap under scores ${column.gapUnderScores.toFixed(0)}`);
  check("desktop: no scores drawer handle", !column.handle);
  const deskBoard = await Q.evaluate(() => ({
    tabs: !!document.querySelector('[role="tablist"]')?.getClientRects().length,
    spotlightBelowMap: document.querySelector("[data-marked]").getBoundingClientRect().top > document.querySelector("[data-glyph]").parentElement.parentElement.getBoundingClientRect().bottom,
  }));
  check("desktop: no tabs, the spotlight sits under the map", !deskBoard.tabs && deskBoard.spotlightBelowMap, JSON.stringify(deskBoard));

  // a late joiner, who first looks at the home screen: its text boxes show a text cursor and
  // tell password managers not to offer autofill (none of them is a login)
  const C = await newPlayer("cleo");
  const boxes = (p) => p.evaluate(() => [...document.querySelectorAll("input")].map((i) => ({ box: i.placeholder, cursor: getComputedStyle(i).cursor, ignored: i.hasAttribute("data-1p-ignore") && i.getAttribute("data-lpignore") === "true" })));
  await C.goto(URL);
  await C.waitForSelector('input[placeholder="nickname"]');
  const home = await boxes(C);
  check("home screen text boxes: text cursor, no password manager autofill", home.length === 2 && home.every((b) => b.cursor === "text" && b.ignored), JSON.stringify(home));
  await C.goto(`${URL}/room/${code}`);
  await C.waitForSelector('input[placeholder="your name"]');
  const prompt = await boxes(C);
  check("join prompt text box: text cursor, no password manager autofill", prompt.every((b) => b.cursor === "text" && b.ignored), JSON.stringify(prompt));
  await C.type('input[placeholder="your name"]', "cleo");
  await C.keyboard.press("Enter");
  await waitText(C, "is giving clues");
  await sleep(800);
  check("late joiner lands in the running round", (await C.$$("[data-marked]")).length === 6);
  await C.type('input[placeholder="your guess..."]', "late guess");
  await C.keyboard.press("Enter");
  await waitText(G, "late guess");
  check("late joiner can guess", true);

  // phone layout
  for (const p of [Q, G]) await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await sleep(800);

  // the map's info text shows until the map is first touched: reload the clue giver, and use the
  // late joiner (who hasn't touched the map), to check it stays clear of the zoom buttons
  await C.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await G.reload();
  await G.waitForSelector('[title="clear every marker"]', { timeout: 15000 });
  await sleep(1200);
  for (const [who, p] of [["clue giver", G], ["guesser", C]]) {
    const o = await p.evaluate(() => {
      const map = document.querySelector('[title="zoom in"]').parentElement.parentElement.getBoundingClientRect();
      const zoom = document.querySelector('[title="zoom in"]').parentElement.getBoundingClientRect();
      const capEl = document.querySelector('[class*="caption"]');
      if (!capEl) return null;
      const cap = capEl.getBoundingClientRect();
      return {
        lines: capEl.innerText.split("\n"),
        spans: Math.round(map.width - cap.width),
        coversZoom: cap.top <= zoom.top + 1 && cap.bottom >= zoom.bottom - 1 && cap.right >= zoom.right - 1,
        onTop: +getComputedStyle(capEl).zIndex > +getComputedStyle(document.querySelector('[title="zoom in"]').parentElement).zIndex,
      };
    });
    check(`phone, ${who}: the map's info text spans the map, over the zoom buttons, on two lines`, o && o.spans <= 20 && o.coversZoom && o.onTop && o.lines.length === 2 && o.lines[1] === "tap a glyph for suggested meanings.", JSON.stringify(o));
  }
  await G.screenshot({ path: `${OUT}/v2-giver-phone-caption.png` });
  // the zoom buttons are hidden under the text and can't be hit by accident: a tap where "+"
  // is only hides the text; after that "+" is back and zooms
  const sunW = () => C.$eval('[data-glyph="sun"]', (el) => el.getBoundingClientRect().width);
  const zoom0 = await sunW();
  const plus = await rect(C, '[title="zoom in"]');
  await C.touchscreen.tap(plus.cx, plus.cy);
  await sleep(600);
  const zoom1 = await sunW();
  check("phone: a tap on the info text hides it without zooming", Math.abs(zoom1 - zoom0) < 0.5 && !(await C.$('[class*="caption"]')), `${zoom0} -> ${zoom1}`);
  await C.touchscreen.tap(plus.cx, plus.cy);
  await sleep(600);
  check("phone: after that, + zooms in", (await sunW()) > zoom1 + 1);
  check("guess box: text cursor, no password manager autofill", (await boxes(C)).every((b) => b.cursor === "text" && b.ignored));

  // desktop: the info text is a 400px card, the zoom buttons stay visible, and + works first click
  await C.setViewport({ width: 1300, height: 900 });
  await C.reload();
  await C.waitForSelector('[class*="caption"]', { timeout: 15000 });
  await sleep(1000);
  const desk = await C.evaluate(() => {
    const cap = document.querySelector('[class*="caption"]').getBoundingClientRect();
    const zoom = document.querySelector('[title="zoom in"]').parentElement;
    return { width: Math.round(cap.width), zoomOpacity: getComputedStyle(zoom).opacity, overlap: cap.right > zoom.getBoundingClientRect().left };
  });
  check("desktop: the info text is 400px wide and leaves the zoom buttons visible", desk.width === 400 && desk.zoomOpacity === "1" && !desk.overlap, JSON.stringify(desk));
  const deskZoom0 = await sunW();
  await C.click('[title="zoom in"]');
  await sleep(600);
  check("desktop: + zooms on the first click", (await sunW()) > deskZoom0 + 1);
  await C.screenshot({ path: `${OUT}/v2-desktop-caption.png` });

  // one press on the eraser asks "clear all?" in full, without widening the toolbox off screen
  await G.click('[title="clear every marker"]');
  await sleep(300);
  const ask = await G.evaluate(() => {
    const el = document.querySelector('[class*="clearAsk"]');
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const box = el.closest('[class*="toolbox"]');
    return { text: el.textContent, left: Math.round(r.left), right: Math.round(r.right), vw: innerWidth, sw: el.scrollWidth, cw: el.clientWidth, toolboxOverflows: box.scrollWidth > box.clientWidth + 1 };
  });
  await G.screenshot({ path: `${OUT}/v2-giver-phone-clear.png` });
  check("phone: the eraser's 'clear all?' shows in full", ask && ask.left >= 0 && ask.right <= ask.vw && ask.sw <= ask.cw + 1 && !ask.toolboxOverflows, JSON.stringify(ask));
  await sleep(3300); // the question goes away by itself; markers stay
  check("phone: the eraser forgets its question and the markers stay", !(await hasText(G, "clear all?")) && (await G.$$("[data-marked]")).length > 0);
  await Q.evaluate(() => window.scrollTo(0, 0));
  await sleep(300);
  const dock = await Q.evaluate(() => {
    const d = document.querySelector("aside").getBoundingClientRect();
    const list = document.querySelector("ol");
    const grid = document.querySelector("[data-marked]").parentElement;
    const tops = [...grid.children].map((i) => Math.round(i.getBoundingClientRect().top));
    return { left: d.left, right: d.right, bottom: d.bottom, top: d.top, vh: innerHeight, listH: list.clientHeight, listScrolls: list.scrollHeight > list.clientHeight, perRow: tops.filter((t) => t === tops[0]).length, size: grid.children[0].offsetWidth, gridScrolls: grid.scrollWidth > grid.clientWidth };
  });
  check("phone: guess sheet stays pinned to the bottom of the screen", Math.abs(dock.bottom - dock.vh) < 2, `sheet ${dock.top.toFixed(0)}..${dock.bottom.toFixed(0)} of ${dock.vh}`);
  const headerH = await Q.$eval("header", (el) => el.getBoundingClientRect().height);
  check("phone: the top bar is a single line", headerH < 56, `header height ${headerH.toFixed(0)}`);
  check("phone: guess sheet spans the full screen width", dock.left <= 0.5 && dock.right >= 389.5, `${dock.left}..${dock.right}`);
  check("phone: the guess list is a fixed height, the rest scroll", dock.listH >= 124 && dock.listH <= 128 && dock.listScrolls, `list height ${dock.listH}`);
  check("phone: spotlight pictures are 4 to a row, big, with no sideways scroll", dock.perRow === 4 && dock.size >= 60 && !dock.gridScrolls, `${dock.perRow} per row, ${dock.size}px`);
  await Q.screenshot({ path: `${OUT}/v2-guesser-phone.png` });

  const cdp = await Q.createCDPSession();
  const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  check("phone: scores hidden in the drawer by default", !(await scoresShown(Q)));
  const h = await rect(Q, 'button[title="show scores"]');
  await touch("touchStart", [[h.cx, h.cy]]);
  for (let i = 1; i <= 6; i++) { await touch("touchMove", [[h.cx, h.cy - i * 8]]); await sleep(10); }
  await touch("touchEnd", []);
  await sleep(600);
  check("phone: swiping the handle up opens scores", await scoresShown(Q));
  // the drawer only clips while it animates; the list inside scrolls once there are many players
  const drawerScroll = await Q.evaluate(() => {
    const body = document.querySelector('aside [class*="drawerBody"]');
    return { drawer: getComputedStyle(body.parentElement).overflowY, list: getComputedStyle(body).overflowY, cap: getComputedStyle(body).maxHeight };
  });
  check("phone: the score list scrolls, not the animating drawer (no scrollbar flash)", drawerScroll.drawer === "hidden" && drawerScroll.list === "auto" && drawerScroll.cap !== "none", JSON.stringify(drawerScroll));
  // with lots of players, 6 rows fit and a 7th peeks in (copies of a row stand in for players)
  const crowd = await Q.evaluate(() => {
    const body = document.querySelector('aside [class*="drawerBody"]');
    const list = body.querySelector("li").parentElement;
    const added = [];
    for (let i = 0; i < 9; i++) added.push(list.appendChild(list.lastElementChild.cloneNode(true)));
    const box = body.getBoundingClientRect();
    const rows = [...list.children].map((li) => li.getBoundingClientRect());
    const full = rows.filter((r) => r.bottom <= box.bottom - 1).length;
    const peek = rows.find((r) => r.top < box.bottom && r.bottom > box.bottom);
    const result = { players: rows.length, full, peek: peek ? +((box.bottom - peek.top) / peek.height).toFixed(2) : 0, scrolls: body.scrollHeight > body.clientHeight };
    added.forEach((li) => li.remove());
    return result;
  });
  check("phone: with many players the scores show 6, a peek of the 7th, and scroll", crowd.full === 6 && crowd.peek > 0.3 && crowd.peek < 0.7 && crowd.scrolls, JSON.stringify(crowd));
  // record the sheet's top edge every frame while the drawer closes: it should glide to a stop,
  // not slide most of the way and then jump the last few pixels when the drawer is removed
  await Q.evaluate(() => {
    const tops = (window.__sheetTops = []);
    const step = () => {
      tops.push(document.querySelector("aside").getBoundingClientRect().top);
      if (tops.length < 90) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  const h2 = await rect(Q, 'button[title="hide scores"]');
  await Q.mouse.click(h2.cx, h2.cy);
  await sleep(1600);
  check("phone: tapping the handle closes them", !(await scoresShown(Q)));
  const closing = await Q.evaluate(() => {
    const t = window.__sheetTops;
    const steps = t.slice(1).map((v, i) => +(v - t[i]).toFixed(1)).filter((d) => Math.abs(d) > 0.05);
    return { travel: +(t.at(-1) - t[0]).toFixed(1), steps };
  });
  const lastStep = Math.abs(closing.steps.at(-1) ?? 0);
  const before = Math.abs(closing.steps.at(-2) ?? 0);
  check("phone: closing the drawer glides to a stop, with no jump at the end", closing.travel > 20 && lastStep <= Math.max(3, before), `travel ${closing.travel}px, last steps ${closing.steps.slice(-5).join(", ")}`);
  await Q.click('button[title="show scores"]');
  await sleep(600);
  await Q.screenshot({ path: `${OUT}/v2-guesser-phone-scores.png` });

  // the clue giver taps the handle: the click must not land on "give up and reveal" when the
  // sheet moves as the drawer opens
  const giveUps = [];
  const onDialog = (d) => { giveUps.push(d.message()); d.dismiss(); };
  G.on("dialog", onDialog);
  const gTouch = await G.createCDPSession();
  for (let i = 0; i < 3; i++) {
    const h3 = await rect(G, 'button[title$="scores"]');
    await gTouch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: h3.cx, y: h3.cy + 4, id: 0 }] });
    await gTouch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(800);
  }
  G.off("dialog", onDialog);
  check("clue giver: tapping the scores handle never hits 'give up and reveal'", giveUps.length === 0, `${giveUps.length} dialogs`);
  check("clue giver: three taps leave the scores open", await G.evaluate(() => !!document.querySelector('button[title="hide scores"]')));
  await G.click('button[title="hide scores"]');
  await sleep(500);
  await G.evaluate(() => window.scrollTo(0, 0));
  await G.screenshot({ path: `${OUT}/v2-giver-phone.png` });

  // when the round-over card pushes the page down, spotlight pictures move with their card
  // at once (no sliding): measure their place in the card two frames after the card shows
  await Q.evaluate(() => {
    const item = document.querySelector("[data-marked]");
    const card = item.parentElement.parentElement;
    const offset = () => item.getBoundingClientRect().top - card.getBoundingClientRect().top;
    window.__spotBefore = offset();
    const watch = new MutationObserver(() => {
      if (window.__spotAfter !== undefined || !document.body.innerText.includes("the clue was")) return;
      window.__spotAfter = null;
      requestAnimationFrame(() => requestAnimationFrame(() => (window.__spotAfter = offset())));
      watch.disconnect();
    });
    watch.observe(document.body, { childList: true, subtree: true, characterData: true });
  });

  // the win message
  await G.evaluate(() => {
    const li = [...document.querySelectorAll("ol li")].find((l) => l.innerText.includes("six"));
    [...li.querySelectorAll("button")].find((b) => b.title === "correct!").click();
  });
  await Promise.all([waitText(Q, "the clue was"), waitText(G, "the clue was")]);
  check("winner sees 'you got it!'", await hasText(Q, "you got it!"));
  // round over reads top to bottom: who got it, the clue, then next round
  const order = await G.evaluate(() => {
    const card = document.querySelector('[class*="reveal"]');
    const top = (match) => {
      const el = [...card.querySelectorAll("*")].find((e) => e.children.length === 0 && match(e.textContent));
      return el ? Math.round(el.getBoundingClientRect().top) : null;
    };
    return { gotIt: top((t) => t.includes("got it")), clueWas: top((t) => t === "the clue was"), next: top((t) => t === "next round") };
  });
  check("round over: who got it, then the clue, then next round, each on its own line", order.gotIt < order.clueWas && order.clueWas < order.next, JSON.stringify(order));
  await G.evaluate(() => window.scrollTo(0, 0));
  await G.screenshot({ path: `${OUT}/v2-reveal-giver-phone.png` });
  check("others see the winner's name", await hasText(G, `${qName} got it!`));
  await sleep(300);
  const shift = await Q.evaluate(() => ({ before: window.__spotBefore, after: window.__spotAfter }));
  check("spotlight pictures move with their card right away when the round ends", shift.after !== null && Math.abs(shift.after - shift.before) < 1, JSON.stringify(shift));
  const revealPage = await phonePage(Q);
  check("phone: the round-over card squeezes the board, the page still doesn't scroll", revealPage.page <= revealPage.vh, JSON.stringify(revealPage));
  await Q.screenshot({ path: `${OUT}/v2-reveal-phone.png` });

  // the next round, on phones: last round's guesses and spotlight pictures are cleared, and the
  // map takes the freed space right away. It used to measure while they were still on their way
  // out, then jump once the clue was picked.
  await C.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  for (const p of [Q, G, C]) {
    await p.waitForSelector('[role="tab"]', { timeout: 15000 });
    await p.click('[role="tab"]:nth-child(2)');
  }
  await clickText(G, "next round");
  await Promise.all([Q, G, C].map((p) => p.waitForFunction(() => /pick your clue|is picking a clue/.test(document.body.innerText), { timeout: 15000 })));
  await sleep(1200);
  const picker = (await hasText(Q, "pick your clue")) ? Q : C;
  const watchers = [Q, G, C].filter((p) => p !== picker);
  const mapNow = (p) => p.$eval("[data-glyph]", (el) => el.parentElement.parentElement.getBoundingClientRect().height);
  const choosing = await Promise.all(watchers.map(mapNow));
  check("next round: the new clue giver goes back to the map, others stay on the spotlight", !(await tabs(picker)).spotlightShown && (await Promise.all(watchers.map(tabs))).every((t) => t.spotlightShown));
  for (const p of watchers) await p.click('[role="tab"]:nth-child(1)');
  await watchers[0].screenshot({ path: `${OUT}/v2-next-round-phone.png` });
  await pickEasyClue(picker, watchers[0]);
  await sleep(1200);
  const cluing = await Promise.all(watchers.map(mapNow));
  check(
    "phone, next round: the map doesn't jump when the clue is picked",
    choosing.every((h, i) => Math.abs(h - cluing[i]) < 1),
    `while picking ${choosing.map(Math.round).join(", ")} -> after ${cluing.map(Math.round).join(", ")}`
  );

  // the clue giver marking guesses on a phone: new guesses mustn't move the buttons under a tap
  const giver = picker;
  const guesser = watchers[0];
  const guess = async (text) => {
    await guesser.type('input[placeholder="your guess..."]', text);
    await guesser.keyboard.press("Enter");
  };
  const giverSees = (text) => giver.evaluate((t) => [...document.querySelectorAll("aside ol li")].some((li) => li.innerText.includes(t)), text);
  for (const t of ["dog", "pack", "team", "crowd", "people", "village"]) {
    await guess(t);
    await sleep(200);
  }
  await giver.waitForFunction(() => document.body.innerText.includes("village"));
  await sleep(800);
  const marks = await giver.evaluate(() => {
    const list = document.querySelector("aside ol");
    const rows = [...list.children];
    const [a, b] = [...rows[0].querySelectorAll("button")].map((x) => x.getBoundingClientRect());
    const rowStep = rows[1].getBoundingClientRect().top - rows[0].getBoundingClientRect().top;
    return { rowGap: getComputedStyle(list).rowGap, height: a.height, gap: b.left - a.right, rowsShowing: +(list.clientHeight / rowStep).toFixed(2), listH: list.clientHeight };
  });
  check("clue giver: mark buttons are taller and spaced apart", marks.height >= 23 && marks.gap >= 8, JSON.stringify(marks));
  // the row at the bottom of the list is visibly cut in half, so it's clear the list scrolls
  // (a row missing only its bottom padding reads as a complete list)
  const peek = (p) => p.evaluate(() => {
    const list = document.querySelector("aside ol");
    const bottom = list.getBoundingClientRect().bottom;
    const rows = [...list.children].map((li) => li.getBoundingClientRect());
    const cut = rows.find((r) => r.bottom > bottom + 0.5);
    return { full: rows.filter((r) => r.bottom <= bottom + 0.5).length, cut: cut ? +((bottom - cut.top) / cut.height).toFixed(2) : 0 };
  });
  const peeks = { giver: await peek(giver), guesser: await peek(guesser) };
  check("phone: the list's last row shows about half, for both clue giver and guesser", Object.values(peeks).every((x) => x.cut >= 0.25 && x.cut <= 0.75), JSON.stringify(peeks));

  // touching the list holds new guesses back until the clue giver has left it alone for a moment
  const giverCdp = await giver.createCDPSession();
  const row = await giver.$eval("aside ol li", (li) => { const r = li.getBoundingClientRect(); return { x: r.left + 40, y: r.top + r.height / 2 }; });
  await giverCdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: row.x, y: row.y }] });
  await giverCdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await guess("held back");
  await guesser.waitForFunction(() => document.body.innerText.includes("held back"));
  await sleep(500);
  const heldWhileTouching = !(await giverSees("held back"));
  await sleep(1500);
  check("clue giver: a guess arriving just after they touch the list waits, then shows", heldWhileTouching && (await giverSees("held back")), `held: ${heldWhileTouching}`);

  // a mark tapped right as a new guess pushes the list down is ignored
  await guess("just landed");
  await giver.waitForFunction(() => document.querySelector("aside ol li")?.innerText.includes("just landed"));
  const flashes = (p) => p.evaluate(() => {
    const li = document.querySelector("aside ol li");
    return getComputedStyle(li).animationName !== "none";
  });
  await giver.screenshot({ path: `${OUT}/v2-giver-new-guess-flash.png` });
  const flashFor = { giver: await flashes(giver), guesser: await flashes(guesser) };
  const tapMark = () => giver.evaluate(() => {
    const li = [...document.querySelectorAll("aside ol li")].find((l) => l.innerText.includes("dog"));
    [...li.querySelectorAll("button")].find((b) => b.title === "way off").click();
  });
  const dogMarked = () => giver.evaluate(() => [...document.querySelectorAll("aside ol li")].find((l) => l.innerText.includes("dog")).querySelector('button[title="way off"]').className.includes("active"));
  await tapMark();
  await sleep(500);
  const ignored = !(await dogMarked());
  await sleep(300); // past the 600ms after the list moved
  await tapMark();
  await sleep(500);
  check("clue giver: a mark tapped as a new guess lands is ignored, the next tap works", ignored && (await dogMarked()), `ignored: ${ignored}`);
  await giver.screenshot({ path: `${OUT}/v2-giver-marking-phone.png` });
  check("a new guess flashes for the clue giver only", flashFor.giver && !flashFor.guesser, JSON.stringify(flashFor));
});
