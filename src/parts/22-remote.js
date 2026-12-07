import { DAY, HOUR, MIN, clamp, now } from "./00-core.js";
import { S, ST, freshRemote, save } from "./01-settings.js";
import { allowed, charOf, me, nameOf } from "./02-game-helpers.js";
import { local, send } from "./03-talking.js";
import { myToys, toyActs } from "./06-toys.js";
import { helloSoon, peers } from "./09-room.js";
import { esc, refreshPage } from "./14-page.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  REMOTE CONTROL (0.11.0): other players work your crafted toys, only as far as YOU allow.
//   · what you allow: who, which actions, which toys, a rate limit, people you always allow or never allow, timed grants
//   · asking: someone asks, you answer from the Remote window (30 min / 2 h / until you take it back / no)
//   · locks: an owner, lover or whitelisted person can ask to lock these settings. You have to accept.
//       Normal: you can take control back whenever you like.   Hardcore: after a 7-day wait you can't, unless they let you.
//   · the safeword always works: it pauses all remote control for an hour. Nothing here can stop that.
// ════════════════════════════════════════════════════════════════════════════════════════════════
const RC_ACTS = ["buzz", "thrust", "inflate", "deflate", "squirt", "pump", "leak", "climax"];
const RC_NAME = { buzz: "Vibrate", thrust: "Thrust", inflate: "Inflate", deflate: "Deflate", squirt: "Squirt", pump: "Pump", leak: "Leak", climax: "Forced orgasm" };
const RC_WHO = [["none", "Nobody"], ["owner", "Owner and lovers"], ["whitelist", "Whitelist, owner, lovers"], ["friends", "Friends and up"], ["everyone", "Everyone (not blocked)"]];
const RC_PRESETS = { look: ["Look only", []], gentle: ["Gentle", ["buzz"]], most: ["All but orgasm", RC_ACTS.filter((a) => a !== "climax")], all: ["Everything", RC_ACTS] };
const RC_WHY = { consent: "their settings don't allow you", act: "that action is switched off", toy: "that toy is off limits", paused: "remote control is paused right now", rate: "slow down", off: "remote control is off" };
const HARD_WAIT = 7 * DAY;
const R = () => { const r = ST.remote; return r && r.holds && r.grants && r.asks ? r : (ST.remote = Object.assign(freshRemote(), r || {})); };   // one live object: never hand out copies
const ints = (a) => (Array.isArray(a) ? a : []).map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 30);
const days = (ms) => (ms >= DAY ? Math.ceil(ms / DAY) + " day" + (Math.ceil(ms / DAY) === 1 ? "" : "s") : ms >= HOUR ? Math.ceil(ms / HOUR) + " h" : Math.max(1, Math.ceil(ms / MIN)) + " min");

// ── locks ──
const lockOf = () => R().lock;
const hardOn = (L) => !!L && L.mode === "hardcore" && now() >= L.activeAt;
const remoteLocked = () => !!lockOf();
const canTakeBack = () => { const L = lockOf(); return !L || !hardOn(L) || now() < (L.resetOkUntil || 0); };
function lockText() {
  const L = lockOf(); if (!L) return "Not locked. You decide all of this yourself.";
  if (L.mode === "normal") return L.byName + " has locked these settings (normal mode). You can take control back whenever you like.";
  if (now() < L.activeAt) return L.byName + " asked for hardcore mode. It starts in " + days(L.activeAt - now()) + ". Until then these settings are locked, but you can still take control back.";
  if (now() < (L.resetOkUntil || 0)) return "Hardcore mode is on, but " + L.byName + " is letting you reset for another " + days(L.resetOkUntil - now()) + ".";
  return "Hardcore mode is on. Only " + L.byName + " can release you. (The safeword still pauses all remote control for an hour.)";
}

