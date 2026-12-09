import { W, warn } from "../core/00-core.js";
import { dndOn } from "../advanced/18-scene-achievements.js";
import { S, save } from "../core/01-settings.js";
import { P, charOf } from "../game/02-game-helpers.js";
import { send as pmSend } from "../interaction/03-talking.js";
import { esc } from "../ui/14-page.js";
import { peers } from "../physical/09-room.js";
import { hook } from "../game/12-hooks.js";
import { drawPhone, openPhone, phoneState } from "./23-phone.js";
import { KEY_BEEP, klockBeep } from "../physical/31-chastity.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  MESSAGES (0.13): an instant messenger on the phone. It talks through the game's own friend beeps, so it follows the
//  game's friend rules: you can message friends who are online. Chats are kept in this browser only (localStorage,
//  "BnBPlaymates:msgs:<member number>"), never in ST, because ST is synced to your account.
//  Incoming: ServerSocket "AccountBeep". Sending: ServerSend("AccountBeep", { MemberNumber, BeepType: "", Message }).
//  Who's online: ServerSend("AccountQuery", { Query: "OnlineFriends" }) -> ServerSocket "AccountQueryResult".
//  Read receipts (0.14.1): every message carries an invisible tag (a message number in zero-width characters). When you open a chat,
//  your phone tells the sender "read up to number N" (a hidden room message if they are in your room, otherwise a beep with
//  BeepType \"BnBPMRead\", which the game is asked to hide). Needs Playmates on both sides; the setting \"Read receipts\" turns it off.
//  A message rings (tune + buzz + pop-up) unless Do not disturb is on, you're looking at that chat, or they're blocked.
// ════════════════════════════════════════════════════════════════════════════════════════════════
const TUNES = {
  chime: ["Chime", "sine", [[784, 0.11], [988, 0.11], [1319, 0.28]]],
  bubbles: ["Bubbles", "sine", [[660, 0.07], [880, 0.07], [1100, 0.07], [880, 0.15]]],
  purr: ["Purr", "triangle", [[220, 0.15], [262, 0.15], [220, 0.15], [330, 0.3]]],
  marimba: ["Marimba", "sine", [[523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.28]]],
  classic: ["Classic", "square", [[880, 0.12], [0, 0.05], [880, 0.12]]],
};
const CSS = `#pm-phone .mg-list{display:flex;flex-direction:column;gap:2px}
#pm-phone .mg-h{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--dim);padding:8px 6px 2px}
#pm-phone .ph-body button.mg-row{all:unset;box-sizing:border-box;cursor:pointer;display:flex;align-items:center;gap:10px;padding:8px 6px;border-radius:14px;color:var(--ink)}
#pm-phone .ph-body button.mg-row:hover,#pm-phone .ph-body button.mg-row:focus-visible{background:#ffffff12}
#pm-phone .ph-body button.mg-row:focus-visible{outline:2px solid var(--pink)}
#pm-phone .mg-av{position:relative;flex:none;width:40px;height:40px;border-radius:50%;display:grid;place-items:center;font:700 16px 'Bricolage Grotesque','Hanken Grotesk',system-ui,sans-serif;color:#fff;background:linear-gradient(145deg,#8d3550,#3d2447)}
#pm-phone .mg-dot{position:absolute;right:-1px;bottom:-1px;width:12px;height:12px;border-radius:50%;background:#7bd88f;box-shadow:0 0 0 2px #1d0e15}
#pm-phone .mg-main{flex:1;min-width:0;display:flex;flex-direction:column}
#pm-phone .mg-name{font-weight:600;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#pm-phone .mg-sub{color:var(--dim);font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#pm-phone .mg-n{flex:none;min-width:20px;height:20px;padding:0 6px;border-radius:10px;background:var(--gold);color:#2a1018;font:700 12px/20px 'Hanken Grotesk',system-ui,sans-serif;text-align:center}
#pm-phone .mg-empty{color:var(--dim);font-size:13px;padding:6px}
#pm-phone .mg-thread{display:flex;flex-direction:column;gap:6px;padding-bottom:4px}
#pm-phone .mg-b{max-width:84%;padding:7px 12px;border-radius:17px;overflow-wrap:anywhere;font-size:14px;line-height:1.35}
#pm-phone .mg-b.me{align-self:flex-end;background:linear-gradient(145deg,#c8566f,#8d3550);color:#fff;border-bottom-right-radius:5px}
#pm-phone .mg-b.they{align-self:flex-start;background:#ffffff18;border-bottom-left-radius:5px}
#pm-phone .mg-b i{display:block;font-style:normal;font-size:10px;opacity:.6;margin-top:1px}
#pm-phone .mg-note{align-self:center;color:var(--dim);font-size:12px;text-align:center;padding:2px 8px}
#pm-phone .mg-compose{flex:none;display:flex;gap:6px;padding:6px 12px 2px}
#pm-phone .mg-in{flex:1;min-width:0;font:14px 'Hanken Grotesk',system-ui,sans-serif;color:#fff;background:#ffffff12;border:1px solid var(--line);border-radius:999px;padding:8px 14px;outline:none}
#pm-phone .mg-in:focus{border-color:var(--pink)}
#pm-phone .mg-in:disabled{opacity:.5}
#pm-phone .mg-send{all:unset;cursor:pointer;flex:none;padding:0 14px;border-radius:999px;background:linear-gradient(145deg,#c8566f,#8d3550);color:#fff;font:700 13px/34px 'Hanken Grotesk',system-ui,sans-serif}
#pm-phone .mg-send:hover{filter:brightness(1.12)}
#pm-phone .mg-vol{display:inline-block;min-width:38px;text-align:center;color:var(--muted);font-weight:600;font-size:13px}
#pm-phone .mg-thread button{align-self:center}
#pm-phone .mg-ctl{border-top:1px solid var(--line);margin-top:8px;padding-top:8px}
#pm-phone .mg-st{align-self:flex-end;color:var(--dim);font-size:11px;margin:-3px 6px 0}
#pm-phone .mg-st.rd{color:var(--pink)}
#pm-toast{all:unset;box-sizing:border-box;position:fixed;top:14px;right:16px;z-index:2147483002;max-width:min(300px,calc(100vw - 32px));cursor:pointer;display:flex;flex-direction:column;gap:2px;padding:10px 14px;border-radius:18px;background:#2a1018f2;border:1px solid #c8566f88;color:#f7e9ec;box-shadow:0 8px 26px #000a;font:14px/1.35 'Hanken Grotesk',system-ui,sans-serif;animation:pm-toast .22s ease-out}
#pm-toast b{color:#fff}#pm-toast span{color:#f2d3da;overflow-wrap:anywhere}
@keyframes pm-toast{from{opacity:0;transform:translateY(-8px)}to{opacity:1;transform:none}}
@keyframes pm-ring{0%,100%{transform:translate(0,0) rotate(0)}15%{transform:translate(-3px,1px) rotate(-1.5deg)}30%{transform:translate(3px,-1px) rotate(1.5deg)}45%{transform:translate(-3px,0) rotate(-1deg)}60%{transform:translate(3px,1px) rotate(1deg)}75%{transform:translate(-2px,0)}}
#pm-phone.ring,#pm-phone-btn.ring{animation:pm-ring .5s ease-in-out 2}
@media (prefers-reduced-motion:reduce){#pm-phone.ring,#pm-phone-btn.ring,#pm-toast{animation:none}}`;

