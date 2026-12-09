// Tetris extras (0.19): the room leaderboard (best scores travel in the hello message) and playing for a stake.
// Zoe (#1) and Bob (#2) both run Playmates. Bob sets a best; Zoe sees it, then plays for stakes.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
const pages = {};
const deliver = async (mn, msg) => { try { await pages[mn].evaluate((m) => ChatRoomMessage(m), msg); } catch (e) { /* closing */ } };
const wireFrom = (mn) => async (d) => { const msg = Object.assign({}, d, { Sender: mn }); if (d.Target) await deliver(d.Target, msg); else for (const k of Object.keys(pages)) await deliver(Number(k), Object.assign({}, msg)); };
try {
  console.log("Tetris extras: Zoe and Bob");
  const A = await load(browser, { player: { mn: 1, name: "Zoe" } }, wireFrom(1));
  const B = await load(browser, { player: { mn: 2, name: "Bob", pussy: "Penis", pron: "HeHim", flat: true } }, wireFrom(2));
  pages[1] = A.pg; pages[2] = B.pg;
  for (const p of [A.pg, B.pg]) await p.setViewportSize({ width: 1100, height: 760 });
  await A.pg.waitForTimeout(7500);
  const ov = (P) => P.evaluate(() => document.querySelector("#pm-tet-ov").innerText);
  // end a game right away with a chosen score (the same trick tests/tetris.mjs uses)
  const finish = async (P, score) => {
    await P.evaluate((sc) => {
      const gm = document.querySelector(".tt-board").__game();
      gm.board = gm.board.map((r, y) => (y < 4 ? new Array(10).fill(2).map((v, x) => (x === 9 ? 0 : v)) : r.slice()));
      gm.cur = { k: "O", n: 2, cells: [[0, 0], [1, 0], [0, 1], [1, 1]], x: 8, y: 8 }; gm.score = sc;
    }, score);
    await P.keyboard.press("Space"); await P.waitForTimeout(150);
  };
  const open = async (P) => { await P.click("#pm-phone-btn"); await P.click('#pm-phone [data-app="tetris"]'); };

  // 1. Bob sets a best of 4200
  await open(B.pg); await B.pg.click('#pm-tet-ov [data-tet="start"]'); await finish(B.pg, 4200);
  check(/Game over/.test(await ov(B.pg)), "Bob finishes a game with about 4200");
  await B.pg.waitForTimeout(4500);

  // 2. Zoe sees Bob on the start screen
  await open(A.pg);
  const o1 = await ov(A.pg);
  check(/Bob 42\d\d/.test(o1), "Zoe's Tetris start screen lists Bob's best from the room", o1);

  // 3. no stake by default: a poor game has no consequence
  await A.pg.click('#pm-tet-ov [data-tet="start"]'); await finish(A.pg, 300);
  const o2 = await ov(A.pg);
  check(/Game over/.test(o2) && !/mood is now|buzzes|no consequence|nothing happened/i.test(o2), "with the stake off nothing extra happens", o2);

  // 4. stake: mood. Switch it on at the start screen, lose, the mood changes
  await A.pg.click('#pm-tet-ov [data-tet="stake"]'); await A.pg.waitForTimeout(150);
  check(/Stake: mood, beat 1000/.test(await ov(A.pg)), "the stake button cycles to mood and shows the goal", await ov(A.pg));
  await A.pg.click('#pm-tet-ov [data-tet="start"]'); await finish(A.pg, 300);
  const o3 = await ov(A.pg);
  check(/Your mood is now (Sweet|Rough)/.test(o3), "losing a mood stake changes the mood (never to the one you had)", o3);

  // 5. stake: mood, win: no consequence
  await A.pg.click('#pm-tet-ov [data-tet="start"]'); await finish(A.pg, 5000);
  check(/You beat 1000, no consequence/.test(await ov(A.pg)), "beating the goal means no consequence", await ov(A.pg));

  // 6. stake: toy with no toy to buzz says so, and does nothing
  await A.pg.click('#pm-tet-ov [data-tet="stake"]'); await A.pg.waitForTimeout(150);
  check(/Stake: toy/.test(await ov(A.pg)), "the stake button cycles to toy");
  await A.pg.click('#pm-tet-ov [data-tet="start"]'); await finish(A.pg, 300);
  check(/no toy that can buzz/.test(await ov(A.pg)), "a toy stake with no toy that buzzes says so", await ov(A.pg));

  // 7. the stake can't be changed mid-game, and a game started with it off stays off
  await A.pg.click('#pm-tet-ov [data-tet="stake"]'); // toy -> off
  await A.pg.click('#pm-tet-ov [data-tet="start"]');
  await A.pg.evaluate(() => { document.querySelector('.tt-board').focus(); });
  const sk = await A.pg.evaluate(() => document.querySelector(".tt-board").__game().stake);
  check(sk === null, "a game started with the stake off has no stake", sk);
  check(!A.errors.length && !B.errors.length, "no page errors", [A.errors, B.errors]);
} finally {
  await browser.close();
}
console.log(failures() ? "\n✗ " + failures() + " check(s) failed" : "\n✓ all checks passed");
process.exitCode = failures() ? 1 : 0;
