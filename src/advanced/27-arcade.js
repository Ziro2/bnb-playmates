import { MIN, W, now, pick } from "../core/00-core.js";
import { S, ST, save } from "../core/01-settings.js";
import { inRoom, me, nameOf } from "../game/02-game-helpers.js";
import { esc } from "../ui/14-page.js";
import { send } from "../interaction/03-talking.js";

// Small phone games. Game effects are confined to scores and game state; prompts never perform a Bondage Club action.
const GLYPHS = ["◆", "●", "▲", "★", "♥", "☾", "✿", "⬟"];
const PROMPTS = {
  tone: ["Sweet", "Playful", "Mysterious", "Tender", "Confident", "Quiet"],
  pace: ["Take your time", "Trade turns leading", "Pause for a check-in", "Keep it light", "Build anticipation", "End with aftercare"],
  focus: ["A shared secret", "A favorite outfit", "A gentle touch", "A playful challenge", "A scene-setting detail", "A reassuring moment"],
  opener: ["Ask what would feel good", "Describe the room", "Offer two choices", "Share a small compliment", "Ask for a color or mood", "Start with a laugh"],
};
const DAILY = () => new Date().toISOString().slice(0, 10);
const store = () => {
  if (!ST.arcade || typeof ST.arcade !== "object") ST.arcade = {};
  return ST.arcade;
};
function scores() {
  const a = store();
  for (const k of ["tttWins", "tttDraws", "snakeBest", "memoryBest", "codeBest", "promptRolls", "games"]) a[k] = Math.max(0, Math.min(1e7, Math.floor(Number(a[k]) || 0)));
  if (typeof a.dailyCode !== "string") a.dailyCode = "";
  return a;
}
const randId = () => me() + "-" + now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
const roomPlayers = () => (Array.isArray(W.ChatRoomCharacter) ? W.ChatRoomCharacter : []).filter((c) => c && Number(c.MemberNumber) > 0 && Number(c.MemberNumber) !== me());
const freshTtt = (mode) => ({ mode, board: Array(9).fill(""), turn: "x", winner: "", you: "x", over: false, id: "", opponent: 0, opponentName: "", host: false, waiting: false, scored: false });
let page = "home", game = null, inviteInbox = [], notify = () => {}, snakeTimer = null, snakeCanvas = null, snakeDir = "right", snakeNext = "right", snake = null;

function result(b) {
  const lines = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
  for (const [a, c, d] of lines) if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
  return b.every(Boolean) ? "draw" : "";
}
function completeTtt() {
  if (!game || game.scored || !game.winner) return;
  game.scored = true; const a = scores();
  if (game.winner === "draw") a.tttDraws++;
  else if (game.winner === game.you) a.tttWins++;
  a.games++; save();
}
function tttState() { return game && ["ai", "local", "room"].includes(game.mode) ? game : null; }
function shareState() {
  const g = tttState(); if (!g || !g.host || !g.opponent) return;
  send("arcade", { a: "state", id: g.id, b: g.board.join(""), turn: g.turn, w: g.winner, o: g.opponentName }, g.opponent);
}
function localAiMove() {
  const g = tttState(); if (!g || g.mode !== "ai" || g.turn !== "o" || g.over) return;
  // Minimax keeps the hard opponent fair and deterministic; easy takes a winning move or blocks, then picks randomly.
  const open = g.board.map((v, i) => v ? -1 : i).filter((i) => i >= 0);
  if (!open.length) return;
  let move;
  if (g.level === "hard") {
    const minimax = (b, p) => {
      const r = result(b); if (r === "o") return 10; if (r === "x") return -10; if (r === "draw") return 0;
      const vals = b.map((v, i) => { if (v) return null; b[i] = p; const n = minimax(b, p === "o" ? "x" : "o"); b[i] = ""; return n; }).filter((v) => v !== null);
      return p === "o" ? Math.max(...vals) : Math.min(...vals);
    };
    move = open.map((i) => { g.board[i] = "o"; const v = minimax(g.board, "x"); g.board[i] = ""; return { i, v }; }).sort((a, b) => b.v - a.v)[0].i;
  } else {
    const find = (p) => open.find((i) => { g.board[i] = p; const w = result(g.board) === p; g.board[i] = ""; return w; });
    move = find("o"); if (move == null) move = find("x"); if (move == null) move = pick(open);
  }
  applyTttMove(move, "o");
}
function applyTttMove(index, player) {
  const g = tttState(); if (!g || g.over || g.board[index] || g.turn !== player) return false;
  g.board[index] = player; g.winner = result(g.board); g.over = !!g.winner; g.turn = g.over ? "" : player === "x" ? "o" : "x";
  if (g.over) completeTtt();
  if (g.mode === "room" && g.host) shareState();
  return true;
}
function newTtt(mode, level = "easy") { game = Object.assign(freshTtt(mode), { level }); page = "ttt"; }
function sendInvite(to, kind) {
  if (!inRoom() || !to) return;
  const id = randId(); game = Object.assign(freshTtt("room"), { id, opponent: Number(to), opponentName: nameOf(Number(to)) || "Playmate", host: true, waiting: true });
  page = "ttt"; send("arcade", { a: "invite", id, g: kind || "ttt" }, Number(to));
}

