import { DAY, HOUR, MIN, W, clamp, now, warn } from "../core/00-core.js";
import { S, ST, save } from "../core/01-settings.js";
import { P, anatomy, charOf, inRoom, me, nameOf } from "../game/02-game-helpers.js";
import { local, send as pmSend } from "../interaction/03-talking.js";
import { peers, rateOk } from "./09-room.js";
import { esc } from "../ui/14-page.js";
import { drawPhone } from "../communication/23-phone.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  THE KEY LOCK (0.18): a real chastity item that goes on when you lock, and only comes off when the time is up or your keyholder
//  gives you the key. The Key app on the phone is where it all happens.
//   · Gear: a chastity BELT (pussy) or CAGE (cock). We use the game's own chastity items: the Asset list is searched for a belt in the
//     pelvis slot / a cage in the penis slot, so nothing has to be added to the game. It's marked as a crafted item ("... (Playmates lock)")
//     and locked with a padlock that only the keyholder's key opens (if this game version can do that).
//   · Locking yourself needs a confirm, and your keyholder has to ACCEPT first. The keyholder has to run Playmates and be in your room
//     when you ask (so we know they have it). Time can be set or left open ("No time": only the keyholder can open it).
//   · It stays on: if it comes off any other way, it goes back on within seconds. The time running out, the keyholder's key, or the
//     SAFEWORD (always) take it off. Nothing here can stop the safeword.
//   · The keyholder can give the key, or add time, from the same app, in the room (a hidden room message) or from anywhere
//     (a friend beep with BeepType "BnBPMKey", which the game is asked to hide). Commands are checked: only the person who accepted can send them.
//   State: ST.klock (the wearer's lock), ST.kholds (the keyholder's list of wearers), ST.kreqs (requests waiting for me). See klockClean() in 01-settings.js.
// ════════════════════════════════════════════════════════════════════════════════════════════════
const KB = "BnBPMKey", MARK = "Playmates lock";
const GEAR = {
  belt: { label: "chastity belt", groups: ["ItemPelvis"], prefer: ["MetalChastityBelt", "LeatherChastityBelt", "PolishedChastityBelt", "SleekLeatherChastityBelt"], re: /belt/i },
  cage: { label: "chastity cage", groups: ["ItemPenis", "ItemVulva"], prefer: ["ChastityCage", "CockCage", "PenisCage", "MetalChastityCage"], re: /cage/i },
};
const PRESETS = [["1 h", HOUR], ["4 h", 4 * HOUR], ["12 h", 12 * HOUR], ["1 day", DAY], ["3 days", 3 * DAY], ["7 days", 7 * DAY], ["No time", 0]];
const KL = { sel: null, confirm: false, asking: null, sw: 0, hconf: {}, info: "", sig: "" };
const dur = (ms) => { const m = Math.max(1, Math.ceil(ms / MIN)); return m >= 2880 ? Math.floor(m / 1440) + " days " + Math.round((m % 1440) / 60) + " h" : m >= 60 ? Math.floor(m / 60) + " h " + (m % 60) + " min" : m + " min"; };
const gname = (g) => (GEAR[g] || GEAR.belt).label;

