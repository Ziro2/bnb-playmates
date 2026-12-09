import { clamp } from "../core/00-core.js";
import { S, ST, save } from "../core/01-settings.js";

// ═══════════════════════════════════════════════════════════════════════════════
//  TETRIS (0.15): a game on the phone. Standard rules: 10 × 20 board, seven pieces from a shuffled bag, a next piece,
//  hold, a ghost piece, hard and soft drop, levels every 10 lines. Keyboard (arrows, Z / X, Space, C, P) or the buttons.
//  Only your best score, total lines and number of games are saved (ST.tetris); the game in progress is not.
//  The game is a plain object `g`. The board is a canvas that this file draws itself, so the phone never has to
//  redraw it: the phone calls tetrisMount() after it rebuilds the screen, and tetrisStop() when you leave the app.
//  To change the rules: PIECES (shapes), gravity(), LINE_SCORE, and the few numbers in lock().
// ═══════════════════════════════════════════════════════════════════════════════
const COLS = 10, ROWS = 20;
let C = 15;                                            // pixels per cell on the board; fit() picks it so the whole game fits the phone
const PIECES = {                                       // cells inside an n × n box, [x, y]
  I: { n: 4, c: [[0, 1], [1, 1], [2, 1], [3, 1]], col: "#7fd4e8" },
  O: { n: 2, c: [[0, 0], [1, 0], [0, 1], [1, 1]], col: "#f5e08a" },
  T: { n: 3, c: [[1, 0], [0, 1], [1, 1], [2, 1]], col: "#cbb3ec" },
  S: { n: 3, c: [[1, 0], [2, 0], [0, 1], [1, 1]], col: "#8fd0a8" },
  Z: { n: 3, c: [[0, 0], [1, 0], [1, 1], [2, 1]], col: "#e0728c" },
  J: { n: 3, c: [[0, 0], [0, 1], [1, 1], [2, 1]], col: "#7fa6ea" },
  L: { n: 3, c: [[2, 0], [0, 1], [1, 1], [2, 1]], col: "#f0a45e" },
};
const NAMES = Object.keys(PIECES);
const LINE_SCORE = [0, 100, 300, 500, 800];
const LOCK_MS = 450, MAX_RESETS = 12;                  // a grounded piece locks after 450 ms; moving it resets that, 12 times at most
const gravity = (level) => Math.max(70, 820 - (level - 1) * 72);   // ms per row

let g = null, root = null, timer = 0, last = 0, hold = null, rep = null;
const fresh = () => ({ board: Array.from({ length: ROWS }, () => new Array(COLS).fill(0)), cur: null, bag: [], next: "", hold: "", held: false, score: 0, lines: 0, level: 1, state: "ready", fall: 0, lock: 0, resets: 0 });
const saved = () => (ST.tetris && typeof ST.tetris === "object" ? ST.tetris : (ST.tetris = { best: 0, lines: 0, games: 0 }));
const rotate = (cells, n) => cells.map(([x, y]) => [n - 1 - y, x]);
const rotateBack = (cells, n) => cells.map(([x, y]) => [y, n - 1 - x]);

