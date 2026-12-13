// Tap-a-picture tooltips: opening, closing, following the map, staying on screen.
import {
  check,
  mouseDrag,
  OUT,
  pickEasyClue,
  rect,
  run,
  sleep,
  startGame,
} from "./lib.mjs";

await run(async () => {
  const { G, Q } = await startGame();
  await pickEasyClue(G, Q);

  const tipBox = (page) => page.evaluate(() => {
    const el = document.querySelector("[data-tooltip]");
    if (!el || el.style.visibility === "hidden") return null;
    const r = el.getBoundingClientRect();
    return { l: r.left, t: r.top, r: r.right, b: r.bottom, cx: r.left + r.width / 2, h: r.height, text: [...el.children].map((c) => c.textContent) };
  });
  const near = (a, b, tol = 1.5) => Math.abs(a - b) <= tol;

  await Q.click('[title="show the whole map"]');
  await sleep(400);
  // fire sits mid-map, away from the top edge
  let fire = await rect(Q, '[data-glyph="fire"]');
  await Q.mouse.click(fire.cx, fire.cy);
  await sleep(250);
  let tip = await tipBox(Q);
  check("tapping fire opens its meanings", tip && tip.text.join("|") === "fire|burn|cooking", JSON.stringify(tip?.text));
  check("tooltip sits just above the picture, centered", tip && near(tip.b, fire.t - 8) && near(tip.cx, fire.cx), tip && `tip bottom ${tip.b.toFixed(1)} vs tile top ${fire.t.toFixed(1)}`);
  const h0 = tip.h;

  await Q.screenshot({ path: `${OUT}/tooltip-guesser.png` });

  // zoom in around fire; tooltip stays the same size and stuck to the tile
  await Q.mouse.move(fire.cx, fire.cy);
  await Q.mouse.wheel({ deltaY: -400 });
  await sleep(250);
  fire = await rect(Q, '[data-glyph="fire"]');
  tip = await tipBox(Q);
  check("tooltip keeps its size when zooming", tip && near(tip.h, h0, 0.6), `${h0.toFixed(1)} -> ${tip?.h.toFixed(1)}`);
  check("tooltip stays on the picture when zooming", tip && near(tip.b, fire.t - 8) && near(tip.cx, fire.cx));

  // dragging the map closes it
  const vp = await Q.$eval('[data-glyph="sun"]', (el) => { const r = el.parentElement.parentElement.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const toward = { x: (vp.x - fire.cx) / 2, y: (vp.y - fire.cy) / 2 };
  await mouseDrag(Q, { x: vp.x - 30, y: vp.y - 30 }, { x: vp.x - 30 + toward.x, y: vp.y - 30 + toward.y }, 8);
  check("dragging the map closes the tooltip", !(await tipBox(Q)));
  await sleep(1200); // let the fling settle before aiming at pictures again
  fire = await rect(Q, '[data-glyph="fire"]');

  // tap opens, tapping the same picture closes, tapping another switches, empty map closes
  await Q.mouse.click(fire.cx, fire.cy);
  await sleep(200);
  check("tapping a picture after panning opens it again", (await tipBox(Q))?.text[0] === "fire");
  await Q.mouse.click(fire.cx, fire.cy);
  await sleep(200);
  check("tapping the same picture closes it", !(await tipBox(Q)));
  // moon shares fire's row on the board, so it's in view too
  const water = await rect(Q, '[data-glyph="moon"]');
  await Q.mouse.click(fire.cx, fire.cy);
  await sleep(150);
  await Q.mouse.click(water.cx, water.cy);
  await sleep(200);
  tip = await tipBox(Q);
  check("tapping another picture switches to it", tip?.text[0] === "night", JSON.stringify(tip?.text));
  await Q.mouse.click(water.r + 3, water.b + 3); // the gap between tiles
  await sleep(200);
  check("tapping empty map closes it", !(await tipBox(Q)));

  // the top row opens above the map now, drawn over the page rather than clipped by the map
  await Q.click('[title="show the whole map"]');
  await sleep(400);
  const red = await rect(Q, '[data-glyph="box"]');
  await Q.mouse.click(red.cx, red.cy);
  await sleep(200);
  tip = await tipBox(Q);
  const mapTop = await Q.$eval('[data-glyph="box"]', (el) => el.parentElement.parentElement.getBoundingClientRect().top);
  check("top-row tooltip sits above the picture, poking out over the map's edge", tip && near(tip.b, red.t - 8) && tip.t < mapTop, tip && `tip ${tip.t.toFixed(0)}..${tip.b.toFixed(0)}, map top ${mapTop.toFixed(0)}`);

  // a picture at the far right of the window: tooltip stays inside the window
  const rightmost = await Q.evaluate(() => {
    const vp = document.querySelector("[data-glyph]").parentElement.parentElement.getBoundingClientRect();
    const tiles = [...document.querySelectorAll("[data-glyph]")].map((t) => ({ id: t.dataset.glyph, r: t.getBoundingClientRect() }))
      .filter(({ r }) => r.right < vp.right && r.bottom < vp.bottom - 60 && r.top > vp.top);
    tiles.sort((a, b) => b.r.right - a.r.right);
    return tiles[0].id;
  });
  // widen the window's effective right edge: drag the map so that tile sits at the window's right side
  const rt = await rect(Q, `[data-glyph="${rightmost}"]`);
  const winW = await Q.evaluate(() => innerWidth);
  await Q.mouse.click(rt.cx, rt.cy);
  await sleep(200);
  tip = await tipBox(Q);
  check("tooltip near the right edge stays inside the window", tip && tip.r <= winW - 7.5 && tip.l >= 7.5, tip && `${rightmost}: ${tip.l.toFixed(0)}..${tip.r.toFixed(0)} of ${winW}`);
  // zoom in far from that picture until it leaves the view: the tooltip closes for good
  // (zooming alone doesn't close it; leaving the view does)
  const zoomAt = await Q.$eval('[data-glyph="box"]', (el) => { const r = el.parentElement.parentElement.getBoundingClientRect(); return { x: r.left + 40, y: r.top + r.height / 2 }; });
  // a small zoom centered on the picture keeps it in view, so the tooltip stays
  const open = await rect(Q, `[data-glyph="${rightmost}"]`);
  await Q.mouse.move(open.cx, open.cy);
  await Q.mouse.wheel({ deltaY: -120 });
  await sleep(250);
  check("a small zoom keeps the tooltip open", !!(await tipBox(Q)));
  await Q.mouse.move(zoomAt.x, zoomAt.y);
  await Q.mouse.wheel({ deltaY: -1200 });
  await sleep(400);
  check("tooltip closes once zooming pushes its picture out of view", !(await tipBox(Q)));
  await Q.click('[title="show the whole map"]');
  await sleep(500);
  check("…and stays closed when the picture is back in view", !(await tipBox(Q)));
  check("…and the picture is no longer highlighted", !(await Q.$eval(`[data-glyph="${rightmost}"]`, (el) => el.className.includes("inspected"))));
  await Q.mouse.click(5, 300);
  await sleep(200);

  // clue giver: tapping works, but dragging a token onto a picture doesn't open anything
  await G.click('[title="show the whole map"]');
  await sleep(400);
  const gSun = await rect(G, '[data-glyph="sun"]');
  const pin = await rect(G, '[title="main idea pin"]');
  await mouseDrag(G, { x: pin.cx, y: pin.cy }, { x: gSun.cx, y: gSun.cy });
  check("dropping a token on a picture doesn't open a tooltip", !(await tipBox(G)));
  const pinID = (await G.$$eval("[data-piece]", (els) => els.map((e) => e.dataset.piece)))[0];
  const placed = await rect(G, `[data-piece="${pinID}"]`);
  await G.mouse.click(placed.cx, placed.cy); // pressing a placed token picks it up, so no tooltip
  await sleep(200);
  check("pressing a placed token doesn't open a tooltip", !(await tipBox(G)));
  const gMoon = await rect(G, '[data-glyph="moon"]');
  await G.mouse.click(gMoon.cx, gMoon.cy);
  await sleep(200);
  tip = await tipBox(G);
  check("clue giver can tap a picture for its meanings", tip?.text[0] === "night", JSON.stringify(tip?.text));
  await G.screenshot({ path: `${OUT}/tooltip-giver.png` });

  // phone tap
  await Q.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await sleep(600);
  const cdp = await Q.createCDPSession();
  await Q.click('[title="show the whole map"]');
  await sleep(500);
  const heart = await rect(Q, '[data-glyph="sun"]');
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: heart.cx, y: heart.cy, id: 0 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(250);
  tip = await tipBox(Q);
  check("tapping with a finger opens it on a phone", tip?.text[0] === "hot", JSON.stringify(tip?.text));
  check("tooltip fits on the phone screen", tip && tip.l >= 0 && tip.r <= 390, tip && `${tip.l.toFixed(0)}..${tip.r.toFixed(0)}`);
  // the picture closest to the phone's right edge
  const edgeTile = await Q.evaluate(() => {
    const vp = document.querySelector("[data-glyph]").parentElement.parentElement.getBoundingClientRect();
    const tiles = [...document.querySelectorAll("[data-glyph]")].map((t) => ({ id: t.dataset.glyph, r: t.getBoundingClientRect() }))
      .filter(({ r }) => r.left > vp.left && r.right < vp.right && r.top > vp.top + 40 && r.bottom < vp.bottom - 60);
    tiles.sort((a, b) => b.r.right - a.r.right);
    return { id: tiles[0].id, right: tiles[0].r.right, cx: tiles[0].r.left + tiles[0].r.width / 2, cy: tiles[0].r.top + tiles[0].r.height / 2 };
  });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: edgeTile.cx, y: edgeTile.cy, id: 0 }] });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(250);
  tip = await tipBox(Q);
  check("phone: tooltip for the right-most picture shifts left to stay on screen", tip && tip.r <= 382.5 && tip.cx < edgeTile.cx - 2, tip && `${edgeTile.id} (tile right ${edgeTile.right.toFixed(0)}): tip ${tip.l.toFixed(0)}..${tip.r.toFixed(0)}`);
  await Q.screenshot({ path: `${OUT}/tooltip-phone.png` });
});