// ── the gear: found in the game's own Asset list ──
function findGear(kind) {
  const g = GEAR[kind]; if (!g) return null;
  const all = Array.isArray(W.Asset) ? W.Asset : [], inG = all.filter((a) => a && a.Group && g.groups.includes(a.Group.Name));
  const chaste = (a) => [].concat(a.Effect || []).includes("Chaste");
  const a = g.prefer.map((n) => inG.find((x) => x.Name === n)).find(Boolean) || inG.find((x) => chaste(x) && g.re.test(x.Name)) || inG.find((x) => g.re.test(x.Name) && /chastity|cage/i.test(x.Name)) || (kind === "belt" ? inG.find(chaste) : null);
  return a ? { group: a.Group.Name, asset: a.Name } : null;
}
const craftFor = (L, asset) => ({ Name: gname(L.gear)[0].toUpperCase() + gname(L.gear).slice(1) + " (" + MARK + ")", Description: "Locked with the Playmates Key app. Only " + (L.holderName || "the keyholder") + " (or the timer, or the safeword) opens it.", MemberNumber: me(), Property: "Normal", Item: asset, Lock: "", Private: false });
function equip(L) {
  const C = P(); if (!C || typeof W.InventoryWear !== "function") return "The game can't put it on right now.";
  const g = findGear(L.gear); if (!g) return "I can't find a " + gname(L.gear) + " in this game's item list.";
  L.group = g.group; L.asset = g.asset;
  try {
    if (typeof W.InventoryGroupIsBlocked === "function" && W.InventoryGroupIsBlocked(C, g.group)) return "Something is blocking that spot.";
    const old = typeof W.InventoryGet === "function" ? W.InventoryGet(C, g.group) : null;
    if (old && !(old.Craft && String(old.Craft.Name || "").indexOf(MARK) >= 0) && typeof W.InventoryItemHasEffect === "function" && W.InventoryItemHasEffect(old, "Lock", true)) return "What you're wearing there is locked by someone else.";
    const craft = craftFor(L, g.asset);
    W.InventoryWear(C, g.asset, g.group, undefined, undefined, me(), craft);
    const it = W.InventoryGet(C, g.group);
    if (it) {
      it.Craft = craft;
      try { if (typeof W.InventoryLock === "function") W.InventoryLock(C, it, "MetalPadlock", L.holder, false); } catch (e) { warn("lock:", e); }
    }
    try { if (typeof W.CharacterRefresh === "function") W.CharacterRefresh(C, true, false); } catch (e) { /* fine */ }
    if (typeof W.ChatRoomCharacterUpdate === "function" && inRoom()) W.ChatRoomCharacterUpdate(C);
  } catch (e) { warn("equip:", e); return "Couldn't put it on: " + String((e && e.message) || e).slice(0, 80); }
  return "";
}
function unequip(L) {
  const C = P(); if (!C || !L || !L.group) return;
  try {
    const it = typeof W.InventoryGet === "function" ? W.InventoryGet(C, L.group) : null;
    if (it && typeof W.InventoryUnlock === "function") { try { W.InventoryUnlock(C, it); } catch (e) { /* fine */ } }
    if (it && it.Asset && it.Asset.Name === L.asset) W.InventoryRemove(C, L.group);
    try { if (typeof W.CharacterRefresh === "function") W.CharacterRefresh(C, true, false); } catch (e) { /* fine */ }
    if (typeof W.ChatRoomCharacterUpdate === "function" && inRoom()) W.ChatRoomCharacterUpdate(C);
  } catch (e) { warn("unequip:", e); }
}
const worn = (L) => { const C = P(), it = C && L && L.group && typeof W.InventoryGet === "function" ? W.InventoryGet(C, L.group) : null; return !!(it && it.Asset && it.Asset.Name === L.asset); };

// ── sending: in the room as a hidden message, otherwise as a friend beep ──
function kSend(mn, t, data) {
  mn = Number(mn); if (!mn) return false;
  try {
    if (peers.has(mn) && charOf(mn)) { pmSend(t, data || {}, mn); return true; }
    if (typeof W.ServerSend === "function") { W.ServerSend("AccountBeep", { MemberNumber: mn, BeepType: KB, Message: KB + ":" + JSON.stringify(Object.assign({ t }, data || {})) }); return true; }
  } catch (e) { warn("key send:", e); }
  return false;
}
function klockBeep(from, text) {
  try { const m = /^BnBPMKey:(\{.*\})$/.exec(String(text || "")); if (m) { const o = JSON.parse(m[1]); if (o && typeof o.t === "string" && /^k[A-Z][a-z]+$/.test(o.t)) klockMsg(o, from); } } catch (e) { warn("key beep:", e); }
}