// ── the access decision, run on the wearer's side for every toy command ──
const rcRate = new Map();
function remoteCan(from, ty, act) {
  if (!S.on || !S.allowToys) return "off";
  if (now() < R().pauseUntil) return "paused";
  if (!RC_ACTS.includes(act) || !(S.remoteActs || []).includes(act)) return "act";
  if ((S.remoteToyOff || []).includes(ty.key)) return "toy";
  if (S.blacklist.includes(from) || (S.remoteDeny || []).includes(from)) return "consent";
  const g = R().grants[from];
  let ok = !!g && (g === 1 || g > now());
  if (!ok && from === ty.crafter && S.remoteCrafter) ok = true;
  if (!ok && S.remoteWho !== "none") ok = (S.remoteAllow || []).includes(from) || allowed(from, S.remoteWho);
  if (!ok) return "consent";
  const t = now(), a = (rcRate.get(from) || []).filter((x) => t - x < MIN);
  if (a.length >= clamp(Number(S.remoteMax) || 10, 1, 60)) return "rate";
  a.push(t); rcRate.set(from, a); return "";
}
function applyPatch(p) {
  if (!p || typeof p !== "object") return;
  if (RC_WHO.some(([v]) => v === p.who)) S.remoteWho = p.who;
  if (Array.isArray(p.acts)) S.remoteActs = RC_ACTS.filter((a) => p.acts.includes(a));
  if (typeof p.crafter === "boolean") S.remoteCrafter = p.crafter;
  if (Number.isFinite(Number(p.max))) S.remoteMax = clamp(Math.round(Number(p.max)), 1, 60);
  if (Array.isArray(p.allow)) S.remoteAllow = ints(p.allow);
  if (Array.isArray(p.deny)) S.remoteDeny = ints(p.deny);
  if (Array.isArray(p.toyOff)) S.remoteToyOff = p.toyOff.map((x) => String(x).slice(0, 40)).slice(0, 12);
  save(); helloSoon(true);
}
const rcSummary = () => ({ a: (S.remoteActs || []).filter((x) => RC_ACTS.includes(x)), who: S.remoteWho, lock: lockOf() ? (hardOn(lockOf()) ? "hardcore" : lockOf().mode) : null, paused: now() < R().pauseUntil });
function cleanRc(o) {
  if (!o || typeof o !== "object") return null;
  return { a: (Array.isArray(o.a) ? o.a : []).filter((x) => RC_ACTS.includes(x)), who: RC_WHO.some(([v]) => v === o.who) ? o.who : "friends", lock: o.lock === "normal" || o.lock === "hardcore" ? o.lock : null, paused: !!o.paused };
}

// ── messages from other Playmates players ──
function remoteMsg(m, from) {
  const r = R(), name = nameOf(from);
  switch (m.t) {
    case "rcAsk":   // someone asks to work my toys
      if (!S.on || !S.allowToys || S.blacklist.includes(from) || (S.remoteDeny || []).includes(from)) break;
      r.asks[from] = { at: now(), name }; save();
      local(name + " asks to work your toys. Answer in the Remote window: /pm remote"); break;
    case "rcAnswer": local(name + (m.ok ? " lets you work their toys" + (m.mins ? " for " + days(m.mins * MIN) : "") + "." : " said no.")); break;
    case "rcLockReq": {   // someone asks to lock my remote settings
      const mode = m.mode === "hardcore" ? "hardcore" : "normal";
      if (!S.on || !allowed(from, S.remoteLockFrom || "owner") || S.blacklist.includes(from)) { send("rcLockAck", { ok: false, why: "your settings don't allow it" }, from); break; }
      if (r.lock && r.lock.by !== from) { send("rcLockAck", { ok: false, why: "already locked by someone else" }, from); break; }
      r.pending = { by: from, name, mode, at: now() }; save();
      local(name + " asks to lock your remote settings (" + mode + "). Accept or decline in the Remote window: /pm remote"); break;
    }
    case "rcLockAck":
      if (m.ok) { r.holds[from] = { name, mode: m.mode === "hardcore" ? "hardcore" : "normal", at: now(), activeAt: Number(m.activeAt) || now() }; save(); local(name + " accepted. You now control their remote settings (" + r.holds[from].mode + ")."); }
      else local(name + " didn't accept the lock" + (m.why ? ": " + String(m.why).slice(0, 60) : "") + "."); break;
    case "rcSet": if (r.lock && r.lock.by === from) { applyPatch(m.patch); local(name + " changed your remote settings."); } break;
    case "rcRelease": if (r.lock && r.lock.by === from) { r.lock = null; save(); local(name + " released you. Your remote settings are yours again."); } break;
    case "rcResetOk": if (r.lock && r.lock.by === from) { r.lock.resetOkUntil = now() + clamp(Number(m.hours) || 24, 1, 168) * HOUR; save(); local(name + " is letting you reset your remote settings for " + days(r.lock.resetOkUntil - now()) + "."); } break;
    case "rcEnd": if (r.holds[from]) { delete r.holds[from]; save(); local(name + " took control of their remote settings back."); } break;
  }
  drawRemote(); refreshPage();
}