// ── the rules ──
function nextKind() {
  if (!g.bag.length) { g.bag = NAMES.slice(); for (let i = g.bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [g.bag[i], g.bag[j]] = [g.bag[j], g.bag[i]]; } }
  return g.bag.pop();
}
const fits = (cells, x, y) => cells.every(([cx, cy]) => { const bx = x + cx, by = y + cy; return bx >= 0 && bx < COLS && by < ROWS && (by < 0 || !g.board[by][bx]); });
function spawn(kind) {
  const P = PIECES[kind];
  g.cur = { k: kind, n: P.n, cells: P.c.map((c) => c.slice()), x: Math.floor((COLS - P.n) / 2), y: kind === "I" ? -1 : 0 };
  g.fall = 0; g.lock = 0; g.resets = 0;
  if (!fits(g.cur.cells, g.cur.x, g.cur.y)) over();
}
function pull() { if (!g.next) g.next = nextKind(); const k = g.next; g.next = nextKind(); spawn(k); }
// glue from 99-start.js (this file stays light because 01-settings imports it): board() = other Playmates players in the room with their best,
// consequence(kind) = does the thing you agreed to and says what happened, onBest() = tells the room your new best
const hooks = { board: () => [], consequence: () => "", onBest: () => {} };
const tetrisHooks = (o) => Object.assign(hooks, o);
const stakeOn = () => (S.tetStake === "mood" || S.tetStake === "toy" ? S.tetStake : "off");
const goal = () => Math.max(100, Math.min(100000, Math.floor(Number(S.tetGoal) || 1000)));
const esc2 = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
function newGame() { g = fresh(); g.next = nextKind(); g.state = "play"; g.stake = stakeOn() === "off" ? null : { kind: stakeOn(), goal: goal() }; g.result = ""; saved().games++; pull(); last = performance.now(); }
function over() {
  if (g.state === "over") return;
  g.state = "over"; const s = saved(); s.lines += g.lines; const nb = g.score > s.best; if (nb) s.best = g.score;
  // playing for a stake: finish below the goal and what you agreed to happens (only if you switched it on before the game started)
  if (g.stake) { try { g.result = g.score < g.stake.goal ? String(hooks.consequence(g.stake.kind) || "") : "You beat " + g.stake.goal + ", no consequence."; } catch (e) { g.result = ""; } }
  save(); if (nb) { try { hooks.onBest(); } catch (e) { /* fine */ } }
}
const grounded = () => !fits(g.cur.cells, g.cur.x, g.cur.y + 1);
function touched() { if (g.resets < MAX_RESETS && grounded()) { g.lock = 0; g.resets++; } }
function move(dx) { if (g.state !== "play") return false; if (fits(g.cur.cells, g.cur.x + dx, g.cur.y)) { g.cur.x += dx; touched(); return true; } return false; }
function turn(dir) {
  if (g.state !== "play" || g.cur.k === "O") return false;
  const cells = dir > 0 ? rotate(g.cur.cells, g.cur.n) : rotateBack(g.cur.cells, g.cur.n);
  for (const [kx, ky] of [[0, 0], [-1, 0], [1, 0], [0, -1], [-2, 0], [2, 0], [-1, -1], [1, -1]]) {   // small wall kicks
    if (fits(cells, g.cur.x + kx, g.cur.y + ky)) { g.cur.cells = cells; g.cur.x += kx; g.cur.y += ky; touched(); return true; }
  }
  return false;
}
function soft() { if (g.state !== "play") return false; if (fits(g.cur.cells, g.cur.x, g.cur.y + 1)) { g.cur.y++; g.score += 1; g.fall = 0; return true; } return false; }
const ghostY = () => { let y = g.cur.y; while (fits(g.cur.cells, g.cur.x, y + 1)) y++; return y; };
function drop() { if (g.state !== "play") return false; const y = ghostY(); g.score += 2 * (y - g.cur.y); g.cur.y = y; lock(); return true; }
function swap() {
  if (g.state !== "play" || g.held) return false;
  const k = g.cur.k; if (g.hold) spawn(g.hold); else pull();
  g.hold = k; g.held = true; return true;
}
function lock() {
  for (const [cx, cy] of g.cur.cells) { const bx = g.cur.x + cx, by = g.cur.y + cy; if (by >= 0) g.board[by][bx] = NAMES.indexOf(g.cur.k) + 1; }
  if (g.cur.cells.some(([, cy]) => g.cur.y + cy < 0)) { over(); return; }   // locked above the board
  let n = 0;
  for (let y = ROWS - 1; y >= 0; y--) if (g.board[y].every(Boolean)) { g.board.splice(y, 1); g.board.unshift(new Array(COLS).fill(0)); n++; y++; }
  if (n) { g.score += LINE_SCORE[n] * g.level; g.lines += n; g.level = 1 + Math.floor(g.lines / 10); }
  g.held = false;
  if (g.state === "play") pull();
}
function step(dt) {
  if (!g || g.state !== "play") return;
  if (grounded()) { g.lock += dt; if (g.lock >= LOCK_MS) lock(); return; }
  g.lock = 0; g.fall += dt;
  const gr = gravity(g.level);
  while (g.fall >= gr && g.state === "play") { g.fall -= gr; if (fits(g.cur.cells, g.cur.x, g.cur.y + 1)) g.cur.y++; else break; }
}