// ── the wearer ──
const gearFor = () => { const a = anatomy(P()); return a.cock && !a.pussy ? "cage" : "belt"; };
const sel = () => KL.sel || (KL.sel = { gear: gearFor(), ms: 4 * HOUR, holder: 0 });
function askLock() {
  const s = sel(), mn = Number(s.holder) || 0;
  if (ST.klock) return "You're already locked in.";
  if (!mn) return "Pick a keyholder first.";
  if (!(peers.has(mn) && charOf(mn))) return nameOf(mn) + " has to be here in the room and running Playmates.";
  const id = 100000 + Math.floor(Math.random() * 899999);
  KL.asking = { mn, id, gear: s.gear, ms: s.ms, at: now() };
  if (!kSend(mn, "kReq", { id, gear: s.gear, ms: s.ms })) { KL.asking = null; return "That didn't send."; }
  return "";
}
function startLock(A) {
  const L = { id: A.id, gear: A.gear, group: "", asset: "", holder: A.mn, holderName: nameOf(A.mn), start: now(), end: A.ms ? now() + A.ms : 0 };
  const why = equip(L);
  if (why) { local("Couldn't lock you in: " + why); kSend(A.mn, "kState", { id: A.id, state: "off", why: "it couldn't be put on" }); return false; }
  ST.klock = L;
  ST.key = { start: L.start, end: L.end || L.start + 7 * DAY, begs: 0, lastBeg: 0, notified: false, lock: true, open: !L.end };   // the Key timer follows the lock (and feeds the desire score)
  S.keyHolder = A.mn; S.keyHolderName = L.holderName; save();
  kSend(A.mn, "kState", { id: L.id, state: "on", end: L.end, gear: L.gear });
  local("🔒 You're locked in a " + gname(L.gear) + ". " + (L.end ? "It opens in " + dur(L.end - now()) + " or when " + L.holderName + " gives you the key." : "Only " + L.holderName + " can open it.") + " The safeword always opens it.");
  return true;
}
function release(why, who) {
  const L = ST.klock; if (!L) return;
  unequip(L); ST.klock = null; if (ST.key && ST.key.lock) ST.key = null; save();
  kSend(L.holder, "kState", { id: L.id, state: "off", why });
  local(why === "timer" ? "🔓 Your time is up. The lock opens." : why === "key" ? "🔓 " + (who || "Your keyholder") + " gave you the key. You're free." : why === "safeword" ? "🔓 Safeword: the lock is open." : "🔓 The lock is open.");
  try { drawPhone(); } catch (e) { /* closed */ }
}
const klockSafeword = () => { KL.asking = null; KL.confirm = false; release("safeword"); };

// ── messages (rooms and beeps both end up here) ──
function klockMsg(m, from) {
  from = Number(from); if (!from || from === me() || (S.blacklist || []).includes(from)) return;
  const id = Number(m.id) || 0, L = ST.klock;
  switch (m.t) {
    case "kReq": {   // someone asks me to hold their key
      if (S.keyHold === false) { kSend(from, "kAck", { id, ok: false }); return; }
      if (!rateOk(from, "kReq", 20000) || (Object.keys(ST.kreqs).length >= 5 && !ST.kreqs[from])) return;
      ST.kreqs[from] = { id, name: nameOf(from), gear: m.gear === "cage" ? "cage" : "belt", ms: clamp(Number(m.ms) || 0, 0, 30 * DAY), at: now() }; save();
      local("🔑 " + nameOf(from) + " asks you to hold their key. Answer in the Key app on your phone."); break;
    }
    case "kAck": {   // my keyholder answered
      const A = KL.asking; if (!A || A.mn !== from || A.id !== id) return; KL.asking = null;
      if (m.ok) startLock(A); else local(nameOf(from) + " said no, so nothing was locked.");
      break;
    }
    case "kOpen": if (L && L.holder === from && L.id === id) release("key", nameOf(from)); break;
    case "kAdd": {
      if (!L || L.holder !== from || L.id !== id) return;
      const ms = clamp(Number(m.ms) || 0, 0, 7 * DAY); if (!ms) return;
      L.end = L.end ? Math.min(L.end + ms, now() + 30 * DAY) : now() + ms;
      if (ST.key && ST.key.lock) { ST.key.end = L.end; ST.key.open = false; ST.key.notified = false; }
      save(); kSend(from, "kState", { id, state: "on", end: L.end, gear: L.gear }); local("🔒 " + nameOf(from) + " set your time: " + dur(L.end - now()) + " left."); break;
    }
    case "kState": {   // the wearer tells me how it stands
      const h = ST.kholds[from]; if (!h || h.id !== id) return;
      if (m.state === "on") { const first = !h.ok; h.ok = true; h.end = Number(m.end) || 0; h.seen = now(); h.pend = null; save(); if (first) local("🔑 " + nameOf(from) + " is locked in. You hold the key."); }
      else { delete ST.kholds[from]; save(); local("🔓 " + nameOf(from) + "'s lock ended (" + String(m.why || "opened").slice(0, 40) + ")."); }
      break;
    }
  }
  try { drawPhone(); } catch (e) { /* closed */ }
}

// ── the keyholder ──
function holdAnswer(mn, ok) {
  const r = ST.kreqs[mn]; if (!r) return; delete ST.kreqs[mn];
  if (ok) ST.kholds[mn] = { id: r.id, name: r.name, gear: r.gear, start: now(), end: r.ms ? now() + r.ms : 0, seen: now(), pend: null, ok: false };   // confirmed when their first "on" arrives
  kSend(mn, "kAck", { id: r.id, ok: !!ok }); save();
}
function holdCmd(mn, t, ms) {
  const h = ST.kholds[mn]; if (!h) return;
  h.pend = { t, ms: ms || 0 }; h.pendAt = now(); save(); kSend(mn, t, { id: h.id, ms: ms || 0 });
  KL.info = t === "kOpen" ? "Sent the key to " + h.name + "." : "Sent +" + dur(ms) + " to " + h.name + ".";
}