// ── things the wearer or the controller does ──
function rcDo(d) {
  const r = R(), mn = Number(d.mn) || 0, L = lockOf();
  const guard = () => { if (L) { local("These settings are locked by " + L.byName + ". Take control back first" + (canTakeBack() ? "." : ", which hardcore mode doesn't allow right now.")); return false; } return true; };
  switch (d.do) {
    case "rcAct": if (!guard()) return; { const a = d.act; if (!RC_ACTS.includes(a)) return; const cur = S.remoteActs || []; S.remoteActs = cur.includes(a) ? cur.filter((x) => x !== a) : RC_ACTS.filter((x) => x === a || cur.includes(x)); save(); helloSoon(); } break;
    case "rcToy": if (!guard()) return; { const k = String(d.key || ""), cur = S.remoteToyOff || []; S.remoteToyOff = cur.includes(k) ? cur.filter((x) => x !== k) : cur.concat([k]).slice(0, 12); save(); } break;
    case "rcAllow": { const a = r.asks[mn]; delete r.asks[mn]; const mins = Number(d.min) || 0; r.grants[mn] = mins ? now() + mins * MIN : 1; save(); send("rcAnswer", { ok: true, mins }, mn); local("Allowed " + (a ? a.name : nameOf(mn)) + (mins ? " for " + days(mins * MIN) : " until you take it back") + "."); break; }
    case "rcDeny": delete r.asks[mn]; save(); send("rcAnswer", { ok: false }, mn); break;
    case "rcRevoke": delete r.grants[mn]; save(); break;
    case "rcAccept": { const P0 = r.pending; if (!P0) return; r.lock = { by: P0.by, byName: P0.name, mode: P0.mode, at: now(), activeAt: P0.mode === "hardcore" ? now() + HARD_WAIT : now(), resetOkUntil: 0 }; r.pending = null; save();
      send("rcLockAck", { ok: true, mode: P0.mode, activeAt: r.lock.activeAt }, P0.by); local(P0.mode === "hardcore" ? "Locked. Hardcore mode starts in 7 days; until then you can still take control back." : "Locked (normal mode). You can take control back any time."); break; }
    case "rcDecline": { const P0 = r.pending; r.pending = null; save(); if (P0) send("rcLockAck", { ok: false, why: "declined" }, P0.by); break; }
    case "rcTakeBack": { if (!L) return; if (!canTakeBack()) { local("Hardcore mode is on: only " + L.byName + " can release you. (Safeword still pauses everything.)"); return; } send("rcEnd", {}, L.by); r.lock = null; save(); helloSoon(); local("You took control of your remote settings back."); break; }
    case "rcPause": r.pauseUntil = now() + HOUR; r.grants = {}; save(); helloSoon(); local("Remote control paused for an hour; all timed access cleared."); break;
    case "rcResume": r.pauseUntil = 0; save(); helloSoon(); local("Remote control is back on, with your settings."); break;
    // as the controller or a guest
    case "rcAsk": send("rcAsk", {}, mn); local("Asked " + nameOf(mn) + " for access to their toys."); break;
    case "rcLockReq": send("rcLockReq", { mode: d.mode === "hardcore" ? "hardcore" : "normal" }, mn); local("Asked " + nameOf(mn) + " to lock their remote settings (" + (d.mode === "hardcore" ? "hardcore" : "normal") + ")."); break;
    case "rcPreset": if (r.holds[mn] && RC_PRESETS[d.id]) send("rcSet", { patch: { acts: RC_PRESETS[d.id][1] } }, mn); break;
    case "rcWho": if (r.holds[mn] && RC_WHO.some(([v]) => v === d.v)) { send("rcSet", { patch: { who: d.v } }, mn); const pr = peers.get(mn); if (pr && pr.rc) pr.rc.who = d.v; } break;
    case "rcClimax": { const pr = peers.get(mn), cur = pr && pr.rc ? pr.rc.a : []; if (r.holds[mn]) { const acts = cur.includes("climax") ? cur.filter((x) => x !== "climax") : cur.concat(["climax"]); send("rcSet", { patch: { acts } }, mn); if (pr && pr.rc) pr.rc.a = acts; } break; }
    case "rcResetOk": if (r.holds[mn]) { send("rcResetOk", { hours: 24 }, mn); local("Told " + nameOf(mn) + " they may reset for 24 hours."); } break;
    case "rcRelease": if (r.holds[mn]) { send("rcRelease", {}, mn); delete r.holds[mn]; save(); } break;
    case "rcUse": send("toy", { key: d.key, act: d.act }, mn); break;
  }
  drawRemote(); refreshPage();
}