// ── what you do ──
function pause(on) {
  if (!g) return;
  if (on === undefined) on = g.state === "play";
  if (on && g.state === "play") g.state = "pause";
  else if (!on && g.state === "pause") { g.state = "play"; last = performance.now(); }
}
function act(name) {
  if (name === "stake") { if (!g || g.state === "ready" || g.state === "over") { const k = ["off", "mood", "toy"]; S.tetStake = k[(k.indexOf(stakeOn()) + 1) % 3]; save(); render(); } return true; }
  if (name === "start" || name === "new") newGame();
  else if (!g || g.state === "ready" || g.state === "over") { if (name === "pause") newGame(); else return false; }
  else if (name === "pause") pause();
  else if (g.state === "pause") return false;   // only Resume does anything while paused
  else if (name === "left") move(-1);
  else if (name === "right") move(1);
  else if (name === "rot") turn(1);
  else if (name === "rotl") turn(-1);
  else if (name === "soft") soft();
  else if (name === "drop") drop();
  else if (name === "hold") swap();
  else return false;
  render();
  return true;
}
const KEYS = { ArrowLeft: "left", ArrowRight: "right", ArrowDown: "soft", ArrowUp: "rot", x: "rot", X: "rot", z: "rotl", Z: "rotl", " ": "drop", c: "hold", C: "hold", Shift: "hold", p: "pause", P: "pause", Escape: "pause" };
// the phone passes every key pressed inside it; true = we used it (so the phone stops the game from also seeing it)
function tetrisKey(e) {
  if (e.ctrlKey || e.metaKey || e.altKey) return false;
  if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return false;
  let a = KEYS[e.key];
  if (e.key === "Enter" && (!g || g.state === "ready" || g.state === "over")) a = "start";
  if (!a) return false;
  if (a === "pause" && e.repeat) return true;
  act(a); return true;
}
// buttons: the pointer press acts at once (and repeats for left, right and down); a keyboard "click" (detail 0) acts once
function tetrisClick(e, d) {
  if (e.detail === 0 || !e.target.closest(".tt-pad")) act(d.tet);   // the pad acts on the press itself; the Play / Resume buttons on the board act on the click
  const b = root && root.querySelector(".tt-board"); if (b) b.focus({ preventScroll: true });
}
function stopRepeat() { if (rep) { clearTimeout(rep.t); clearInterval(rep.i); rep = null; } }
function pressDown(e) {
  const el = e.target.closest && e.target.closest("button[data-tet]"); if (!el) return;
  e.preventDefault(); stopRepeat();
  const a = el.dataset.tet; act(a);
  if (["left", "right", "soft"].includes(a)) { rep = { t: setTimeout(() => { rep.i = setInterval(() => act(a), 70); }, 230) }; }
  const b = root && root.querySelector(".tt-board"); if (b) b.focus({ preventScroll: true });
}

