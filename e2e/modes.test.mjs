// Casual and competitive modes: the lobby toggle, exact matches marked correct automatically,
// competitive timers, scores, hidden answers, and rounds ending early or on time (even when the
// clue giver leaves), and which rounds get saved to the clue bank. Takes about 4 minutes: two
// rounds wait out a 1 minute timer.
import { check, clickText, clueKey, hasText, log, mouseDrag, newPlayer, OUT, readDb, rect, run, sleep, URL, waitText } from "./lib.mjs";

await run(async () => {
  // a long name, to check the top bar shortens it
  const names = ["ana", "ben", "cleopatra rocks!"];
  const pages = [];
  for (const name of names) {
    const page = await newPlayer(name);
    page.on("dialog", (d) => d.accept()); // "end game" asks first
    pages.push(page);
  }
  const [A, ...rest] = pages;
  await A.goto(URL);
  await A.waitForSelector('input[placeholder="nickname"]');
  await A.type('input[placeholder="nickname"]', "ana");
  await clickText(A, "host a game");
  await A.waitForFunction(() => location.pathname.startsWith("/room/"), { timeout: 15000 });
  const code = (await A.evaluate(() => location.pathname)).split("/").pop();
  for (const [i, page] of rest.entries()) {
    await page.goto(`${URL}/room/${code}`);
    await page.waitForSelector('input[placeholder="your name"]');
    await page.type('input[placeholder="your name"]', names[i + 1]);
    await page.keyboard.press("Enter");
    await waitText(A, names[i + 1]);
  }
  log("room", code);

  // ---------- lobby ----------
  // the host has a toggle; everyone else just reads "mode: casual"
  const modeOf = (p) => p.evaluate(() =>
    document.querySelector('[role="radio"][aria-checked="true"]')?.textContent ??
    document.querySelector("h2[data-mode]")?.textContent.replace("mode: ", ""));
  await sleep(500);
  check("lobby: casual by default", (await Promise.all(pages.map(modeOf))).every((m) => m === "casual"));
  const guestToggles = await Promise.all(pages.slice(1).map((p) => p.$$eval('[role="radio"]', (els) => els.length)));
  check("lobby: only the host has the mode toggle", guestToggles.every((n) => n === 0), guestToggles.join(", "));
  check("lobby: the rules are a list", await pages[1].evaluate(() => [...document.querySelectorAll("ul.dashes li")].map((li) => li.textContent).join(" | ") === "no round time limit | first correct guess scores, and ends the round"));

  // ---------- casual: an exact match wins the round ----------
  const findGiver = async () => {
    await Promise.all(pages.map((p) => p.waitForFunction(() => /pick your clue|is picking a clue/.test(document.body.innerText), { timeout: 15000 })));
    await sleep(1200);
    const flags = await Promise.all(pages.map((p) => p.evaluate(() => document.body.innerText.includes("you're giving clues"))));
    const g = flags.indexOf(true);
    const G = pages[g];
    const guessers = pages.filter((p) => p !== G);
    await G.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent.startsWith("easy")), { timeout: 15000 });
    await G.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.startsWith("easy")).click());
    await Promise.all(guessers.map((p) => waitText(p, "is giving clues")));
    await G.waitForFunction(() => document.querySelector('strong[class*="clue"]')?.textContent.trim().length > 0 && !document.querySelector('strong[class*="clue"]').textContent.includes("..."));
    const clue = await G.evaluate(() => document.querySelector('strong[class*="clue"]').textContent.trim());
    log("clue giver:", names[g], "| clue:", clue);
    if (names[g].length > 10) {
      const statuses = await Promise.all(guessers.map((p) => p.$eval('header [class*="status"]', (el) => el.innerText)));
      const cut = names[g].slice(0, 10).trimEnd() + "... is giving clues";
      check("top bar: a long clue giver name is cut to 10 characters and '...'", statuses.every((t) => t.startsWith(cut)), JSON.stringify(statuses));
    }
    return { G, gName: names[g], guessers, qNames: guessers.map((p) => names[pages.indexOf(p)]), clue };
  };
  const guess = async (p, text) => {
    await p.type('input[placeholder="your guess..."]', text);
    await p.keyboard.press("Enter");
  };
  // the clue giver drags a pin onto a picture
  const place = async (G, tool, glyph) => {
    await G.click('[title="show the whole map"]');
    await sleep(400);
    const from = await rect(G, `[title="${tool}"]`);
    const to = await rect(G, `[data-glyph="${glyph}"]`);
    await mouseDrag(G, { x: from.cx, y: from.cy }, { x: to.cx, y: to.cy });
    await sleep(300);
  };
  // the round this room saved for a clue, waiting a moment for the clue giver's device to write it
  const savedRound = async (clue, wait = 5000) => {
    for (let t = 0; t < wait; t += 500) {
      const records = (await readDb(`clueBankTest/${clueKey(clue)}`)) ?? {};
      const mine = Object.entries(records).filter(([id]) => id.startsWith(`${code}-`));
      if (mine.length) return mine.length === 1 ? mine[0][1] : { duplicates: mine.length };
      await sleep(500);
    }
    return null;
  };
  const scoreOf = (p, name) =>
    p.evaluate((name) => {
      const li = [...document.querySelectorAll("aside ul li")].find((l) => l.innerText.startsWith(name));
      return li ? Number(li.lastElementChild.textContent) : null;
    }, name);

  await clickText(A, "start game");
  let r = await findGiver();
  const shouty = "  " + r.clue.toUpperCase().split(" ").join("   ") + "! ";
  await place(r.G, "main idea pin", "fire");
  await place(r.G, "idea 1 pin", "sun");
  await guess(r.guessers[0], shouty);
  await Promise.all(pages.map((p) => waitText(p, "the clue was")));
  check("casual: a guess matching the clue (any case, spacing, punctuation) wins the round", await hasText(r.guessers[0], "you got it! +1"), JSON.stringify(shouty));
  check("casual: the winner gets 1 point", (await scoreOf(A, r.qNames[0])) === 1);

  // the clue bank: the won round is saved, with its markers relative to their pictures
  const casualSaved = await savedRound(r.clue);
  const marks = casualSaved?.marks ?? [];
  check("clue bank: a casual round someone won is saved", casualSaved?.v === 1 && casualSaved.clue === r.clue && casualSaved.mode === "CASUAL" && casualSaved.difficulty === "EASY" && casualSaved.set === "classic", JSON.stringify(casualSaved));
  check("clue bank: with its markers in placing order, on their pictures",
    marks.length === 2 &&
      marks[0].glyph === "fire" && marks[0].group === 0 && marks[0].kind === "PIN" && marks[0].order === 0 &&
      marks[1].glyph === "sun" && marks[1].group === 1 && marks[1].order === 1 &&
      marks.every((m) => Math.abs(m.x - 0.5) < 0.15 && Math.abs(m.y - 0.5) < 0.15),
    JSON.stringify(marks));
  check("clue bank: and how it went", casualSaved?.solvers === 1 && casualSaved.guesses === 1 && casualSaved.guessesBefore === 0 && casualSaved.guessers === 2 && casualSaved.weak === false && casualSaved.solveMs > 0, JSON.stringify(casualSaved));
  check("clue bank: nothing about who played", !/ana|ben|cleopatra/.test(JSON.stringify(casualSaved ?? {})));

  // back to the lobby, switch to competitive
  await clickText(A, "end game");
  await waitText(A, "start a new game");
  await A.click('[role="radio"]:nth-child(2)');
  await Promise.all(pages.map((p) => p.waitForFunction(() =>
    (document.querySelector('[role="radio"][aria-checked="true"]')?.textContent ?? document.querySelector("h2[data-mode]")?.textContent)?.endsWith("competitive"), { timeout: 10000 })));
  check("lobby: the host switches to competitive, and everyone sees it", true);
  check("lobby: competitive explains its rules", await hasText(pages[1], "3 minute rounds") && await hasText(pages[1], "recommended players: 3+"));
  await A.screenshot({ path: `${OUT}/modes-lobby-competitive.png` });

  // ---------- competitive ----------
  await clickText(A, "start a new game");
  r = await findGiver();
  const { G, guessers, qNames, clue } = r;
  const [Q1, Q2] = guessers;
  const timerOf = (p) =>
    p.evaluate(() => {
      const t = document.querySelector('[title="time left this round"]')?.textContent;
      if (!t) return null;
      const [m, s] = t.split(":").map(Number);
      return m * 60 + s;
    });
  await sleep(800);
  const timers = await Promise.all(pages.map(timerOf));
  check("competitive: everyone sees the 3 minute timer", timers.every((t) => t !== null && t <= 180 && t >= 170), timers.join(", "));

  // a near miss is hidden from the other guesser
  const norm = clue.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  if (norm.length >= 4) {
    const near = clue + clue.slice(-1);
    await guess(Q1, near);
    await sleep(1500);
    const rows = (p) => p.evaluate(() => [...document.querySelectorAll("aside ol li")].map((li) => li.innerText.replace(/\n/g, " ")));
    const q2Rows = await rows(Q2);
    check("competitive: other guessers can't read a nearly correct guess", q2Rows.some((t) => t.includes("is very close")) && !q2Rows.some((t) => t.includes(near)), JSON.stringify(q2Rows));
    check("competitive: the guesser and the clue giver still can", (await rows(Q1)).some((t) => t.includes(near)) && (await rows(G)).some((t) => t.includes(near)));
  } else {
    log("clue too short for a near miss; skipped");
  }

  await place(G, "main idea pin", "fire");

  // the first exact match: points, a timer drop, and a hidden answer
  await guess(Q1, clue.toLowerCase());
  await Q1.waitForFunction(() => document.querySelector("aside input")?.placeholder.startsWith("you got it!"), { timeout: 10000 });
  const placeholder = await Q1.$eval("aside input", (i) => i.placeholder);
  const q1Points = Number(placeholder.match(/\+(\d+)/)?.[1]);
  check("competitive: an exact match scores right away, near the easy max of 100", q1Points >= 80 && q1Points <= 100, placeholder);
  check("competitive: once you have it, you can't guess again", await Q1.$eval("aside input", (i) => i.disabled));
  await sleep(1200);
  const dropped = await Promise.all(pages.map(timerOf));
  check("competitive: the first correct guess drops the timer to a minute", dropped.every((t) => t !== null && t <= 60 && t >= 50), dropped.join(", "));
  const q2List = await Q2.$eval("aside ol", (ol) => ol.innerText);
  check("competitive: other guessers see 'got it!' but not the answer", q2List.includes("got it!") && !q2List.toLowerCase().includes(clue.toLowerCase()), JSON.stringify(q2List));
  check("competitive: the clue giver scores too", (await scoreOf(G, r.gName)) > 0, String(await scoreOf(G, r.gName)));
  await Q2.screenshot({ path: `${OUT}/modes-hidden-answer.png` });
  await G.screenshot({ path: `${OUT}/modes-giver-scored.png` });

  // everyone has it: the round ends early
  await guess(Q2, clue);
  await Promise.all(pages.map((p) => waitText(p, "the clue was")));
  const card = await G.$eval('[class*="reveal"]', (el) => el.innerText.replace(/\n/g, " "));
  check("competitive: the round ends once every guesser has it", card.includes(`${qNames[0]} and ${qNames[1]} got it!`), card);
  check("competitive: the round-over card shows everyone's points", /\+\d+ for the clues/.test(card) && card.includes(`${qNames[0]} +${q1Points}`), card);
  check("competitive: the winner sees their points", await hasText(Q1, `you got it! +${q1Points}`));
  await G.screenshot({ path: `${OUT}/modes-round-over.png` });
  const compSaved = await savedRound(clue);
  check("clue bank: a competitive round is saved when it ends", compSaved?.mode === "COMPETITIVE" && compSaved.solvers === 2 && compSaved.marks?.length === 1 && compSaved.guesses >= 2, JSON.stringify(compSaved));

  // ---------- competitive: the timer runs out ----------
  await clickText(G, "next round");
  r = await findGiver();
  await guess(r.guessers[0], r.clue);
  await r.guessers[0].waitForFunction(() => document.querySelector("aside input")?.placeholder.startsWith("you got it!"), { timeout: 10000 });
  const started = Date.now();
  // placed after someone got it: saved too, since competitive saves when the round ends
  await place(r.G, "main idea pin", "fire");
  await Promise.all(pages.map((p) => p.waitForFunction(() => document.body.innerText.includes("the clue was"), { timeout: 75000 })));
  const took = (Date.now() - started) / 1000;
  check("competitive: with someone still guessing, the round ends when the minute runs out", took >= 50 && took <= 70, `${took.toFixed(0)}s`);
  check("competitive: the one who got it is on the card", await hasText(r.G, `${r.qNames[0]} got it!`));
  const timedSaved = await savedRound(r.clue);
  check("clue bank: markers placed after the first correct guess are saved", timedSaved?.solvers === 1 && timedSaved.marks?.length === 1 && timedSaved.marks[0].glyph === "fire", JSON.stringify(timedSaved));

  // ---------- competitive: the clue giver leaves, and the round still ends on time ----------
  await clickText(r.G, "next round");
  r = await findGiver();
  const [stay1, stay2] = r.guessers;
  await place(r.G, "main idea pin", "fire");
  await guess(stay1, r.clue);
  await stay1.waitForFunction(() => document.querySelector("aside input")?.placeholder.startsWith("you got it!"), { timeout: 10000 });
  await r.G.close();
  const leftAt = Date.now();
  await Promise.all([stay1, stay2].map((p) => p.waitForFunction(() => document.body.innerText.includes("so the clue stays a secret"), { timeout: 80000 })));
  const tookLeft = (Date.now() - leftAt) / 1000;
  check("competitive: if the clue giver leaves, the round still ends when time's up", tookLeft >= 50 && tookLeft <= 72, `${tookLeft.toFixed(0)}s`);
  check("competitive: and the points already earned stay", await hasText(stay1, "you got it! +"));
  const cards = await Promise.all([stay1, stay2].map((p) => p.evaluate(() => document.querySelector('[class*="reveal"]').innerText)));
  check("competitive: nobody is told to wait for the clue giver who left", cards.every((t) => !t.includes(`waiting for ${r.gName}`)), JSON.stringify(cards));
  await stay2.screenshot({ path: `${OUT}/modes-giver-left.png` });
  check("clue bank: a round whose clue giver left isn't saved (nobody else knows the clue)", (await savedRound(r.clue, 2000)) === null);
});