function startSnake() {
  game = { mode: "snake" }; page = "snake"; snakeDir = snakeNext = "right";
  snake = { body: [[5, 7], [4, 7], [3, 7]], food: [9, 7], score: 0, over: false, last: 0 };
  placeFood();
}
function placeFood() {
  if (!snake) return;
  const cells = [];
  for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) if (!snake.body.some(([a, b]) => a === x && b === y)) cells.push([x, y]);
  snake.food = cells.length ? pick(cells) : null;
}
function paintSnake() {
  if (!snakeCanvas || !snake) return;
  const score = snakeCanvas.closest("#pm-phone")?.querySelector("#ar-snake-score"); if (score) score.textContent = String(snake.score);
  const c = snakeCanvas.getContext("2d"), n = 14, s = Math.floor(snakeCanvas.width / n);
  c.clearRect(0, 0, snakeCanvas.width, snakeCanvas.height); c.fillStyle = "#140a10"; c.fillRect(0, 0, snakeCanvas.width, snakeCanvas.height);
  c.strokeStyle = "#3d1d29"; c.lineWidth = 1;
  for (let i = 1; i < n; i++) { c.beginPath(); c.moveTo(i * s, 0); c.lineTo(i * s, n * s); c.moveTo(0, i * s); c.lineTo(n * s, i * s); c.stroke(); }
  if (snake.food) { c.fillStyle = "#e8c86a"; c.beginPath(); c.arc((snake.food[0] + .5) * s, (snake.food[1] + .5) * s, s * .32, 0, Math.PI * 2); c.fill(); }
  snake.body.forEach(([x, y], i) => { c.fillStyle = i ? "#c8566f" : "#ff91a5"; c.fillRect(x * s + 1, y * s + 1, s - 2, s - 2); });
}
function stepSnake() {
  if (!snake || snake.over || page !== "snake") return;
  const g = snake; snakeDir = snakeNext;
  const delta = { up: [0,-1], down: [0,1], left: [-1,0], right: [1,0] }[snakeDir], h = g.body[0], n = [h[0] + delta[0], h[1] + delta[1]];
  const eat = g.food && n[0] === g.food[0] && n[1] === g.food[1], tail = g.body[g.body.length - 1];
  if (n[0] < 0 || n[0] >= 14 || n[1] < 0 || n[1] >= 14 || g.body.slice(0, eat ? undefined : -1).some(([x, y]) => x === n[0] && y === n[1])) {
    g.over = true; const a = scores(); a.snakeBest = Math.max(a.snakeBest, g.score); a.games++; save(); paintSnake(); notify(); return;
  }
  g.body.unshift(n); if (eat) { g.score++; placeFood(); } else g.body.pop();
  paintSnake();
}
function arcadeTick() { if (snake && page === "snake" && !snake.over) stepSnake(); }
function stopSnake() { clearInterval(snakeTimer); snakeTimer = null; snakeCanvas = null; }