// ── the clock: called every few seconds ──
function klockTick() {
  const t = now(), L = ST.klock;
  for (const [mn, r] of Object.entries(ST.kreqs)) if (t - r.at > 15 * MIN) delete ST.kreqs[mn];
  if (KL.asking && t - KL.asking.at > 3 * MIN) { KL.asking = null; local("No answer from your keyholder, so nothing was locked."); }
  if (L) {
    if (L.end && t >= L.end) release("timer");
    else if (!worn(L) && t - (L.fix || 0) > 8000) {
      L.fix = t; const why = equip(L);
      if (t - (L.noteAt || 0) > MIN) { L.noteAt = t; local(why ? "🔒 Couldn't put the " + gname(L.gear) + " back on: " + why : "🔒 The lock held: your " + gname(L.gear) + " is back on."); }
    }
  }
  for (const [mn, h] of Object.entries(ST.kholds)) if (!h.ok && t - h.start > 5 * MIN) delete ST.kholds[mn];   // they never finished locking
  for (const [mn, h] of Object.entries(ST.kholds)) if (h.pend && t - (h.pendAt || 0) > 30000) { h.pendAt = t; kSend(Number(mn), h.pend.t, { id: h.id, ms: h.pend.ms || 0 }); }
  const sig = (L ? Math.floor(((L.end || 0) - t) / MIN) + "|" + worn(L) : "-") + "|" + Object.keys(ST.kreqs).length + "|" + Object.values(ST.kholds).map((h) => Math.floor(((h.end || 0) - t) / MIN) + String(!!h.pend)).join(",") + "|" + !!KL.asking;
  const ch = sig !== KL.sig; KL.sig = sig; return ch;
}
const klockBadge = () => Object.keys(ST.kreqs).length;
const klockLine = () => { const L = ST.klock; return !L ? "" : L.end ? "Locked, " + dur(Math.max(0, L.end - now())) + " left" : "Locked, no time"; };