// ── the settings page (Rules → Remote control) ──
function remoteStatusHtml() {
  const r = R(), L = lockOf(), paused = now() < r.pauseUntil;
  const b = (label, attrs, cls) => `<button class="pm-b ${cls || ""}" ${attrs}>${esc(label)}</button>`;
  return `<div class="pm-card"><h3>Lock</h3><div class="pm-sub" style="margin:0 0 10px">${esc(lockText())}</div><div class="pm-btns">${L ? b("Take control back", 'data-do="rcTakeBack"', canTakeBack() ? "" : "dim") : ""}${b("Open the remote", 'data-do="rcOpen"')}${paused ? b("Resume remote control", 'data-do="rcResume"') : b("Pause remote control for an hour", 'data-do="rcPause"')}</div></div>`;
}
function remoteActsHtml() {
  const cur = S.remoteActs || [], L = remoteLocked(), toys = myToys(), off = S.remoteToyOff || [];
  return `<div class="pm-card"><h3>What others can make your toys do</h3><div class="pm-btns">${RC_ACTS.map((a) => `<button class="pm-b ${cur.includes(a) ? "" : "dim"}" data-do="rcAct" data-act="${a}" aria-pressed="${cur.includes(a)}" ${L ? "disabled" : ""}>${esc(RC_NAME[a])}${cur.includes(a) ? "" : " (off)"}</button>`).join("")}</div>
    <div class="pm-sub" style="margin:10px 0 0">Forced orgasm is off until you switch it on. A toy's own limits (inflation caps and so on) still apply.</div></div>
  <div class="pm-card"><h3>Your toys</h3>${toys.length ? toys.map((t) => `<div class="pm-row"><div class="pm-l"><b>${esc(t.label)}</b><small>${esc(toyActs(t).join(", "))}</small></div><button class="pm-b sm ${off.includes(t.key) ? "dim" : ""}" data-do="rcToy" data-key="${esc(t.key)}" ${L ? "disabled" : ""}>${off.includes(t.key) ? "Off limits" : "Others can use it"}</button></div>`).join("") : `<div class="pm-sub">No crafted toys on you right now.</div>`}</div>`;
}
const remotePageExtras = () => remoteStatusHtml() + remoteActsHtml();