const MS = { data: null, dataKey: "", saveT: 0, thread: null, online: new Map(), onlineAt: 0, askedAt: 0, stick: false, lastSend: 0, sock: false, ctx: null, toastT: 0, wipe: 0, err: "" };
const bn = (x) => (S[x] === false ? false : true);
function ensureStyle() { if (!document.getElementById("pm-msg-style")) { const s = document.createElement("style"); s.id = "pm-msg-style"; s.textContent = CSS; document.head.appendChild(s); } }
const myMn = () => Number(P() && P().MemberNumber) || 0;
function data() {
  const mn = myMn(); if (!mn) return { threads: {} };
  const k = "BnBPlaymates:msgs:" + mn;
  if (MS.data && MS.dataKey === k) return MS.data;
  let d = null; try { d = JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { d = null; }
  if (!d || typeof d !== "object" || !d.threads || typeof d.threads !== "object") d = { threads: {} };
  MS.data = d; MS.dataKey = k; return d;
}
const threads = () => data().threads;
function saveMsgs() { clearTimeout(MS.saveT); MS.saveT = setTimeout(() => { if (MS.data) { try { localStorage.setItem(MS.dataKey, JSON.stringify(MS.data)); } catch (e) { /* storage full or blocked */ } } }, 800); }
const clean = (m) => String(m == null ? "" : m).replace(/[\u0000-\u001f\u007f\uE000-\uF8FF]/g, " ").replace(/\s+/g, " ").trim().slice(0, 600);
const blocked = (mn) => { const C = P() || {}; return [C.BlackList, C.GhostList].some((l) => Array.isArray(l) && l.includes(mn)); };
function nameOf(mn) {
  const t = threads()[mn]; if (t && t.name) return t.name;
  const o = MS.online.get(mn); if (o && o.name) return o.name;
  const fn = P() && P().FriendNames, n = fn instanceof Map ? fn.get(mn) : fn && fn[mn];
  return n ? String(n) : "#" + mn;
}
const fresh = () => MS.onlineAt > 0 && Date.now() - MS.onlineAt < 180000;
const hhmm = (t) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
function getThread(mn) { const th = threads(); return th[mn] || (th[mn] = { name: "", list: [], unread: 0, last: 0 }); }
function addMsg(mn, name, mine, x, extra) {
  const th = threads(), t = getThread(mn);
  if (name) t.name = name;
  t.list.push(Object.assign({ t: Date.now(), me: !!mine, x }, extra || {})); if (t.list.length > 120) t.list.splice(0, t.list.length - 120);
  t.last = Date.now();
  const ks = Object.keys(th); if (ks.length > 40) ks.sort((a, b) => th[a].last - th[b].last).slice(0, ks.length - 40).forEach((k) => delete th[k]);
  return t;
}
// the invisible message number: U+2063, 16 zero-width characters (U+200B = 0, U+200C = 1), U+2063
const RC = "BnBPMRead";
const encodeId = (n) => "\u2063" + (n & 0xffff).toString(2).padStart(16, "0").replace(/0/g, "\u200B").replace(/1/g, "\u200C") + "\u2063";
function decodeId(raw) {
  const m = /\u2063([\u200B\u200C]{16})\u2063\s*$/.exec(raw);
  return m ? { text: raw.slice(0, m.index), id: parseInt(m[1].replace(/\u200B/g, "0").replace(/\u200C/g, "1"), 2) || 0 } : { text: raw, id: 0 };
}

// ── tune, buzz, pop-up ──
function playTune(name, vol) {
  try {
    const AC = W.AudioContext || W.webkitAudioContext; if (!AC) return false;
    const v = Math.min(100, Math.max(0, Number(vol === undefined || vol === null ? 40 : vol))); if (!v) return false;
    const ctx = MS.ctx || (MS.ctx = new AC()); if (ctx.state === "suspended" && ctx.resume) ctx.resume();
    const [, type, seq] = TUNES[name] || TUNES.chime, peak = (v / 100) * (type === "square" ? 0.08 : 0.22);
    let t = ctx.currentTime + 0.03;
    for (const [f, d] of seq) {
      if (f) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.12); o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + d + 0.14); }
      t += d;
    }
    return true;
  } catch (e) { warn("tune:", e); return false; }
}
function buzz() {
  try { if (navigator.vibrate) navigator.vibrate([120, 70, 120]); } catch (e) { /* not a phone */ }
  for (const el of [document.getElementById("pm-phone"), document.getElementById("pm-phone-btn")]) if (el) { el.classList.remove("ring"); void el.offsetWidth; el.classList.add("ring"); setTimeout(() => el.classList.remove("ring"), 1300); }
}
function toast(mn, name, x) {
  ensureStyle();
  let el = document.getElementById("pm-toast");
  if (!el) {
    el = document.createElement("button"); el.id = "pm-toast"; el.type = "button";
    el.addEventListener("click", () => { const m = Number(el.dataset.mn); el.remove(); openPhone("messages"); openThread(m); });
    document.body.appendChild(el);
  }
  el.dataset.mn = String(mn); el.innerHTML = `<b>${esc(name)}</b><span>${esc(x.length > 90 ? x.slice(0, 89) + "…" : x)}</span>`;
  clearTimeout(MS.toastT); MS.toastT = setTimeout(() => { const t = document.getElementById("pm-toast"); if (t) t.remove(); }, 6500);
}
function ring(mn, name, x) {
  if (S.msgDnd || dndOn()) return;
  if (bn("msgSound")) playTune(S.msgTune, S.msgVolume);
  if (bn("msgVibrate")) buzz();
  if (bn("msgToast")) toast(mn, name, x);
}

