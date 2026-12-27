// The Arcade app: every game opens, and every game has a way back to the Arcade menu (the phone's top-left button, and for the dice also an in-page one).
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
try {
  console.log("Arcade: going back from every game");
  const A = await load(browser, { player: { mn: 1, name: "Zoe" }, fresh: true });
  await A.pg.setViewportSize({ width: 1100, height: 760 });
  await A.pg.waitForTimeout(6500);
  const zoe = (fn, a) => A.pg.evaluate(fn, a);
  const click = (sel) => zoe((s) => { const e = document.querySelector("#pm-phone " + s); if (!e) throw new Error("no " + s); e.click(); }, sel);
  const body = () => zoe(() => (document.querySelector("#pm-phone .ph-body") || { innerText: "" }).innerText);
  await A.pg.click("#pm-phone-btn"); await click("[data-unlock]"); await click('[data-app="store"]');
  await click('[data-st="get"][data-id="arcade"]'); await A.pg.waitForTimeout(2000); await click(".ph-back");
  await click('[data-app="arcade"]');
  const home = async () => /Quick games/.test(await body());
  check(await home(), "the Arcade opens on its menu");
  check(await zoe(() => /Home/.test(document.querySelector("#pm-phone .ph-back").innerText)), "on the menu the top-left button goes Home");
  const games = [["ttt-ai", "Tic-Tac-Toe"], ["ttt-local", "Tic-Tac-Toe"], ["snake", "Snake"], ["code", "Codebreaker"], ["daily", "Daily Code"], ["memory", "Memory"]];
  for (const [g, name] of games) {
    await click('[data-arc="start"][data-game="' + g + '"]');
    check(!(await home()), g + " opens");
    check(await zoe(() => /Arcade/.test(document.querySelector("#pm-phone .ph-back").innerText)), g + ": the top-left button says Arcade");
    await click(".ph-back");
    check(await home(), g + ": the top-left button returns to the menu");
    await click('[data-arc="start"][data-game="' + g + '"]');
    await click('[data-arc="back"]');
    check(await home(), g + ": the in-page back returns to the menu");
  }
  // Tic-Tac-Toe actually plays
  await click('[data-arc="start"][data-game="ttt-local"]');
  await click('[data-arc="cell"][data-i="0"]'); await click('[data-arc="cell"][data-i="4"]');
  check(await zoe(() => [...document.querySelectorAll("#pm-phone .ar-board button")].map((b) => b.innerText.trim()).join("") === "XO"), "pass and play: two players place X then O");
  await click('[data-arc="back"]');
  await click('[data-arc="start"][data-game="ttt-ai"]');
  await click('[data-arc="cell"][data-i="4"]'); await A.pg.waitForTimeout(900);
  check(await zoe(() => [...document.querySelectorAll("#pm-phone .ar-board button")].map((b) => b.innerText.trim()).join("").length === 2), "against the phone: it answers with its own move");
  await click('[data-arc="back"]');
  await click('[data-arc="roll"]');
  check(/Optional scene spark/.test(await body()), "Prompt Dice opens");
  check(await zoe(() => !!document.querySelector('#pm-phone [data-arc="back"]')), "Prompt Dice has a back button in the page");
  await click('[data-arc="back"]');
  check(await home(), "Prompt Dice: back returns to the menu");
  await click('[data-arc="roll"]'); await click(".ph-back");
  check(await home(), "Prompt Dice: the top-left button returns to the menu");
  await click(".ph-back");
  check(await zoe(() => !!document.querySelector('#pm-phone [data-app="arcade"]')), "from the menu the top-left button goes Home");
  check(A.errors.length === 0, "no page errors", A.errors);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);