// ── the mini window: /pm remote ──
let rbox = null;
const RCSS = `#pm-remote{--bg:#1d0e15;--ink:#f7e9ec;--muted:#d9bcc3;--dim:#a98893;--line:#4a2430;--pink:#f2b5c4;--rose:#c8566f;--gold:#e8c86a;--red:#b44a5f;
 position:fixed;right:16px;bottom:16px;width:min(340px,92vw);max-height:min(640px,86vh);z-index:2147483001;background:var(--bg);color:var(--ink);border:1px dashed #5a2f3b;border-radius:18px;box-shadow:0 12px 40px #000c;display:flex;flex-direction:column;font:14px/1.4 'Hanken Grotesk',system-ui,sans-serif}
#pm-remote *{box-sizing:border-box}
#pm-remote .rc-h{display:flex;align-items:center;justify-content:space-between;padding:12px 14px 8px;font:700 17px 'Bricolage Grotesque','Hanken Grotesk',system-ui,sans-serif;color:#fff}
#pm-remote .rc-b{padding:4px 14px 14px;overflow:auto;display:flex;flex-direction:column;gap:10px}
#pm-remote .rc-s{border-top:1px solid var(--line);padding-top:10px}
#pm-remote .rc-s h4{margin:0 0 6px;font-size:14px;color:#fff}
#pm-remote small{display:block;color:var(--dim)}
#pm-remote .rc-t{margin-left:6px;color:var(--gold);font-size:12px}
#pm-remote button{font:600 13px 'Hanken Grotesk',system-ui,sans-serif;color:var(--ink);background:#2e1520;border:1px solid var(--line);border-radius:999px;padding:5px 11px;margin:3px 4px 0 0;cursor:pointer}
#pm-remote button:hover{border-color:var(--pink)}#pm-remote button:disabled,#pm-remote button.dim{opacity:.5}
#pm-remote button.red{color:#ffc2c2;border-color:var(--red)}`;
function remoteHtml() {
  const r = R(), L = lockOf(), out = [], btn = (label, attrs, cls) => `<button ${cls ? `class="${cls}" ` : ""}${attrs}>${esc(label)}</button>`;
  for (const [mn, a] of Object.entries(r.asks)) out.push(`<div class="rc-s"><b>${esc(a.name)}</b> asks to work your toys.<div>${btn("30 min", `data-do="rcAllow" data-mn="${mn}" data-min="30"`)}${btn("2 hours", `data-do="rcAllow" data-mn="${mn}" data-min="120"`)}${btn("Until I take it back", `data-do="rcAllow" data-mn="${mn}" data-min="0"`)}${btn("No", `data-do="rcDeny" data-mn="${mn}"`, "red")}</div></div>`);
  if (r.pending) out.push(`<div class="rc-s"><b>${esc(r.pending.name)}</b> asks to lock your remote settings (${r.pending.mode}).<small>${r.pending.mode === "hardcore" ? "Hardcore starts after 7 days. After that you can't take control back unless they let you. The safeword always pauses everything." : "You can take control back any time."}</small><div>${btn("Accept", 'data-do="rcAccept"')}${btn("Decline", 'data-do="rcDecline"', "red")}</div></div>`);
  if (L) out.push(`<div class="rc-s"><h4>Your settings are locked</h4><small>${esc(lockText())}</small><div>${btn("Take control back", 'data-do="rcTakeBack"', canTakeBack() ? "" : "dim")}</div></div>`);
  const paused = now() < r.pauseUntil;
  out.push(`<div class="rc-s"><h4>Your toys</h4><small>${paused ? "Remote control is paused." : "Who: " + esc((RC_WHO.find(([v]) => v === S.remoteWho) || [0, "?"])[1]) + ". Change it on the Remote control page."}</small><div>${paused ? btn("Resume", 'data-do="rcResume"') : btn("Pause for an hour", 'data-do="rcPause"', "red")}</div></div>`);
  for (const [mn, g] of Object.entries(r.grants)) if (g === 1 || g > now()) out.push(`<div class="rc-s"><b>${esc(nameOf(Number(mn)))}</b> can work your toys${g === 1 ? "" : " for " + days(g - now())}. ${btn("Take it back", `data-do="rcRevoke" data-mn="${mn}"`)}</div>`);
  const list = [...peers.entries()].filter(([mn]) => charOf(mn));
  out.push(`<div class="rc-s"><h4>People here</h4>${list.length ? "" : "<small>Nobody here runs Playmates.</small>"}</div>`);
  for (const [mn, p] of list) {
    const rc = p.rc, hold = r.holds[mn], toys = p.toys || [];
    out.push(`<div class="rc-s"><b>${esc(nameOf(mn))}</b>${rc && rc.lock ? `<span class="rc-t">locked (${rc.lock})</span>` : ""}${rc && rc.paused ? `<span class="rc-t">paused</span>` : ""}
      ${toys.length ? toys.map((t) => `<div><small>${esc(t.label)}</small>${(t.acts || []).filter((a) => !rc || rc.a.includes(a)).map((a) => btn(RC_NAME[a] || a, `data-do="rcUse" data-mn="${mn}" data-key="${esc(t.key)}" data-act="${esc(a)}"`)).join("") || "<small>Nothing allowed right now.</small>"}</div>`).join("") : "<small>No crafted toys.</small>"}
      <div>${btn("Ask for access", `data-do="rcAsk" data-mn="${mn}"`)}${hold ? "" : btn("Ask to lock (normal)", `data-do="rcLockReq" data-mn="${mn}" data-mode="normal"`) + btn("Ask to lock (hardcore)", `data-do="rcLockReq" data-mn="${mn}" data-mode="hardcore"`)}</div>
      ${hold ? `<small>You control their settings (${hold.mode}${hold.mode === "hardcore" && now() < hold.activeAt ? ", starts in " + days(hold.activeAt - now()) : ""}).</small><div>${Object.entries(RC_PRESETS).map(([id, [l]]) => btn(l, `data-do="rcPreset" data-mn="${mn}" data-id="${id}"`)).join("")}</div><small>Who can work their toys: ${esc((RC_WHO.find(([v]) => v === (rc ? rc.who : "")) || [0, "?"])[1])}</small><div>${RC_WHO.map(([v, l]) => btn(l, `data-do="rcWho" data-mn="${mn}" data-v="${v}"`, rc && rc.who === v ? "dim" : "")).join("")}${btn(rc && rc.a.includes("climax") ? "Forced orgasm: on" : "Forced orgasm: off", `data-do="rcClimax" data-mn="${mn}"`)}</div><div>${btn("Allow reset for 24 h", `data-do="rcResetOk" data-mn="${mn}"`)}${btn("Release", `data-do="rcRelease" data-mn="${mn}"`, "red")}</div>` : ""}</div>`);
  }
  return `<div class="rc-h"><span>Remote control</span><button data-do="rcClose" aria-label="Close">Close</button></div><div class="rc-b">${out.join("")}</div>`;
}
function drawRemote() { if (rbox) rbox.innerHTML = remoteHtml(); }
function openRemote() {
  if (rbox) { drawRemote(); return; }
  if (!document.getElementById("pm-remote-style")) { const s = document.createElement("style"); s.id = "pm-remote-style"; s.textContent = RCSS; document.head.appendChild(s); }
  rbox = document.createElement("div"); rbox.id = "pm-remote";
  rbox.addEventListener("click", (e) => { const el = e.target.closest("button"); if (!el || !el.dataset.do) return; if (el.dataset.do === "rcClose") { closeRemote(); return; } rcDo(el.dataset); });
  rbox.addEventListener("keydown", (e) => e.stopPropagation());
  document.body.appendChild(rbox); drawRemote();
}
function closeRemote() { if (rbox) { rbox.remove(); rbox = null; } }
// the safeword calls this: remote control stops for an hour, whatever the lock says
function remotePause() { const r = R(); r.pauseUntil = now() + HOUR; r.grants = {}; r.asks = {}; save(); helloSoon(); drawRemote(); }

export { RC_ACTS, RC_NAME, RC_WHO, RC_WHY, RC_PRESETS, remoteLocked, canTakeBack, lockText, remoteCan, applyPatch, rcSummary, cleanRc, remoteMsg, rcDo, remoteStatusHtml, remoteActsHtml, remotePageExtras, openRemote, closeRemote, drawRemote, remotePause };