// ── the screen ──
function klockClick(d) {
  const a = d.kl, s = sel();
  if (a === "gear") s.gear = d.g === "cage" ? "cage" : "belt";
  else if (a === "time") s.ms = Number(d.ms) || 0;
  else if (a === "holder") s.holder = Number(d.mn) || 0;
  else if (a === "ask") { KL.info = ""; if (!s.holder) KL.info = "Pick a keyholder first."; else KL.confirm = true; }
  else if (a === "cancel") { KL.confirm = false; KL.asking = null; }
  else if (a === "yes") { KL.confirm = false; KL.info = askLock(); }
  else if (a === "accept") holdAnswer(Number(d.mn), true);
  else if (a === "decline") holdAnswer(Number(d.mn), false);
  else if (a === "give") { const k = d.mn; if (KL.hconf[k] && now() < KL.hconf[k]) { KL.hconf[k] = 0; holdCmd(Number(k), "kOpen", 0); } else KL.hconf[k] = now() + 5000; }
  else if (a === "add") holdCmd(Number(d.mn), "kAdd", Number(d.ms) || HOUR);
  else if (a === "forget") { delete ST.kholds[Number(d.mn)]; save(); }
  else if (a === "safeword") { if (now() < KL.sw) { KL.sw = 0; klockSafeword(); } else KL.sw = now() + 5000; }
  drawPhone();
}
// { html, locked }: the wearer's screen is the lock card when locked, the lock-up form when not; the keyholder bits show either way
function klockBody() {
  const L = ST.klock, t = now(), out = [];
  for (const [mn, r] of Object.entries(ST.kreqs)) out.push(`<div class="rc-s"><h4>${esc(r.name)} asks you to hold their key</h4><div class="ky-note">A ${esc(gname(r.gear))}, ${r.ms ? esc(dur(r.ms)) : "no time set, so only you can open it"}. You can open it any time from this app.</div><button data-kl="accept" data-mn="${mn}">Accept</button><button class="red" data-kl="decline" data-mn="${mn}">Decline</button></div>`);
  const holds = Object.entries(ST.kholds);
  if (holds.length) out.push(`<div class="rc-s"><h4>Keys you hold</h4>${holds.map(([mn, h]) => `<div style="margin:6px 0"><b>${esc(h.name)}</b> <span class="ky-note">${esc(gname(h.gear))}, ${h.end ? esc(dur(Math.max(0, h.end - t))) + " left" : "no time set"}${h.pend ? ", waiting for it to arrive" : ""}</span><div><button data-kl="give" data-mn="${mn}">${KL.hconf[mn] && t < KL.hconf[mn] ? "Tap again to give the key" : "Give the key"}</button><button data-kl="add" data-mn="${mn}" data-ms="${HOUR}">+1 h</button><button data-kl="add" data-mn="${mn}" data-ms="${6 * HOUR}">+6 h</button><button data-kl="add" data-mn="${mn}" data-ms="${DAY}">+1 day</button>${h.pend ? `<button class="dim" data-kl="forget" data-mn="${mn}">Forget</button>` : ""}</div></div>`).join("")}</div>`);
  if (L) {
    const frac = L.end ? clamp((t - L.start) / (L.end - L.start), 0, 1) : 0, worn0 = worn(L);
    out.unshift(`<div class="rc-s"><h4>Locked in</h4><div class="ky-big">${esc(gname(L.gear))}</div>${L.end ? `<div class="ky-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(frac * 100)}"><i style="width:${Math.round(frac * 100)}%"></i></div><div class="ky-note">${esc(dur(Math.max(0, L.end - t)))} left, or when ${esc(L.holderName)} gives you the key.</div>` : `<div class="ky-note">No time set. Only ${esc(L.holderName)} can open it.</div>`}<div class="ky-note">It won't come off any other way${worn0 ? "" : " (it's coming back on)"}. ${esc(L.holderName)} holds the key.</div><button class="red" data-kl="safeword">${t < KL.sw ? "Tap again: safeword, open the lock" : "Safeword: open the lock"}</button></div>`);
    return { html: out.join(""), locked: true };
  }
  const s = sel(), a = anatomy(P()), gears = [a.pussy || !a.cock ? "belt" : null, a.cock ? "cage" : null].filter(Boolean);
  const room = [...peers.keys()].filter((mn) => charOf(mn)), who = s.holder && !room.includes(s.holder) ? 0 : s.holder;
  let form;
  if (KL.asking) form = `<div class="rc-s"><h4>Waiting for ${esc(nameOf(KL.asking.mn))}</h4><div class="ky-note">They have to accept before anything is locked.</div><button data-kl="cancel">Cancel</button></div>`;
  else if (KL.confirm) form = `<div class="rc-s"><h4>Lock yourself in?</h4><div class="ky-note">A ${esc(gname(s.gear))} will go on and a padlock will lock it, ${s.ms ? "for " + esc(dur(s.ms)) : "with <b>no time set</b>"}. ${esc(nameOf(who))} has to accept first. After that it only comes off when ${s.ms ? "the time is up or " : ""}${esc(nameOf(who))} gives you the key. The safeword always opens it.</div><button class="red" data-kl="yes">Yes, lock me in</button><button data-kl="cancel">Cancel</button></div>`;
  else form = `<div class="rc-s"><h4>Lock yourself in</h4><div class="ky-note">A real ${esc(gears.map(gname).join(" or "))} in the game that only comes off when the time is up or your keyholder gives you the key.</div>
    ${gears.length > 1 ? `<div class="ky-note" style="margin-top:6px">Wear</div>${gears.map((g) => `<button data-kl="gear" data-g="${g}" class="${s.gear === g ? "" : "dim"}">${esc(gname(g))}</button>`).join("")}` : ""}
    <div class="ky-note" style="margin-top:6px">For how long</div>${PRESETS.map(([l, ms]) => `<button data-kl="time" data-ms="${ms}" class="${s.ms === ms ? "" : "dim"}">${l}</button>`).join("")}
    <div class="ky-note" style="margin-top:6px">Keyholder (here in the room, running Playmates)</div>${room.length ? room.map((mn) => `<button data-kl="holder" data-mn="${mn}" class="${who === mn ? "" : "dim"}">${esc(nameOf(mn))}</button>`).join("") : `<div class="ky-note">Nobody here is running Playmates.</div>`}
    <div style="margin-top:8px"><button data-kl="ask" ${who ? "" : "disabled"}>Lock me in…</button></div></div>`;
  if (!KL.confirm && who !== s.holder) s.holder = who;
  if (KL.confirm && !who) KL.confirm = false;
  out.unshift(form + (KL.info ? `<div class="ky-info">${esc(KL.info)}</div>` : ""));
  return { html: out.join(""), locked: false };
}
export { klockBody, klockClick, klockTick, klockBadge, klockLine, klockMsg, klockBeep, klockSafeword, findGear, KB as KEY_BEEP };