// ── talking to the game ──
function onBeep(d) {
  try {
    if (d && d.BeepType === KEY_BEEP) { klockBeep(Number(d.MemberNumber), String(d.Message || "")); return; }
    if (!bn("msgOn") || !d) return;
    const mn = Number(d.MemberNumber);
    if (d.BeepType === RC) { const r = /^BnBPMRead:(\d{1,5})$/.exec(String(d.Message || "")); if (r && mn && mn !== myMn() && !blocked(mn)) gotRead(mn, Number(r[1])); return; }
    if (d.BeepType) return;
    const mk = decodeId(String(d.Message == null ? "" : d.Message)), x = clean(mk.text);
    if (!x || !mn || mn === myMn() || blocked(mn)) return;
    const ph = phoneState(), viewing = ph.open && ph.app === "messages" && MS.thread === mn;
    const t = addMsg(mn, String(d.MemberName || "").slice(0, 40), false, x);
    t.lastIn = mk.id ? { id: mk.id, sent: false } : null;
    if (!viewing) { t.unread = (t.unread || 0) + 1; ring(mn, t.name || nameOf(mn), x); } else MS.stick = true;
    saveMsgs(); drawPhone();
    if (viewing) seeThread();
  } catch (e) { warn("message:", e); }
}
// they read my messages up to number id: mark them and every earlier one of mine
function gotRead(mn, id) {
  if (S.msgReceipts === false) return;
  const t = threads()[mn]; if (!t) return;
  let idx = -1; for (let i = t.list.length - 1; i >= 0; i--) if (t.list[i].me && t.list[i].id === id) { idx = i; break; }
  if (idx < 0) return;
  const at = Date.now(); let ch = false; for (let i = 0; i <= idx; i++) if (t.list[i].me && !t.list[i].read) { t.list[i].read = at; ch = true; }
  if (ch) { saveMsgs(); drawPhone(); }
}
// I'm looking at this chat: the red dot and pop-up for it go away, and the sender is told I've read it
function receiptFor(mn, t) {
  if (!t || S.msgReceipts === false || !t.lastIn || t.lastIn.sent) return;
  try { if (typeof document !== "undefined" && document.visibilityState === "hidden") return; } catch (e) { /* fine */ }
  t.lastIn.sent = true; saveMsgs();
  const id = t.lastIn.id;
  try {
    if (peers.has(mn) && charOf(mn)) pmSend("msgRead", { id }, mn);
    else if (typeof W.ServerSend === "function") W.ServerSend("AccountBeep", { MemberNumber: mn, BeepType: RC, Message: RC + ":" + id });
  } catch (e) { warn("receipt:", e); }
}
function seeThread() {
  const mn = MS.thread, ph = phoneState(); if (!mn || !ph.open || ph.app !== "messages") return false;
  const t = threads()[mn];
  const el = document.getElementById("pm-toast"); if (el && Number(el.dataset.mn) === mn) { clearTimeout(MS.toastT); el.remove(); }
  if (t && t.unread) { t.unread = 0; saveMsgs(); drawPhone(); }
  receiptFor(mn, t);
  return true;
}
function onQueryResult(d) {
  if (!d || d.Query !== "OnlineFriends" || !Array.isArray(d.Result)) return;
  MS.online = new Map(d.Result.filter((r) => r && Number(r.MemberNumber)).map((r) => [Number(r.MemberNumber), { name: String(r.MemberName || ""), room: r.Private ? "" : String(r.ChatRoomName || "") }]));
  MS.onlineAt = Date.now();
  const ph = phoneState(); if (ph.open && ph.app === "messages") drawPhone();
}
function queryOnline(force) {
  const t = Date.now(); if (t - MS.askedAt < (force ? 4000 : 30000)) return;
  MS.askedAt = t; try { if (typeof W.ServerSend === "function") W.ServerSend("AccountQuery", { Query: "OnlineFriends" }); } catch (e) { warn("online query:", e); }
}
// called every few seconds from the main clock
function msgSync() {
  ensureStyle();
  const s = W.ServerSocket;
  if (!MS.sock && s && typeof s.on === "function") { s.on("AccountBeep", onBeep); s.on("AccountQueryResult", onQueryResult); MS.sock = true; }
  if (!MS.hooked) { MS.hooked = true; try { hook("ServerAccountBeep", 0, (args, next) => { const d = args && args[0]; if (d && (d.BeepType === RC || d.BeepType === KEY_BEEP)) return undefined; return next(args); }); } catch (e) { warn("receipt hook:", e); } }
  const ph = phoneState(); if (ph.open && ph.app === "messages") { queryOnline(false); seeThread(); }
  if (MS.wipe && Date.now() > MS.wipe) { MS.wipe = 0; if (ph.open && ph.app === "messages") drawPhone(); }
}