// ── drawing ──
function cell(ctx, x, y, s, col, a) {
  ctx.globalAlpha = a || 1; ctx.fillStyle = col; ctx.fillRect(x, y, s, s);
  ctx.fillStyle = "#ffffff55"; ctx.fillRect(x, y, s, 2); ctx.fillRect(x, y, 2, s);
  ctx.fillStyle = "#00000044"; ctx.fillRect(x, y + s - 2, s, 2); ctx.fillRect(x + s - 2, y, 2, s);
  ctx.globalAlpha = 1;
}
function sized(cv, w, h) { const r = Math.max(1, Math.min(3, window.devicePixelRatio || 1)); cv.width = w * r; cv.height = h * r; cv.style.setProperty("width", w + "px", "important"); cv.style.setProperty("height", h + "px", "important"); const x = cv.getContext("2d"); x.setTransform(r, 0, 0, r, 0, 0); return x; }
function drawBoard() {
  const cv = root && root.querySelector("#pm-tet-board"); if (!cv || !g) return;
  const ctx = sized(cv, COLS * C, ROWS * C);
  ctx.fillStyle = "#150910"; ctx.fillRect(0, 0, COLS * C, ROWS * C);
  ctx.fillStyle = "#ffffff0a"; for (let x = 1; x < COLS; x++) ctx.fillRect(x * C, 0, 1, ROWS * C); for (let y = 1; y < ROWS; y++) ctx.fillRect(0, y * C, COLS * C, 1);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (g.board[y][x]) cell(ctx, x * C, y * C, C, PIECES[NAMES[g.board[y][x] - 1]].col);
  if (g.cur && g.state !== "over") {
    const gy = ghostY(), col = PIECES[g.cur.k].col;
    ctx.strokeStyle = col; ctx.globalAlpha = 0.5; ctx.lineWidth = 1;
    for (const [cx, cy] of g.cur.cells) if (gy + cy >= 0) ctx.strokeRect((g.cur.x + cx) * C + 1.5, (gy + cy) * C + 1.5, C - 3, C - 3);
    ctx.globalAlpha = 1;
    if (g.state === "play") for (const [cx, cy] of g.cur.cells) if (g.cur.y + cy >= 0) cell(ctx, (g.cur.x + cx) * C, (g.cur.y + cy) * C, C, col);
  }
}
function drawSmall(id, kind) {
  const cv = root && root.querySelector(id); if (!cv) return;
  const ctx = sized(cv, 52, 40); ctx.fillStyle = "#150910"; ctx.fillRect(0, 0, 52, 40);
  if (!kind) return;
  const P = PIECES[kind], s = 10, xs = P.c.map((c) => c[0]), ys = P.c.map((c) => c[1]);
  const w = (Math.max(...xs) - Math.min(...xs) + 1) * s, h = (Math.max(...ys) - Math.min(...ys) + 1) * s;
  const ox = (52 - w) / 2 - Math.min(...xs) * s, oy = (40 - h) / 2 - Math.min(...ys) * s;
  for (const [cx, cy] of P.c) cell(ctx, ox + cx * s, oy + cy * s, s, P.col);
}
const set = (sel, text) => { const el = root && root.querySelector(sel); if (el && el.textContent !== text) el.textContent = text; };
// picks the cell size so the board, the buttons and the side panel all fit in the phone's screen, however small the window is
function fit() {
  const body = root && root.querySelector(".ph-body"), tt = root && root.querySelector(".tt"); if (!body || !tt) return;
  const w = body.clientWidth - 32, h = body.clientHeight - 20, tall = h >= 540;
  const btn = h >= 430 ? 44 : 36, side = w < 250 ? 74 : 86;
  tt.style.setProperty("--btn", btn + "px");
  const keys = root.querySelector(".tt-keys"); if (keys) keys.style.display = tall ? "" : "none";
  const left = h - (2 * btn + 6) - 10 - 10 - (tall ? 36 : 0) - 8;   // what's left for the board
  C = clamp(Math.floor(Math.min(left / ROWS, (w - side - 10 - 6) / COLS)), 8, 16);
  const sd = root.querySelector(".tt-side"); if (sd) sd.style.width = side + "px";
}
function render() {
  if (!root || !g) return;
  drawBoard(); drawSmall("#pm-tet-next", g.next); drawSmall("#pm-tet-hold", g.hold);
  set("#pm-tet-score", String(g.score)); set("#pm-tet-lines", String(g.lines)); set("#pm-tet-level", String(g.level)); set("#pm-tet-best", String(Math.max(saved().best, g.score)));
  set('.tt-pad [data-tet="pause"]', g.state === "pause" ? "Resume" : "Pause");
  const ov = root.querySelector("#pm-tet-ov"); if (!ov) return;
  const others = hooks.board().filter((r) => r && r.best > 0);
  const rows = others.concat(saved().best > 0 ? [{ name: "You", best: saved().best }] : []).sort((a, b) => b.best - a.best).slice(0, 4);
  const board = others.length ? `<small>${rows.map((r) => esc2(r.name) + " " + r.best).join(" · ")}</small>` : "";
  const stakeBtn = `<button data-tet="stake" class="tt-stake" aria-label="Play for a stake">${stakeOn() === "off" ? "Stake: off" : "Stake: " + stakeOn() + ", beat " + goal()}</button>`;
  const html = g.state === "ready" ? `<b>Tetris</b><button data-tet="start">Play</button>${stakeBtn}<small>Best ${saved().best}</small>${board}`
    : g.state === "pause" ? `<b>Paused</b><button data-tet="pause">Resume</button>`
    : g.state === "over" ? `<b>Game over</b><span>${g.score} points, ${g.lines} lines</span>${g.score && g.score >= saved().best ? "<span>New best!</span>" : ""}${g.result ? `<span class="tt-res">${esc2(g.result)}</span>` : ""}<button data-tet="start">Play again</button>${stakeBtn}${board}` : "";
  if (ov.dataset.k !== html) { ov.dataset.k = html; ov.innerHTML = html; }
  ov.hidden = !html;
}
function loop() {
  if (!g || !root) return;
  const t = performance.now(), dt = clamp(t - last, 0, 100); last = t;
  if (document.hidden && g.state === "play") pause(true);
  if (g.state === "play") { step(dt); render(); }
}

