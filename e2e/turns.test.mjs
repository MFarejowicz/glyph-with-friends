// Who gives clues: random among players who haven't had a turn this cycle, so in any
// cycle everyone goes once, and nobody goes twice in a row across cycles.
import { check, clickText, log, newPlayer, run, sleep, URL, waitText } from "./lib.mjs";

await run(async () => {
  const names = ["ana", "ben", "cleo"];
  const pages = [];
  for (const name of names) {
    const page = await newPlayer(name);
    page.on("dialog", (d) => d.accept()); // "give up and reveal" asks first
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
  await clickText(A, "start game");

  const givers = [];
  for (let round = 1; round <= 6; round++) {
    await Promise.all(pages.map((p) => waitText(p, `round ${round}`)));
    await sleep(1200);
    const flags = await Promise.all(pages.map((p) => p.evaluate(() => document.body.innerText.includes("you're giving clues"))));
    const g = flags.indexOf(true);
    givers.push(names[g]);
    const G = pages[g];
    await G.evaluate(() => [...document.querySelectorAll("button")].find((b) => b.textContent.startsWith("easy")).click());
    await clickText(G, "give up and reveal");
    await waitText(G, "the clue was");
    await clickText(G, "next round");
  }
  log("clue givers by round:", givers.join(" → "));
  check("first cycle: everyone gives clues once", new Set(givers.slice(0, 3)).size === 3, givers.slice(0, 3).join(","));
  check("second cycle: everyone gives clues once", new Set(givers.slice(3, 6)).size === 3, givers.slice(3, 6).join(","));
  check("nobody goes twice in a row across cycles", givers[3] !== givers[2], `${givers[2]} then ${givers[3]}`);
});