// ── what the phone draws ──
const msgBadge = () => Object.values(threads()).reduce((s, t) => s + (Number(t.unread) || 0), 0);
const msgInThread = () => MS.thread !== null;
const msgTitle = () => (MS.thread ? nameOf(MS.thread) : "Messages");
const msgBack = () => (MS.thread ? { label: "‹ Messages", attr: 'data-msg="back"' } : { label: "‹ Home", attr: 'data-home="1"' });
function msgStick() { const s = MS.stick; MS.stick = false; return s; }
function friendRows() {
  const C = P() || {}, th = threads(), set = new Set();
  for (const m of Array.isArray(C.FriendList) ? C.FriendList : []) set.add(Number(m));
  for (const m of Object.keys(th)) set.add(Number(m));
  for (const m of MS.online.keys()) set.add(m);
  set.delete(myMn()); set.delete(0);
  return [...set].filter((m) => !blocked(m)).map((m) => ({ mn: m, name: nameOf(m), on: MS.online.has(m), room: (MS.online.get(m) || {}).room || "", t: th[m] || null }))
    .sort((a, b) => (b.t ? b.t.unread || 0 : 0) - (a.t ? a.t.unread || 0 : 0) || (a.on === b.on ? 0 : a.on ? -1 : 1) || (b.t ? b.t.last : 0) - (a.t ? a.t.last : 0) || a.name.localeCompare(b.name));
}
function rowHtml(f) {
  const last = f.t && f.t.list.length ? f.t.list[f.t.list.length - 1] : null, un = f.t ? f.t.unread || 0 : 0;
  const sub = last ? (last.me ? "You: " : "") + last.x : f.on ? (f.room ? "in " + f.room : "online") : "offline";
  return `<button class="mg-row" data-msg="open" data-mn="${f.mn}" aria-label="${esc(f.name)}${f.on ? ", online" : ""}${un ? ", " + un + " unread" : ""}"><span class="mg-av">${esc(f.name.replace(/^#/, "").charAt(0).toUpperCase() || "?")}${f.on ? '<i class="mg-dot"></i>' : ""}</span><span class="mg-main"><span class="mg-name">${esc(f.name)}</span><span class="mg-sub">${esc(sub)}</span></span>${un ? `<span class="mg-n">${un > 99 ? "99+" : un}</span>` : ""}</button>`;
}
function controlsHtml() {
  const tune = (TUNES[S.msgTune] || TUNES.chime)[0], vol = Number(S.msgVolume === undefined ? 40 : S.msgVolume);
  return `<div class="mg-ctl"><small>Messages go as the game's friend beeps, so they reach friends who are online. Chats stay in this browser.</small>
    <button data-msg="dnd">Do not disturb: ${S.msgDnd ? "on" : "off"}</button><button data-msg="sound">Tune: ${bn("msgSound") ? "on" : "off"}</button><button data-msg="tune">${esc(tune)}</button><button data-msg="play">▶ Play</button>
    <button data-msg="vol" data-d="-10">Vol −</button><span class="mg-vol">${vol}%</span><button data-msg="vol" data-d="10">Vol +</button>
    <button data-msg="vib">Vibrate: ${bn("msgVibrate") ? "on" : "off"}</button><button data-msg="wipe" class="red">${MS.wipe ? "Really delete everything?" : "Delete all chats"}</button></div>`;
}
function listHtml() {
  if (!bn("msgOn")) return `<p class="mg-empty">Messages are switched off. Turn them on with <b>Messages</b> on the Consent page.</p>`;
  const rows = friendRows(), on = rows.filter((f) => f.on), off = rows.filter((f) => !f.on);
  let h = `<div class="mg-list">`;
  if (!rows.length) h += `<p class="mg-empty">No friends to message yet. Add friends in the game's Friends screen and they'll show up here.</p>`;
  if (on.length) h += `<div class="mg-h">Online</div>` + on.map(rowHtml).join("");
  if (off.length) h += `<div class="mg-h">${fresh() ? "Offline" : "Friends"}</div>` + off.slice(0, 60).map(rowHtml).join("");
  return h + `</div>` + controlsHtml();
}
const stateHtml = (m) => `<div class="mg-st${m.read ? " rd" : ""}" role="status">${m.read ? "Read " + esc(hhmm(m.read)) : m.st === "unsure" ? "Sent (the game reported an error)" : "Sent"}</div>`;
function threadHtml() {
  const t = threads()[MS.thread], list = t ? t.list : [], off = fresh() && !MS.online.has(MS.thread);
  let h = `<div class="mg-thread">`;
  if (!list.length) h += `<p class="mg-note">Say hi to ${esc(nameOf(MS.thread))}.</p>`;
  h += list.map((m, i) => `<div class="mg-b ${m.me ? "me" : "they"}">${esc(m.x)}<i>${esc(hhmm(m.t))}</i></div>` + (i === list.length - 1 && m.me ? stateHtml(m) : "")).join("");
  if (off) h += `<p class="mg-note">${esc(nameOf(MS.thread))} is offline. Messages only reach friends who are online.</p>`;
  if (MS.err) h += `<p class="mg-note">${esc(MS.err)}</p>`;
  if (list.length) h += `<button data-msg="clear" class="dim">Clear this chat</button>`;
  return h + `</div>`;
}
function msgBody() { ensureStyle(); return MS.thread ? threadHtml() : listHtml(); }
function msgFoot() {
  if (!MS.thread) return "";
  const off = fresh() && !MS.online.has(MS.thread);
  return `<div class="mg-compose"><input id="pm-msg-in" class="mg-in" data-th="${MS.thread}" maxlength="300" autocomplete="off" placeholder="${off ? "Offline right now" : "Message " + esc(nameOf(MS.thread))}"${off ? " disabled" : ""}><button class="mg-send" data-msg="send" aria-label="Send">Send</button></div>`;
}