function codeStart(daily = false, digits = 4) {
  digits = daily ? 4 : Math.max(3, Math.min(5, Number(digits) || 4));
  const secret = [];
  if (daily) {
    let seed = [...(DAILY() + ":" + me())].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 1);
    const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    while (secret.length < digits) { const x = Math.floor(random() * 10); if (!secret.includes(x)) secret.push(x); }
  } else while (secret.length < digits) { const x = Math.floor(Math.random() * 10); if (!secret.includes(x)) secret.push(x); }
  game = { mode: "code", secret: secret.join(""), guesses: [], daily, digits, limit: digits === 3 ? 8 : digits === 5 ? 12 : 10, done: daily && scores().dailyCode === DAILY() };
  page = "code";
}
function codeGuess(root, redraw) {
  const g = game, el = root && root.querySelector("#arc-guess"), value = el ? el.value.replace(/\D/g, "").slice(0, g && g.digits || 4) : "";
  if (!g || g.mode !== "code" || value.length !== g.digits || g.done) return;
  if (new Set(value).size !== value.length) { g.error = "Use a different digit in each position."; redraw(); return; }
  g.error = "";
  let exact = 0, close = 0;
  for (let i = 0; i < g.digits; i++) if (value[i] === g.secret[i]) exact++; else if (g.secret.includes(value[i])) close++;
  g.guesses.unshift({ value, exact, close });
  if (exact === g.digits || g.guesses.length >= g.limit) {
    g.done = true; const a = scores();
    if (exact === 4) { a.codeBest = a.codeBest + 1; if (g.daily) a.dailyCode = DAILY(); }
    a.games++; save();
  }
  redraw();
}
function newMemory() {
  const deck = [...GLYPHS.slice(0, 8), ...GLYPHS.slice(0, 8)].sort(() => Math.random() - .5);
  game = { mode: "memory", deck, open: [], matched: [], moves: 0, locked: false, start: now(), done: false };
  page = "memory";
}
function showPrompts() {
  const a = scores(); a.promptRolls++;
  game = { mode: "prompts", card: Object.fromEntries(Object.entries(PROMPTS).map(([k, vals]) => [k, pick(vals)])) };
  page = "prompts"; save();
}
function promptHtml() {
  if (!game || !game.card) return "";
  const labels = { tone: "Tone", pace: "Pace", focus: "Focus", opener: "Opening" };
  return `<div class="ar-card"><small>Optional scene spark · choose together, skip anything that doesn't fit</small>${Object.entries(game.card).map(([k,v]) => `<p><span>${labels[k]}</span><b>${esc(v)}</b></p>`).join("")}<small>These are ideas only. Playmates won't perform an action or change anyone's settings.</small></div><button data-arc="roll">Roll again</button><button data-arc="back">‹ Arcade</button>`;
}