// ── the phone's side ──
const CSS = `#pm-phone .tt{flex:none;display:flex;flex-direction:column;gap:10px;align-items:center}
#pm-phone .tt-main{flex:none;display:flex;gap:10px;align-items:flex-start;justify-content:center}
#pm-phone .tt-board{flex:none;position:relative;border:3px solid #6b2a40;border-radius:6px;background:#150910;box-shadow:inset 0 0 14px #000c,0 6px 16px #0008;line-height:0;outline:none}
#pm-phone .tt-board:focus-visible{border-color:var(--pink)}
/* the game page has its own rules for canvas elements (it makes them absolutely positioned), so these must win */
#pm-phone .tt canvas{position:static!important;display:block!important;float:none!important;max-width:none!important;max-height:none!important;min-width:0!important;min-height:0!important;margin:0!important;left:auto!important;top:auto!important;right:auto!important;bottom:auto!important;transform:none!important;opacity:1!important;visibility:visible!important;filter:none!important}
#pm-phone .tt-ov{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;line-height:1.35;background:#150910d9;text-align:center;font-size:13px;color:var(--muted)}
#pm-phone .tt-ov[hidden]{display:none}
#pm-phone .tt-ov b{font:700 20px 'Bricolage Grotesque','Hanken Grotesk',system-ui,sans-serif;color:#fff}
#pm-phone .tt-ov small{color:var(--dim)}
#pm-phone .tt-ov button{margin:2px 0 0!important;padding:8px 18px!important;font-size:14px!important;background:var(--rose)!important;border-color:var(--pink)!important;color:#fff!important}
#pm-phone .tt-side{flex:none;display:flex;flex-direction:column;gap:8px;width:86px}
#pm-phone .tt-side h5{margin:0 0 3px;font:600 11px 'Hanken Grotesk',system-ui,sans-serif;text-transform:uppercase;letter-spacing:.08em;color:var(--dim)}
#pm-phone .tt-side canvas{display:block;border:2px solid #4a2430;border-radius:5px}
#pm-phone .tt-side dl{margin:0;display:flex;flex-direction:column;gap:5px}
#pm-phone .tt-side dt{font:600 11px 'Hanken Grotesk',system-ui,sans-serif;text-transform:uppercase;letter-spacing:.08em;color:var(--dim)}
#pm-phone .tt-side dd{margin:0;font:700 18px/1.1 'Bricolage Grotesque','Hanken Grotesk',system-ui,sans-serif;color:#fff;font-variant-numeric:tabular-nums}
#pm-phone .tt-pad{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;width:100%}
#pm-phone .tt-pad button{margin:0!important;min-height:var(--btn,44px);padding:6px 2px!important;border-radius:14px!important;font-size:15px!important;touch-action:manipulation;user-select:none;-webkit-user-select:none}
#pm-phone .tt-pad button.w{font-size:12px!important}
#pm-phone .tt-pad button:active{background:var(--wine)!important;border-color:var(--pink)!important}
#pm-phone .tt small.tt-keys{text-align:center;font-size:11px}`;
function ensureStyle() { if (!document.getElementById("pm-tet-style")) { const s = document.createElement("style"); s.id = "pm-tet-style"; s.textContent = CSS; document.head.appendChild(s); } }
function tetrisBody() {
  ensureStyle();
  const b = (a, label, cls, aria) => `<button data-tet="${a}" class="${cls || ""}" tabindex="-1" aria-label="${aria || label}">${label}</button>`;
  return `<div class="tt"><div class="tt-main">
    <div class="tt-board" tabindex="0" role="application" aria-label="Tetris board. Arrow keys move, up or X turns, Z turns back, space drops, C holds, P pauses."><canvas id="pm-tet-board" width="${COLS * C}" height="${ROWS * C}"></canvas><div class="tt-ov" id="pm-tet-ov" aria-live="polite"></div></div>
    <div class="tt-side"><div><h5>Hold</h5><canvas id="pm-tet-hold" width="52" height="40"></canvas></div><div><h5>Next</h5><canvas id="pm-tet-next" width="52" height="40"></canvas></div>
      <dl><div><dt>Score</dt><dd id="pm-tet-score">0</dd></div><div><dt>Lines</dt><dd id="pm-tet-lines">0</dd></div><div><dt>Level</dt><dd id="pm-tet-level">1</dd></div><div><dt>Best</dt><dd id="pm-tet-best">0</dd></div></dl></div></div>
    <div class="tt-pad">${b("left", "◀", "", "Move left")}${b("right", "▶", "", "Move right")}${b("rot", "↻", "", "Turn")}${b("soft", "▼", "", "Soft drop")}${b("drop", "Drop", "w", "Hard drop")}${b("hold", "Hold", "w")}${b("pause", "Pause", "w")}${b("new", "New", "w", "New game")}</div>
    <small class="tt-keys">Keys: ← → move · ↑ or X turn · Z turn back · ↓ soft drop · Space drop · C hold · P pause</small></div>`;
}
// the phone calls this after every redraw of the screen while the Tetris app is open
function tetrisMount(box) {
  root = box; ensureStyle(); stopRepeat(); fit();
  window.removeEventListener("resize", onResize); window.addEventListener("resize", onResize);
  if (!g) g = fresh();
  const pad = root.querySelector(".tt-pad"); if (pad) { pad.addEventListener("pointerdown", pressDown); for (const ev of ["pointerup", "pointercancel", "pointerleave"]) pad.addEventListener(ev, stopRepeat); }
  const board = root.querySelector(".tt-board"); if (board) board.__game = () => g;   // the tests look at the game through this
  clearInterval(timer); last = performance.now(); timer = setInterval(loop, 33);
  render();
  if (board) board.focus({ preventScroll: true });   // so the arrow keys go to the game
}
function onResize() { if (root) { fit(); render(); } }
// leaving the app, closing the phone: stop the clock and pause (best score is saved when a game ends, or here if you quit mid-game)
function tetrisStop() {
  clearInterval(timer); timer = 0; stopRepeat(); window.removeEventListener("resize", onResize);
  if (g && g.state === "play") pause(true);
  if (g && g.state !== "ready") { const s = saved(); if (g.score > s.best) { s.best = g.score; save(); } }
  root = null;
}
const tetrisBadge = () => 0;
const tetrisTitle = () => "Tetris";
// your best, for the hello message other Playmates players get (so they can list you), and the check on theirs
const tetSummary = () => (saved().best > 0 ? { b: saved().best } : null);
function cleanTet(o) { const b = o && typeof o === "object" ? Number(o.b) : 0; return Number.isFinite(b) && b > 0 ? { b: Math.min(1e9, Math.floor(b)) } : null; }
function tetrisClean(o) { const n = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.min(1e9, Math.floor(Number(v))) : 0); return o && typeof o === "object" ? { best: n(o.best), lines: n(o.lines), games: n(o.games) } : { best: 0, lines: 0, games: 0 }; }

export { tetrisHooks, tetSummary, cleanTet, tetrisBody, tetrisMount, tetrisStop, tetrisKey, tetrisClick, tetrisBadge, tetrisTitle, tetrisClean };