// ── actions ──
function openThread(mn) {
  MS.thread = mn; MS.err = ""; const t = threads()[mn]; if (t) t.unread = 0;
  MS.stick = true; queryOnline(true); saveMsgs(); drawPhone(); seeThread();
  const i = document.getElementById("pm-msg-in"); if (i && !i.disabled) i.focus();
}
function send() {
  const inp = document.getElementById("pm-msg-in"), mn = MS.thread; if (!inp || !mn) return;
  const x = clean(inp.value); if (!x) return;
  const t0 = Date.now(); if (t0 - MS.lastSend < 600) return; MS.lastSend = t0;
  if (typeof W.ServerSend !== "function") { MS.err = "Messages need the game's server connection."; drawPhone(); return; }
  // The beep is handed to the game first. If the game (or another add-on watching it) complains afterwards, the beep has very
  // likely gone out anyway, so the message still goes in the chat and the reason is shown instead of being thrown away.
  const tt = getThread(mn), id = (tt.seq = ((Number(tt.seq) || 0) % 65534) + 1), wire = S.msgReceipts === false ? x : x + encodeId(id);
  let why = "";
  try { W.ServerSend("AccountBeep", { MemberNumber: mn, BeepType: "", Message: wire }); } catch (e) { warn("send:", e); why = String((e && e.message) || e).slice(0, 90); }
  MS.err = why ? "The game reported an error while sending (" + why + "). It may still have gone through." : "";
  addMsg(mn, "", true, x, { id, st: why ? "unsure" : "sent" }); inp.value = ""; saveMsgs(); MS.stick = true; drawPhone();
  const i = document.getElementById("pm-msg-in"); if (i && !i.disabled) i.focus();
}
// send one message without the chat box (used by the Key app's begging button). Returns { ok, why }
function msgSendTo(mn, text) {
  const x = clean(text); mn = Number(mn);
  if (!x || !mn) return { ok: false, why: "Nothing to send." };
  if (typeof W.ServerSend !== "function") return { ok: false, why: "Messages need the game's server connection." };
  const t0 = Date.now(); if (t0 - MS.lastSend < 600) return { ok: false, why: "One moment." }; MS.lastSend = t0;
  const tt = getThread(mn), id = (tt.seq = ((Number(tt.seq) || 0) % 65534) + 1), wire = S.msgReceipts === false ? x : x + encodeId(id);
  let why = "";
  try { W.ServerSend("AccountBeep", { MemberNumber: mn, BeepType: "", Message: wire }); } catch (e) { warn("send:", e); why = String((e && e.message) || e).slice(0, 90); }
  addMsg(mn, "", true, x, { id, st: why ? "unsure" : "sent" }); saveMsgs(); drawPhone();
  return { ok: true, why };
}
function msgClick(ds) {
  const a = ds.msg;
  if (a === "open") { openThread(Number(ds.mn)); return; }
  if (a === "back") { MS.thread = null; MS.err = ""; drawPhone(); return; }
  if (a === "send") { send(); return; }
  if (a === "clear") { const th = threads(); if (MS.thread && th[MS.thread]) th[MS.thread].list = []; saveMsgs(); drawPhone(); return; }
  if (a === "dnd") S.msgDnd = !S.msgDnd;
  else if (a === "sound") S.msgSound = !bn("msgSound");
  else if (a === "vib") { S.msgVibrate = !bn("msgVibrate"); if (S.msgVibrate) buzz(); }
  else if (a === "tune") { const k = Object.keys(TUNES), i = k.indexOf(S.msgTune); S.msgTune = k[(i + 1) % k.length]; playTune(S.msgTune, S.msgVolume); }
  else if (a === "play") playTune(S.msgTune, S.msgVolume);
  else if (a === "vol") { S.msgVolume = Math.min(100, Math.max(0, (Number(S.msgVolume === undefined ? 40 : S.msgVolume) || 0) + Number(ds.d))); playTune(S.msgTune, S.msgVolume); }
  else if (a === "wipe") { if (MS.wipe && Date.now() < MS.wipe) { data().threads = {}; saveMsgs(); MS.wipe = 0; MS.thread = null; } else MS.wipe = Date.now() + 5000; }
  save(); drawPhone();
}
const msgEnter = () => send();
const msgOpened = () => { queryOnline(true); seeThread(); };   // the phone calls this when you open the app (a chat left open is seen again right away)
export { msgSendTo, friendRows as msgFriends, nameOf as msgName, TUNES, gotRead as msgReadIn, msgOpened, msgBadge, msgInThread, msgTitle, msgBack, msgStick, msgBody, msgFoot, msgClick, msgEnter, msgSync, playTune };