function homeHtml() {
  const a = scores(), rooms = roomPlayers();
  return `<div class="ar-wrap"><p class="ar-intro">Quick games, little puzzles and optional scene sparks. Nothing here changes anyone's character.</p>
    <div class="ar-grid"><button data-arc="start" data-game="ttt-ai"><b>Tic-Tac-Toe</b><small>Play the phone (easy or hard)</small></button><button data-arc="start" data-game="ttt-local"><b>Pass and play</b><small>Two players, one phone</small></button>
    <button data-arc="start" data-game="snake"><b>Snake</b><small>Collect stars; avoid the walls and yourself</small></button><button data-arc="start" data-game="code" data-digits="3"><b>Codebreaker · Easy</b><small>3 digits · 8 guesses</small></button><button data-arc="start" data-game="code" data-digits="4"><b>Codebreaker · Standard</b><small>4 digits · 10 guesses</small></button><button data-arc="start" data-game="code" data-digits="5"><b>Codebreaker · Hard</b><small>5 digits · 12 guesses</small></button>
    <button data-arc="start" data-game="daily"><b>Daily Code</b><small>${a.dailyCode === DAILY() ? "Completed today" : "One shared daily puzzle per account"}</small></button><button data-arc="start" data-game="memory"><b>Memory</b><small>Match all eight pairs in as few turns as you can</small></button>
    <button data-arc="roll"><b>Prompt Dice</b><small>Roll a few optional scene ideas</small></button></div>
    ${rooms.length ? `<h4>Playmates in this room</h4><div class="ar-players">${rooms.map((c) => `<button data-arc="invite" data-to="${Number(c.MemberNumber)}">Invite ${esc(nameOf(Number(c.MemberNumber)) || "Playmate")} to Tic-Tac-Toe</button>`).join("")}</div>` : `<small>Room games appear when another Playmates user is in the room.</small>`}
    ${inviteInbox.length ? `<h4>Invites</h4>${inviteInbox.map((v,i) => `<div class="ar-invite"><span>${esc(v.name)} invited you to Tic-Tac-Toe</span><button data-arc="accept" data-i="${i}">Accept</button><button data-arc="decline" data-i="${i}">Decline</button></div>`).join("")}` : ""}
    <div class="ar-score">Wins ${a.tttWins} · Draws ${a.tttDraws} · Snake best ${a.snakeBest} · Memory best ${a.memoryBest} moves · Codes cracked ${a.codeBest}</div></div>`;
}
function tttHtml() {
  const g = tttState(); if (!g) return homeHtml();
  const status = g.waiting ? "Waiting for your Playmate to accept…" : g.over ? (g.winner === "draw" ? "It's a draw." : g.winner === g.you ? "You win!" : "Round over.") : `Your turn: ${g.turn === g.you ? "you" : g.mode === "ai" ? "phone" : g.mode === "local" ? (g.turn === "x" ? "Player 1" : "Player 2") : g.opponentName}`;
  return `<div class="ar-wrap"><button data-arc="back">‹ Arcade</button><div class="ar-card"><b>Tic-Tac-Toe</b><p>${esc(status)}</p>${g.mode === "ai" && !g.over ? `<small>Difficulty: <button data-arc="level">${g.level === "hard" ? "Hard" : "Easy"}</button></small>` : g.mode === "room" ? `<small>${esc(g.opponentName || "Playmate")} · ${g.you === "x" ? "you are X" : "you are O"}</small>` : ""}</div>
    <div class="ar-board">${g.board.map((v,i) => `<button data-arc="cell" data-i="${i}" aria-label="Cell ${i+1}${v ? ": "+v : ", empty"}" ${v||g.over||g.waiting||g.turn!==g.you&&g.mode!=="local"?"disabled":""}>${esc(v.toUpperCase())}</button>`).join("")}</div>
    ${g.over ? `<button data-arc="restart">Play again</button>` : ""}${g.mode === "room" ? `<button data-arc="leave" class="red">Leave room game</button>` : ""}</div>`;
}
function snakeHtml() {
  return `<div class="ar-wrap"><button data-arc="back">‹ Arcade</button><div class="ar-card"><b>Snake</b><p>Score: <strong id="ar-snake-score">${snake ? snake.score : 0}</strong> · Best: ${scores().snakeBest}</p>${snake && snake.over ? `<b>Game over</b> <button data-arc="snake-new">Play again</button>` : ""}</div>
    <canvas class="ar-snake" id="ar-snake" width="280" height="280" aria-label="Snake board"></canvas><div class="ar-pad"><button data-arc="dir" data-dir="up">↑</button><button data-arc="dir" data-dir="left">←</button><button data-arc="dir" data-dir="down">↓</button><button data-arc="dir" data-dir="right">→</button></div><small>Arrow keys or buttons to steer.</small></div>`;
}
function codeHtml() {
  const g = game; if (!g || g.mode !== "code") return homeHtml();
  const completedDaily = g.daily && g.done && !g.guesses.length;
  return `<div class="ar-wrap"><button data-arc="back">‹ Arcade</button><div class="ar-card"><b>${g.daily ? "Daily Code" : "Codebreaker · ${g.digits} digits"}</b><p>Guess unique digits. ● = right digit and place; ◇ = right digit, different place.</p><small>${completedDaily ? "You already solved today's puzzle. Come back tomorrow." : g.done ? (g.guesses[0] && g.guesses[0].exact === g.digits ? "Solved!" : "No guesses left; code was " + g.secret) : `${g.limit-g.guesses.length} guesses left`}</small></div>${g.error ? `<small role="alert">${esc(g.error)}</small>` : ""}
    ${!g.done ? `<div class="ar-guess"><input id="arc-guess" inputmode="numeric" maxlength="${g.digits}" placeholder="${g.digits} different digits" aria-label="${g.digits} digit guess"><button data-arc="guess">Guess</button></div>` : `<button data-arc="start" data-game="${g.daily ? "daily" : "code"}" data-digits="${g.digits}">${g.daily ? "New daily" : "New code"}</button>`}
    <div class="ar-history">${g.guesses.map(x => `<div><code>${esc(x.value)}</code><span>● ${x.exact} · ◇ ${x.close}</span></div>`).join("") || "Your guesses appear here."}</div></div>`;
}
function memoryHtml() {
  const g = game; if (!g || g.mode !== "memory") return homeHtml();
  return `<div class="ar-wrap"><button data-arc="back">‹ Arcade</button><div class="ar-card"><b>Memory</b><p>${g.done ? `Solved in ${g.moves} turns!` : `Moves: ${g.moves} · Pairs: ${g.matched.length}/8`}</p></div><div class="ar-memory">${g.deck.map((v,i) => `<button data-arc="flip" data-i="${i}" aria-label="Card ${i+1}" ${g.matched.includes(i)||g.open.includes(i)||g.locked||g.done?"disabled":""}>${g.matched.includes(i)||g.open.includes(i)?v:"?"}</button>`).join("")}</div>${g.done ? `<button data-arc="start" data-game="memory">Play again</button>` : ""}</div>`;
}
function arcadeTitle() { return "Arcade"; }
// the phone's top-left button: inside a game it goes back to the Arcade menu instead of leaving the whole app
function arcadeBack() { return page === "home" ? null : { label: "‹ Arcade", attr: 'data-arc="back"' }; }
function arcadeBadge() { return inviteInbox.length; }
function arcadeBody() {
  const css = `<style>#pm-phone .ar-wrap{display:flex;flex-direction:column;gap:10px;padding-bottom:8px}#pm-phone .ar-intro,#pm-phone .ar-wrap p{margin:0;color:var(--muted);font-size:12px}#pm-phone .ar-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px}#pm-phone .ar-grid button{display:flex;flex-direction:column;align-items:flex-start;text-align:left;gap:4px;min-height:62px;border-radius:12px!important;background:#24121b!important}#pm-phone .ar-grid b{color:#fff}#pm-phone .ar-grid small{font-size:10px}#pm-phone .ar-card{padding:10px 12px;border:1px solid var(--line);border-radius:13px;background:#ffffff0b;display:flex;flex-direction:column;gap:6px}#pm-phone .ar-card>small{font-size:11px}#pm-phone .ar-card p{display:flex;justify-content:space-between;gap:8px}#pm-phone .ar-card p span{color:var(--dim)}#pm-phone .ar-score{border-top:1px solid var(--line);padding-top:8px;font-size:11px;color:var(--dim);font-variant-numeric:tabular-nums}#pm-phone .ar-invite{display:flex;align-items:center;gap:4px;flex-wrap:wrap;font-size:12px}#pm-phone .ar-invite span{flex:1;min-width:120px}#pm-phone .ar-board,#pm-phone .ar-memory{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;max-width:250px;margin:auto;width:100%}#pm-phone .ar-board button{height:68px;border-radius:14px!important;font-size:26px!important;font-weight:700}#pm-phone .ar-board button:disabled{opacity:1;color:#fff}#pm-phone .ar-board button:nth-child(odd){color:#f2b5c4}#pm-phone .ar-board button:nth-child(even){color:#e8c86a}#pm-phone .ar-board button[data-arc=cell]:disabled:empty{opacity:.5}#pm-phone .ar-players{display:flex;flex-wrap:wrap;gap:4px}#pm-phone .ar-memory{grid-template-columns:repeat(4,1fr);max-width:280px}#pm-phone .ar-memory button{height:52px;font-size:20px!important;border-radius:12px!important}#pm-phone .ar-guess{display:flex;gap:5px}#pm-phone .ar-guess input{width:135px!important;text-align:center;letter-spacing:.3em;font-variant-numeric:tabular-nums}#pm-phone .ar-history{display:flex;flex-direction:column;gap:5px;font-size:12px;color:var(--muted)}#pm-phone .ar-history>div{display:flex;justify-content:space-between;border-bottom:1px solid var(--line);padding:4px}#pm-phone .ar-snake{align-self:center;width:min(280px,100%);height:auto;border:1px solid var(--line);border-radius:12px;background:#140a10}#pm-phone .ar-pad{display:grid;grid-template-columns:repeat(4,1fr);gap:5px}#pm-phone .ar-pad button{height:38px;font-size:18px!important}#pm-phone .ar-wrap button.red{color:#ffc2c2}</style>`;
  let body = page === "ttt" ? tttHtml() : page === "snake" ? snakeHtml() : page === "code" ? codeHtml() : page === "memory" ? memoryHtml() : page === "prompts" ? promptHtml() : homeHtml();
  return css + body;
}
function arcadeMount(root) {
  const c = root && root.querySelector("#ar-snake"); if (!c) { snakeCanvas = null; clearInterval(snakeTimer); snakeTimer = null; return; }
  snakeCanvas = c; paintSnake();
  if (!snakeTimer) snakeTimer = setInterval(arcadeTick, 180);
}
function arcadeStop() { stopSnake(); }
function arcadeClick(d, root, redraw) {
  const a = d.arc, i = Number(d.i) || 0;
  if (a === "back") { const g = tttState(); if (g && g.mode === "room" && g.opponent) send("arcade", { a: "leave", id: g.id }, g.opponent); page = "home"; game = null; stopSnake(); redraw(); return true; }
  if (a === "start") {
    if (d.game === "ttt-ai") newTtt("ai");
    else if (d.game === "ttt-local") newTtt("local");
    else if (d.game === "snake") startSnake();
    else if (d.game === "code") codeStart(false, Number(d.digits) || 4);
    else if (d.game === "daily") codeStart(true);
    else if (d.game === "memory") newMemory();
    stopSnake(); redraw(); return true;
  }
  if (a === "roll") { showPrompts(); redraw(); return true; }
  if (a === "cell") {
    const g = tttState(); if (!g || g.over || g.waiting) return true;
    if (g.mode === "room" && g.turn !== g.you) return true;
    if (applyTttMove(i, g.turn)) {
      if (g.mode === "room" && !g.host) send("arcade", { a: "move", id: g.id, i }, g.opponent);
      else if (g.mode === "ai" && !g.over) { redraw(); setTimeout(() => { localAiMove(); notify(); }, 350); return true; }
      redraw();
    }
    return true;
  }
  if (a === "level") { const g = tttState(); if (g) g.level = g.level === "easy" ? "hard" : "easy"; redraw(); return true; }
  if (a === "restart") { const g = tttState(); if (g && g.mode === "room") { game = null; page = "home"; } else newTtt(g && g.mode || "ai", g && g.level || "easy"); redraw(); return true; }
  if (a === "invite") { sendInvite(Number(d.to), "ttt"); redraw(); return true; }
  if (a === "accept" || a === "decline") {
    const v = inviteInbox[i]; if (!v) return true;
    inviteInbox.splice(i, 1);
    if (a === "accept") { game = Object.assign(freshTtt("room"), { id: v.id, opponent: v.from, opponentName: v.name, you: "o", host: false, waiting: true }); page = "ttt"; send("arcade", { a: "accept", id: v.id }, v.from); }
    else send("arcade", { a: "decline", id: v.id }, v.from);
    redraw(); return true;
  }
  if (a === "leave") { const g = tttState(); if (g && g.mode === "room") send("arcade", { a: "leave", id: g.id }, g.opponent); game = null; page = "home"; redraw(); return true; }
  if (a === "guess") { codeGuess(root, redraw); return true; }
  if (a === "flip") {
    const g = game; if (!g || g.mode !== "memory" || g.locked || g.open.includes(i) || g.matched.includes(i) || g.done) return true;
    g.open.push(i);
    if (g.open.length === 2) { g.moves++; if (g.deck[g.open[0]] === g.deck[g.open[1]]) { g.matched.push(...g.open); g.open = []; if (g.matched.length === 16) { g.done = true; const a = scores(); a.memoryBest = !a.memoryBest ? g.moves : Math.min(a.memoryBest, g.moves); a.games++; save(); } }
      else { g.locked = true; setTimeout(() => { if (game === g) { g.open = []; g.locked = false; notify(); } }, 700); }
    }
    redraw(); return true;
  }
  if (a === "snake-new") { startSnake(); redraw(); return true; }
  if (a === "dir") { setDirection(d.dir); return true; }
  return false;
}
function setDirection(dir) {
  if (!["up", "down", "left", "right"].includes(dir)) return;
  if (dir === "up" && snakeDir !== "down" || dir === "down" && snakeDir !== "up" || dir === "left" && snakeDir !== "right" || dir === "right" && snakeDir !== "left") snakeNext = dir;
}
function arcadeKey(e, root, redraw) {
  if (page === "snake") { const k = { ArrowUp: "up", w: "up", ArrowDown: "down", s: "down", ArrowLeft: "left", a: "left", ArrowRight: "right", d: "right" }[e.key]; if (k) { setDirection(k); e.preventDefault(); return true; } }
  if (page === "code" && e.key === "Enter") { e.preventDefault(); codeGuess(root, redraw); return true; }
  return false;
}
function arcadeNotify(fn) { notify = typeof fn === "function" ? fn : () => {}; }
function arcadeSig() { return [page, game && game.mode, game && game.board && game.board.join(""), inviteInbox.length, snake && snake.score].join("|"); }
function onArcadeMsg(m, from) {
  if (!from || !Number.isInteger(Number(from)) || from === me() || !inRoom()) return;
  const act = String(m.a || ""), id = String(m.id || "").slice(0, 80);
  if (act === "invite" && m.g === "ttt" && /^[\w-]{4,80}$/.test(id)) {
    if (inviteInbox.length < 5 && !inviteInbox.some((x) => x.id === id)) inviteInbox.push({ id, from, name: nameOf(from) || "Playmate", at: now() });
    notify(); return;
  }
  const g = tttState(); if (!g || g.mode !== "room" || g.id !== id || Number(g.opponent) !== Number(from)) return;
  if (act === "decline" || act === "leave") { game = null; page = "home"; notify(); return; }
  if (act === "accept" && g.host && g.waiting) { g.waiting = false; g.opponentName = nameOf(from) || g.opponentName; shareState(); notify(); return; }
  if (act === "state" && !g.host && (g.waiting || g.turn !== g.you)) {
    const b = String(m.b || ""); if (!/^[xo ]{9}$/.test(b) || !["x", "o", "", "draw"].includes(m.w || "")) return;
    g.board = [...b].map((x) => x === " " ? "" : x); g.turn = ["x", "o"].includes(m.turn) ? m.turn : ""; g.winner = m.w || ""; g.over = !!g.winner; g.waiting = false; if (g.over) completeTtt(); notify(); return;
  }
  if (act === "move" && g.host && !g.waiting && !g.over && g.turn === "o") {
    const i = Number(m.i); if (!Number.isInteger(i) || i < 0 || i > 8 || g.board[i]) return;
    if (applyTttMove(i, "o")) { shareState(); notify(); }
  }
}
export { arcadeBack, arcadeTitle, arcadeBadge, arcadeBody, arcadeClick, arcadeKey, arcadeMount, arcadeStop, arcadeNotify, arcadeSig, onArcadeMsg };

