// The Tetris app (0.15): opening it, the keys and buttons, gravity, pause, hold, hard drop, clearing lines, levels, game over, the best score,
// and that keys pressed in the game never reach Bondage Club.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
try {
  console.log("Tetris on the phone");
  const A = await load(browser, { player: { mn: 1, name: "Zoe" } });
  await A.pg.setViewportSize({ width: 1100, height: 760 });
  await A.pg.waitForTimeout(7500);
  const zoe = (fn, a) => A.pg.evaluate(fn, a);
  const G = () => zoe(() => { const g = document.querySelector(".tt-board").__game(); return { state: g.state, x: g.cur && g.cur.x, y: g.cur && g.cur.y, k: g.cur && g.cur.k, score: g.score, lines: g.lines, level: g.level, hold: g.hold, held: g.held, next: g.next, cells: g.cur && g.cur.cells.map((c) => c.join()).join(";") }; });
  const key = (k) => A.pg.keyboard.press(k);

  // the game page styles every canvas as position:absolute; the phone has to cope with that
  await A.pg.addStyleTag({ content: "canvas{position:absolute;width:10px;height:10px;max-width:50%}" });

  // 1. the app
  await A.pg.click("#pm-phone-btn");
  check(await zoe(() => !!document.querySelector('#pm-phone [data-app="tetris"]')), "the phone has a Tetris app");
  await A.pg.click('#pm-phone [data-app="tetris"]');
  const first = await zoe(() => ({ canvas: !!document.querySelector("#pm-tet-board"), hold: !!document.querySelector("#pm-tet-hold"), next: !!document.querySelector("#pm-tet-next"), ov: document.querySelector("#pm-tet-ov").innerText, pad: document.querySelectorAll(".tt-pad button").length, title: document.querySelector("#pm-phone .ph-bar b").innerText, focus: document.activeElement && document.activeElement.className }));
  check(first.canvas && first.hold && first.next && /Tetris/.test(first.ov) && /Play/.test(first.ov) && first.pad === 8 && first.title === "Tetris", "opens with a board, hold and next boxes, a Play button and 8 control buttons", first);
  check(/tt-board/.test(first.focus), "the board has the keyboard focus", first.focus);
  const sized = await zoe(() => { const r = document.querySelector("#pm-phone .tt").getBoundingClientRect(), p = document.querySelector("#pm-phone .ph-body").getBoundingClientRect(); return { w: r.width, bw: p.width, h: r.height, bh: p.height }; });
  check(sized.w <= sized.bw + 1 && sized.h <= sized.bh + 1, "the whole game fits inside the phone without scrolling", sized);

  // 2. play; keys do not reach the game
  await zoe(() => { window.__leak = 0; document.addEventListener("keydown", () => window.__leak++); });
  await A.pg.click('#pm-tet-ov [data-tet="start"]');
  let g = await G();
  check(g.state === "play" && g.k && g.next && g.score === 0, "Play starts a game with a piece and a next piece", g);
  const x0 = g.x;
  await key("ArrowLeft"); g = await G();
  check(g.x === x0 - 1, "left arrow moves the piece left", g);
  await key("ArrowRight"); await key("ArrowRight"); g = await G();
  check(g.x === x0 + 1, "right arrow moves it right", g);
  const before = g.cells;
  await key("ArrowUp"); g = await G();
  check(g.k === "O" || g.cells !== before, "up arrow turns it (the square can't)", g);
  await key("z"); await key("x"); // back and forth, no errors
  check(await zoe(() => window.__leak) === 0, "keys pressed in the game never reach Bondage Club", await zoe(() => window.__leak));

  // 3. gravity, soft drop
  const gy0 = (await G()).y; await A.pg.waitForTimeout(1100); const gy = (await G()).y;
  check(gy > gy0, "gravity pulls the piece down", [gy0, gy]);
  await key("ArrowDown"); const s1 = (await G()).score;
  check(s1 >= 1, "soft drop scores a point per row", s1);

  // 4. hold
  const k0 = (await G()).k; await key("c"); g = await G();
  check(g.hold === k0 && g.held === true, "C holds the piece", g);
  const k1 = g.k; await key("c"); g = await G();
  check(g.hold === k0 && g.k === k1, "holding twice in a row does nothing", g);

  // 5. pause
  await key("p"); g = await G(); const py = g.y;
  check(g.state === "pause" && /Paused/.test(await zoe(() => document.querySelector("#pm-tet-ov").innerText)), "P pauses and shows Paused", g);
  await A.pg.waitForTimeout(1300); await key("ArrowLeft"); g = await G();
  check(g.y === py && g.state === "pause", "nothing moves while paused", g);
  check(await zoe(() => document.querySelector('.tt-pad [data-tet="pause"]').innerText) === "Resume", "the Pause button says Resume");
  await key("p"); g = await G();
  check(g.state === "play", "P again resumes", g);

  // 6. hard drop
  const s2 = (await G()).score, kk = (await G()).k; await key(" "); g = await G();
  check(g.score > s2 && g.y < 3, "space hard-drops: points for the rows, then the next piece appears at the top", g);

  // 7. buttons
  const bx = (await G()).x; await A.pg.click('.tt-pad [data-tet="right"]'); g = await G();
  check(g.x === bx + 1, "the ▶ button moves the piece", g);
  const hs = (await G()).score; await A.pg.click('.tt-pad [data-tet="drop"]'); g = await G();
  check(g.score > hs, "the Drop button hard-drops", g);

  // 8. clearing lines: bottom row full except the right-hand column, drop a vertical I piece there
  await zoe(() => {
    const board = document.querySelector(".tt-board"), gm = board.__game();
    window.__tg = board.__game;
    gm.board = gm.board.map(() => new Array(10).fill(0));
    for (let x = 0; x < 9; x++) gm.board[19][x] = 3;
    gm.cur = { k: "I", n: 4, cells: [[1, 0], [1, 1], [1, 2], [1, 3]], x: 8, y: 0 }; gm.score = 0; gm.lines = 8; gm.level = 1; gm.fall = 0; gm.lock = 0;
  });
  await key(" "); g = await G();
  check(g.lines === 9 && g.score === 2 * 16 + 100 && g.level === 1, "filling a row clears it: 100 points plus 2 per row dropped", g);
  const rows = await zoe(() => { const gm = window.__tg(); return gm.board.map((r) => r.filter(Boolean).length).slice(16); });
  check(JSON.stringify(rows) === "[0,1,1,1]", "the rest of the piece stays, shifted down one row", rows);
  // 4 lines at once and a level up
  await zoe(() => {
    const gm = window.__tg(); gm.board = gm.board.map(() => new Array(10).fill(0));
    for (let y = 16; y < 20; y++) for (let x = 0; x < 9; x++) gm.board[y][x] = 5;
    gm.cur = { k: "I", n: 4, cells: [[1, 0], [1, 1], [1, 2], [1, 3]], x: 8, y: 0 }; gm.score = 0; gm.lines = 9; gm.level = 1; gm.fall = 0; gm.lock = 0;
  });
  await key(" "); g = await G();
  check(g.lines === 13 && g.level === 2 && g.score === 2 * 16 + 800, "four lines at once score 800, and 10 lines make level 2", g);
  check(await zoe(() => document.querySelector("#pm-tet-level").textContent === "2" && document.querySelector("#pm-tet-lines").textContent === "13"), "the side panel shows lines and level");

  // 9. game over and the best score
  await zoe(() => {
    const gm = window.__tg(); gm.board = gm.board.map((r, y) => (y < 4 ? new Array(10).fill(2).map((v, x) => (x === 9 ? 0 : v)) : r.slice()));
    gm.cur = { k: "O", n: 2, cells: [[0, 0], [1, 0], [0, 1], [1, 1]], x: 8, y: 8 }; gm.score = 4321;
  });
  await key(" "); g = await G();
  const ov = await zoe(() => document.querySelector("#pm-tet-ov").innerText);
  check(g.state === "over" && /Game over/.test(ov) && /4\d\d\d points/.test(ov) && /New best/.test(ov) && /Play again/.test(ov), "stacking to the top ends the game with the score and a new best", ov);
  check(await zoe(() => /^4\d\d\d$/.test(document.querySelector("#pm-tet-best").textContent)), "the best score is shown");

  // 10. leaving pauses; coming back, the best is remembered across a fresh game
  await A.pg.click('#pm-tet-ov [data-tet="start"]');
  await A.pg.waitForTimeout(200);
  await A.pg.click("#pm-phone .ph-back");
  check(await zoe(() => window.__tg === undefined || window.__tg().state === "pause"), "leaving the app pauses the game", await zoe(() => window.__tg().state));
  await A.pg.click('#pm-phone [data-app="tetris"]');
  g = await G();
  check(g.state === "pause" && /Paused/.test(await zoe(() => document.querySelector("#pm-tet-ov").innerText)), "coming back shows the game paused where you left it", g);
  check(await zoe(() => /^4\d\d\d$/.test(document.querySelector("#pm-tet-best").textContent)), "the best score is still there");

  // 10b. a short window: everything still fits and nothing overlaps
  await A.pg.click("#pm-phone .ph-pill"); await A.pg.click("#pm-phone .ph-pill");
  for (const vh of [520, 420]) {
    await A.pg.setViewportSize({ width: 1100, height: vh });
    await A.pg.waitForTimeout(150);
    await zoe(() => CMD.Action("tetris"));
    await A.pg.waitForTimeout(150);
    const f = await zoe(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(), b = r("#pm-phone .ph-body"), bd = r(".tt-board"), pd = r(".tt-pad"), sd = r(".tt-side"), nx = r("#pm-tet-next");
      return { bodyBottom: b.bottom, boardBottom: bd.bottom, padTop: pd.top, padBottom: pd.bottom, sideRight: sd.right, bodyRight: b.right, nextBottom: nx.bottom, scroll: document.querySelector("#pm-phone .ph-body").scrollHeight - document.querySelector("#pm-phone .ph-body").clientHeight, boardH: bd.height }; });
    check(f.boardBottom <= f.padTop + 0.5 && (vh > 450 ? f.padBottom <= f.bodyBottom + 1 : true) && f.sideRight <= f.bodyRight + 1 && f.boardH >= 120, "in a " + vh + "px tall window the board, side panel and buttons never overlap" + (vh > 450 ? " and all fit" : " (it scrolls when there is no room)"), f);
    await A.pg.click("#pm-phone .ph-pill"); await A.pg.click("#pm-phone .ph-pill");
  }
  await A.pg.setViewportSize({ width: 1100, height: 760 });

  // 10c. with those hostile canvas rules the layout still holds (everything in order, nothing on top of the buttons)
  await A.pg.setViewportSize({ width: 270, height: 500 }); await A.pg.waitForTimeout(150);
  await zoe(() => CMD.Action("tetris")); await A.pg.waitForTimeout(200);
  const hc = await zoe(() => { const r = (q) => document.querySelector(q).getBoundingClientRect(), bd = r("#pm-tet-board"), pd = r(".tt-pad"), hl = r("#pm-tet-hold"), nx = r("#pm-tet-next"), sd = r(".tt-side"), ov = r("#pm-tet-ov");
    return { boardW: bd.width, boardH: bd.height, ratio: bd.height / bd.width, padTop: pd.top, boardBottom: bd.bottom, holdInSide: hl.left >= sd.left - 1 && hl.right <= sd.right + 1, nextBelowHold: nx.top >= hl.bottom - 1, nextAbovePad: nx.bottom <= pd.top, sideRightOfBoard: sd.left >= bd.right - 1, ovInBoard: ov.left >= bd.left - 1 && ov.right <= bd.right + 1 && ov.top >= bd.top - 1 }; });
  check(Math.abs(hc.ratio - 2) < 0.1 && hc.boardW >= 60 && hc.boardBottom <= hc.padTop && hc.holdInSide && hc.nextBelowHold && hc.nextAbovePad && hc.sideRightOfBoard && hc.ovInBoard, "even when the game page makes every canvas absolute and tiny, the board, side boxes and overlay stay where they belong", hc);
  await A.pg.setViewportSize({ width: 1100, height: 760 });

  // 11. /pm tetris, reload keeps the best
  await zoe(() => CMD.Action("tetris"));
  check(await zoe(() => !!document.querySelector("#pm-tet-board")), "/pm tetris opens the game");
  check(!A.errors.length, "no page errors", A.errors);
} finally {
  await browser.close();
}
console.log(failures() ? "\n✗ " + failures() + " check(s) failed" : "\n✓ all checks passed");
process.exitCode = failures() ? 1 : 0;
