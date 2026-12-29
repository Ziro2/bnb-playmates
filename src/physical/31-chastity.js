import { DAY, HOUR, MIN, W, clamp, now, warn } from "../core/00-core.js";
import { S, ST, kTier, save } from "../core/01-settings.js";
import { P, anatomy, charOf, inRoom, me, nameOf } from "../game/02-game-helpers.js";
import { local, send as pmSend } from "../interaction/03-talking.js";
import { peers, rateOk } from "./09-room.js";
import { TIERS, have, owned, padAsset, tierName, tierOf } from "./40-lock-tiers.js";
import { esc } from "../ui/14-page.js";
import { lockItemsSafeword } from "../game/41-lock-items.js";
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
const KL = { sel: null, confirm: false, asking: null, dep: null, more: null, showPin: null, sw: 0, hconf: {}, info: "", sig: "", seenSeal: false, lostAt: 0, relaxedAt: 0 };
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
// 0.26: every chastity item of a kind in this game, preferred ones first (the keyholder picks from these)
const chasteOf = (a) => { try { return [].concat(a.Effect || []).includes("Chaste"); } catch (e) { return false; } };
const kindOfGroup = (g) => (g === "ItemPelvis" ? "belt" : "cage");
// which kinds fit a body: a pussy (or neither) gets a belt, a cock gets a cage, both can have either
const kindsFor = (a) => [a.pussy || !a.cock ? "belt" : null, a.cock ? "cage" : null].filter(Boolean);
const labelOf = (a) => String((a && (a.Description || a.Name)) || "").replace(/([a-z])([A-Z])/g, "$1 $2").slice(0, 40);
function gearList(kind) {
  const g = GEAR[kind]; if (!g) return [];
  const all = Array.isArray(W.Asset) ? W.Asset : [];
  const ok = all.filter((a) => a && a.Group && g.groups.includes(a.Group.Name) && /^[A-Za-z0-9_]{1,60}$/.test(String(a.Name)) &&
    (kind === "belt" ? chasteOf(a) || (g.re.test(a.Name) && /chastity/i.test(a.Name)) : g.re.test(a.Name) && (chasteOf(a) || /chastity|cage/i.test(a.Name))));
  const rank = (a) => { const i = g.prefer.indexOf(a.Name); return i < 0 ? 99 : i; };
  return ok.sort((x, y) => rank(x) - rank(y)).slice(0, 12).map((a) => ({ kind, group: a.Group.Name, asset: a.Name, label: labelOf(a) }));
}
// what a keyholder may put on someone with this body ({ c, p } as sent in kState)
const gearOptions = (an) => (an ? kindsFor({ cock: !!an.c, pussy: !!an.p }) : []).flatMap(gearList);
const assetLabel = (group, name) => { const a = (Array.isArray(W.Asset) ? W.Asset : []).find((x) => x && x.Group && (!group || x.Group.Name === group) && x.Name === name); return a ? labelOf(a) : labelOf({ Name: name }); };
const myAnat = () => { const a = anatomy(P()); return { c: !!a.cock, p: !!a.pussy }; };
const craftFor = (L, asset) => ({ Name: gname(L.gear)[0].toUpperCase() + gname(L.gear).slice(1) + " (" + MARK + ")", Description: "Locked with the Playmates Key app. Only " + (L.holderName || "the keyholder") + " (or the timer, or the safeword) opens it.", MemberNumber: me(), Property: "Normal", Item: asset, Lock: "", Private: false });
function equip(L) {
  const C = P(); if (!C || typeof W.InventoryWear !== "function") return "The game can't put it on right now.";
  const pick = L.choice && gearList(L.gear).find((o) => o.group === L.choice.group && o.asset === L.choice.asset);
  const g = pick || findGear(L.gear); if (!g) return "I can't find a " + gname(L.gear) + " in this game's item list.";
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
      if (typeof W.InventoryLock === "function") { try { W.InventoryLock(C, it, padAsset(L.lockId), L.holder, false); } catch (e) { warn("lock:", e); try { W.InventoryLock(C, it, "MetalPadlock", L.holder, false); } catch (e2) { /* fine */ } } }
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

// ── 0.34 tamper seal ──
// A snapshot of the parts of the lock that must not be weakened by editing the saved data (a shorter end, a smaller
// penalty, a weaker gear, …). Resealed at every legitimate mutation; klockTick compares it with the live lock and puts
// the core back if they disagree. Deliberately EXCLUDES the fields that change on their own: cmds, penAdded, hide,
// pinBad, pinLock, log, out, tamper, fix.
const sealCore = (L) => ({ id: L.id, holder: L.holder, holderName: L.holderName, gear: L.gear, group: L.group, asset: L.asset, choice: L.choice ? { group: L.choice.group, asset: L.choice.asset } : null, start: L.start, end: L.end, pen: L.pen || 0, hideOk: !!L.hideOk, pin: L.pin ? { salt: L.pin.salt, h: L.pin.h } : null, lockId: L.lockId || "", rules: { toys: !!(L.rules && L.rules.toys), set: !!(L.rules && L.rules.set) }, deps: (L.deps || []).map((d) => ({ mn: d.mn, name: d.name })) });
// a stable string for the core, so the seal check doesn't depend on object key order
const sealSig = (c) => JSON.stringify([c.id, c.holder, c.holderName, c.gear, c.group, c.asset, c.choice && [c.choice.group, c.choice.asset], c.start, c.end, c.pen, !!c.hideOk, c.pin && [c.pin.salt, c.pin.h], c.lockId, !!(c.rules && c.rules.toys), !!(c.rules && c.rules.set), (c.deps || []).map((d) => [d.mn, d.name])]);
const reseal = (L) => { ST.kseal = L ? { id: L.id, core: sealCore(L) } : null; };
// put the sealed core back onto L (tamper restore). Only the core fields; the excluded ones keep whatever they are.
function restoreCore(L, c) {
  L.holder = c.holder; L.holderName = c.holderName; L.gear = c.gear; L.group = c.group; L.asset = c.asset;
  L.choice = c.choice ? { group: c.choice.group, asset: c.choice.asset } : null;
  L.start = c.start; L.end = c.end; L.pen = c.pen; L.hideOk = !!c.hideOk;
  L.pin = c.pin ? { salt: c.pin.salt, h: c.pin.h } : null; L.lockId = c.lockId;
  L.rules = { toys: !!(c.rules && c.rules.toys), set: !!(c.rules && c.rules.set) };
  L.deps = (c.deps || []).map((d) => ({ mn: d.mn, name: d.name }));
}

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

// ── terms, codes, log (0.23) ──
// What the wearer chooses when she locks in (the keyholder only accepts or declines): a penalty per removal attempt or wrong code, whether
// the keyholder may hide the time, and whether the lock also opens with a six-digit code the keyholder holds. None of it touches the safeword.
const PENS = [["Off", 0], ["10 min", 10], ["30 min", 30], ["1 h", 60]];
const PEN_CAP = 24 * HOUR, DEPS_MAX = 3;
const EVT = { gearfail: "couldn't wear the chastity you picked, so the old one stays on", tamper: "took it off, and it went back on", pin: "tried a wrong code", pause: "paused everything for an hour", missed: "didn't answer a safety check-in, so everything was paused", seal: "changed the saved lock settings, and they were put back" };
const clip = (s, n) => String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
// a small string hash (cyrb53). The code lives in browsers we don't control, so this is a speed bump and not a safe: it keeps the code out of plain sight.
const cyrb = (str) => { let h1 = 0xdeadbeef, h2 = 0x41c6ce57; for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); } h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909); return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36); };
function mkPin() { const pin = String(100000 + Math.floor(Math.random() * 900000)), salt = Math.random().toString(36).slice(2, 10); return { pin, salt, h: cyrb(salt + ":" + pin) }; }
const logE = (L, s) => { L.log = L.log || []; L.log.push({ t: now(), s: clip(s, 80) }); if (L.log.length > 30) L.log.shift(); };
const targets = (L) => [L.holder].concat((L.deps || []).map((d) => d.mn));
const tell = (L, t, data) => { for (const mn of targets(L)) kSend(mn, t, Object.assign({ id: L.id }, data || {})); };
const stateMsg = (L) => ({ state: "on", end: L.end, gear: L.gear, asset: L.asset, tier: L.lockId || "", anat: myAnat(), rules: L.rules, hide: !!L.hide, hideOk: !!L.hideOk, pin: !!L.pin, pen: L.pen || 0, deps: (L.deps || []).map((d) => ({ mn: d.mn, name: d.name })), acks: L.cmds || {} });
const STATE_HEARTBEAT = 30000, stateSentAt = new Map();
const tellState = (L) => { stateSentAt.set(L.id, now()); tell(L, "kState", stateMsg(L)); };
const syncKey = (L) => { if (ST.key && ST.key.lock) { ST.key.end = L.end || ST.key.end; ST.key.open = !L.end; ST.key.notified = false; } };
// 2 = the main keyholder, 1 = a keyholder they added, 0 = nobody
const lvl = (L, from) => (!L ? 0 : from === L.holder ? 2 : (L.deps || []).some((d) => d.mn === from) ? 1 : 0);
const left = (L) => (L.hide ? "hidden" : dur(Math.max(0, L.end - now())));
function penalize(L, why) {
  let add = 0;
  if (L.pen && L.end) { add = Math.min(L.pen, Math.max(0, Math.floor((PEN_CAP - (L.penAdded || 0)) / MIN))); if (add > 0) { L.end += add * MIN; L.penAdded = (L.penAdded || 0) + add * MIN; syncKey(L); } }
  logE(L, (why === "pin" ? "Wrong code" : "It came off") + (add ? ": +" + add + " min" : ""));
  tell(L, "kEvt", { e: why, add });
  if (add) { reseal(L); tellState(L); }   // the end changed, so the seal must follow; and the keyholders see the new end
  return add;
}
function tryPin(code) {
  const L = ST.klock; if (!L || !L.pin) return "";
  if (now() < (L.pinLock || 0)) return "Too many wrong codes. Try again in " + dur(L.pinLock - now()) + ".";
  code = String(code || "").replace(/\D/g, "");
  if (code.length !== 6) return "A code is six digits.";
  if (cyrb(L.pin.salt + ":" + code) === L.pin.h) { release("code"); return ""; }
  L.pinBad = (L.pinBad || 0) + 1; const add = penalize(L, "pin");
  let msg = "Wrong code." + (add ? " +" + add + " min." : "");
  if (L.pinBad >= 3) { L.pinBad = 0; L.pinLock = now() + 5 * MIN; msg += " Locked out for 5 minutes."; }
  save(); return msg;
}

// ── the wearer ──
const gearFor = () => { const a = anatomy(P()); return a.cock && !a.pussy ? "cage" : "belt"; };
const sel = () => KL.sel || (KL.sel = { gear: gearFor(), ms: 4 * HOUR, holder: 0, pen: 0, hideOk: false, pin: false, tier: "" });
function askLock() {
  const s = sel(), mn = Number(s.holder) || 0;
  if (ST.klock) return "You're already locked in.";
  if (!mn) return "Pick a keyholder first.";
  if (!(peers.has(mn) && charOf(mn))) return nameOf(mn) + " has to be here in the room and running Playmates.";
  const pid = s.tier || "";
  if (pid && !owned(pid)) return "You don't own a " + tierName(pid) + " yet. Get one in the Playmate Locks app.";
  const id = 100000 + Math.floor(Math.random() * 899999), terms = { gear: s.gear, ms: s.ms, pen: s.pen || 0, hideOk: !!s.hideOk, pin: !!s.pin };
  KL.asking = Object.assign({ mn, id, at: now(), pad: pid }, terms);
  if (!kSend(mn, "kReq", Object.assign({ id }, terms))) { KL.asking = null; return "That didn't send."; }
  KL.asking.sentAt = now();
  return "";
}
function startLock(A, m) {
  m = m || {};
  const pin = A.pin && typeof m.salt === "string" && typeof m.ph === "string" && /^[a-z0-9]{1,16}$/.test(m.salt) && /^[a-z0-9]{1,16}$/.test(m.ph) ? { salt: m.salt, h: m.ph } : null;
  const L = { id: A.id, gear: A.gear, group: "", asset: "", holder: A.mn, holderName: nameOf(A.mn), start: now(), end: A.ms ? now() + A.ms : 0, deps: [], cmds: {}, pen: A.pen || 0, penAdded: 0, hideOk: !!A.hideOk, hide: false, pin, pinBad: 0, pinLock: 0, log: [], out: false, tamper: 0, rules: { toys: false, set: false }, choice: null };
  L.lockId = kTier(A.pad) && owned(kTier(A.pad)) ? kTier(A.pad) : "";
  const why = equip(L);
  if (why) { local("Couldn't lock you in: " + why); kSend(A.mn, "kState", { id: A.id, state: "off", why: "it couldn't be put on" }); return false; }
  if (L.lockId) S.locksOwned[L.lockId] = Math.max(0, have(L.lockId) - 1);   // a bought lock is used up
  logE(L, "Locked in; " + L.holderName + " holds the key");
  ST.klock = L; reseal(L);
  ST.key = { start: L.start, end: L.end || L.start + 7 * DAY, begs: 0, lastBeg: 0, notified: false, lock: true, open: !L.end };   // the Key timer follows the lock (and feeds the desire score)
  S.keyHolder = A.mn; S.keyHolderName = L.holderName; save();
  tellState(L);
  const terms = " While locked, " + L.holderName + " picks your chastity and decides whether you may play with your own toys; your key, remote and real-toy settings are locked." + (L.pen ? " Each time it comes off" + (pin ? " or a wrong code is tried" : "") + " adds " + L.pen + " min." : "") + (pin ? " It also opens with a six-digit code only " + L.holderName + " has." : "");
  local("🔒 You're locked in a " + gname(L.gear) + ". " + (L.end ? "It opens in " + dur(L.end - now()) + " or when " + L.holderName + " gives you the key." : "Only " + L.holderName + " can open it.") + terms + " The safeword always opens it.");
  return true;
}
function release(why, who) {
  const L = ST.klock; if (!L) return;
  unequip(L); ST.klock = null; reseal(null); KL.relaxedAt = now(); if (ST.key && ST.key.lock) ST.key = null; save();
  for (const mn of targets(L)) kSend(mn, "kState", { id: L.id, state: "off", why, acks: L.cmds || {} });
  local(why === "timer" ? "🔓 Your time is up. The lock opens." : why === "key" ? "🔓 " + (who || "Your keyholder") + " gave you the key. You're free." : why === "code" ? "🔓 The code opened it. You're free." : why === "safeword" ? "🔓 Safeword: the lock is open." : "🔓 The lock is open.");
  try { drawPhone(); } catch (e) { /* closed */ }
}
// worn items that are one of our lock crafts (Craft.Name carries MARK), by group. Used by the safeword cleanup and the
// 0.34 wipe check (a lock craft still worn with no ST.klock means the saved data was deleted while it was on).
const wornLockCrafts = () => {
  const C = P(); if (!C || !Array.isArray(C.Appearance)) return [];
  const out = [];
  for (const g of ["ItemPelvis", "ItemPenis", "ItemVulva"]) {
    const it = typeof W.InventoryGet === "function" ? W.InventoryGet(C, g) : C.Appearance.find((i) => i && i.Asset && i.Asset.Group && i.Asset.Group.Name === g);
    if (it && it.Craft && String(it.Craft.Name || "").indexOf(MARK) >= 0) out.push({ g, it });
  }
  return out;
};
// take every worn lock craft off (safeword): unlock then remove, so an orphan lock comes off even with no ST.klock
function stripLockCrafts() {
  const found = wornLockCrafts(); const C = P();
  for (const { g, it } of found) {
    try { if (typeof W.InventoryUnlock === "function") W.InventoryUnlock(C, it); } catch (e) { /* fine */ }
    try { if (typeof W.InventoryRemove === "function") W.InventoryRemove(C, g); } catch (e) { /* fine */ }
  }
  if (found.length && C) { try { if (typeof W.CharacterRefresh === "function") W.CharacterRefresh(C, true, false); if (typeof W.ChatRoomCharacterUpdate === "function" && inRoom()) W.ChatRoomCharacterUpdate(C); } catch (e) { /* fine */ } }
  return found.length;
}
const klockSafeword = () => { KL.asking = null; KL.confirm = false; KL.dep = null; release("safeword"); try { stripLockCrafts(); } catch (e) { warn("safeword strip:", e); } try { lockItemsSafeword(); } catch (e) { warn("safeword locks:", e); } };

// ── messages (rooms and beeps both end up here) ──
function klockMsg(m, from) {
  from = Number(from); if (!from || from === me() || (S.blacklist || []).includes(from)) return;
  const id = Number(m.id) || 0, L = ST.klock, ok = !!L && L.id === id, who = ok ? lvl(L, from) : 0;
  if (["kOpen", "kAdd", "kSub"].includes(m.t)) {
    if (!ok) { kSend(from, "kState", { id, state: "off", why: "not active", acks: Number.isSafeInteger(Number(m.op)) ? { [from]: Number(m.op) } : {} }); return; }
    if (who < 1) return;
    if (m.op != null) {
      const op = Number(m.op); if (!Number.isSafeInteger(op) || op < 1) return;
      L.cmds = L.cmds && typeof L.cmds === "object" ? L.cmds : {};
      if (op <= (Number(L.cmds[from]) || 0)) { tellState(L); return; }
      L.cmds[from] = op; save();
    }
  }
  switch (m.t) {
    case "kReq": {   // someone asks me to hold their key (role "dep": the keyholder wants me to be able to open it too)
      if (S.keyHold === false) { kSend(from, "kAck", { id, ok: false }); return; }
      const active = ST.kholds[from];
      if (active && active.id === id && active.role !== "dep") { kSend(from, "kAck", { id, ok: true, salt: active.pinSalt, ph: active.pinHash }); return; }
      const pending = ST.kreqs[from];
      if (pending && pending.id === id) { pending.at = now(); save(); return; }
      if (!rateOk(from, "kReq", 20000) || (Object.keys(ST.kreqs).length >= 5 && !ST.kreqs[from])) return;
      const pen = PENS.some(([, v]) => v === Number(m.pen)) ? Number(m.pen) : 0;
      ST.kreqs[from] = { id, name: nameOf(from), gear: m.gear === "cage" ? "cage" : "belt", ms: clamp(Number(m.ms) || 0, 0, 30 * DAY), pen, hideOk: !!m.hideOk, pin: !!m.pin, role: m.role === "dep" ? "dep" : "holder", at: now() }; save();
      local("🔑 " + nameOf(from) + (m.role === "dep" ? " asks you to be able to open their lock too" : " asks you to hold their key") + ". Answer in the Key app on your phone."); break;
    }
    case "kAck": {   // my keyholder answered
      const A = KL.asking;
      if (A && A.mn === from && A.id === id) { KL.asking = null; if (m.ok) startLock(A, m); else local(nameOf(from) + " said no, so nothing was locked."); break; }
      const D = KL.dep;
      if (D && D.mn === from && ok && D.id === id) {
        KL.dep = null;
        if (m.ok && L.deps.length < DEPS_MAX && !L.deps.some((d) => d.mn === from)) { L.deps.push({ mn: from, name: nameOf(from) }); logE(L, nameOf(from) + " can open it too"); reseal(L); save(); tellState(L); local("🔑 " + nameOf(from) + " can open your lock too."); }
        else local(nameOf(from) + " said no.");
      }
      break;
    }
    case "kOpen": if (who >= 1) release("key", nameOf(from)); break;
    case "kAdd": case "kSub": {
      if (who < 1) return;
      const ms = clamp(Number(m.ms) || 0, 0, 7 * DAY); if (!ms) return;
      if (!ms) { tellState(L); return; }
      if (m.t === "kAdd") L.end = L.end ? Math.min(L.end + ms, now() + 30 * DAY) : now() + ms;
      else if (L.end) L.end = Math.max(now() + MIN, L.end - ms); else return;
      syncKey(L); logE(L, nameOf(from) + (m.t === "kAdd" ? " added " : " took off ") + dur(ms));
      reseal(L); save(); tellState(L); local("🔒 " + nameOf(from) + (L.hide ? " changed your time." : " set your time: " + dur(L.end - now()) + " left.")); break;
    }
    case "kHide": {   // only the main keyholder, and only if the wearer allowed it when she locked in
      if (who !== 2 || !L.hideOk) return;
      L.hide = !!m.on; logE(L, L.hide ? "Time hidden" : "Time shown"); save(); tellState(L);
      local("🔒 " + nameOf(from) + (L.hide ? " hid your time." : " shows your time again.")); break;
    }
    case "kDeputy": {   // the main keyholder adds or removes someone who can open it too
      if (who !== 2) return;
      const mn = Number(m.mn); if (!mn || mn === me() || mn === L.holder) return;
      if (m.on) {
        if (L.deps.length >= DEPS_MAX || L.deps.some((d) => d.mn === mn) || !(peers.has(mn) && charOf(mn))) return;
        KL.dep = { mn, id: L.id, at: now() };
        kSend(mn, "kReq", { id: L.id, role: "dep", gear: L.gear, ms: L.end ? Math.max(0, L.end - now()) : 0, pen: L.pen || 0, hideOk: !!L.hideOk, pin: false });
      } else if (L.deps.some((d) => d.mn === mn)) {
        L.deps = L.deps.filter((d) => d.mn !== mn); kSend(mn, "kState", { id: L.id, state: "off", why: "removed" }); logE(L, nameOf(mn) + " can no longer open it"); reseal(L); save(); tellState(L);
      }
      break;
    }
    case "kGear": {   // the main keyholder picks the chastity item; it has to fit the wearer's body and exist in this game
      if (who !== 2) return;
      const opt = gearOptions(myAnat()).find((o) => o.group === String(m.group) && o.asset === String(m.asset));
      if (!opt || (opt.group === L.group && opt.asset === L.asset)) { tellState(L); return; }
      const was = { gear: L.gear, choice: L.choice, group: L.group, asset: L.asset };
      unequip(L); L.gear = opt.kind; L.choice = { group: opt.group, asset: opt.asset };
      const why = equip(L); L.fix = now();
      if (why) { Object.assign(L, was); equip(L); logE(L, "Couldn't wear " + opt.label + ": " + why); tell(L, "kEvt", { e: "gearfail" }); local("🔒 " + nameOf(from) + " picked a " + opt.label + ", but it couldn't go on (" + why + "). The old one stays."); }
      else { logE(L, nameOf(from) + " put you in: " + opt.label); local("🔒 " + nameOf(from) + " put you in a " + opt.label + "."); }
      reseal(L); save(); tellState(L); break;
    }
    case "kRule": {   // the main keyholder sets what you may do while locked
      if (who !== 2) return;
      const r = { toys: !!m.toys, set: !!m.set }, was = L.rules || {};
      if (r.toys === !!was.toys && r.set === !!was.set) return;
      L.rules = r; logE(L, nameOf(from) + ": own toys " + (r.toys ? "allowed" : "not allowed") + ", settings " + (r.set ? "open" : "locked"));
      reseal(L); save(); tellState(L); local("🔒 " + nameOf(from) + (r.toys !== !!was.toys ? (r.toys ? " lets you play with your own toys again." : " took your own toys away from you.") : r.set ? " lets you change your key and remote settings." : " locked your key and remote settings.")); break;
    }
    case "kPin": {   // the main keyholder gives a new code (only if the lock has one)
      if (who !== 2 || !L.pin || !/^[a-z0-9]{1,16}$/.test(String(m.salt)) || !/^[a-z0-9]{1,16}$/.test(String(m.h))) return;
      L.pin = { salt: String(m.salt), h: String(m.h) }; L.pinBad = 0; L.pinLock = 0; logE(L, "New code"); reseal(L); save(); local("🔑 " + nameOf(from) + " changed your code."); break;
    }
    case "kEvt": {   // the wearer tells her keyholders something happened
      const h = ST.kholds[from]; if (!h || h.id !== id || !EVT[m.e] || !rateOk(from, "kEvt:" + m.e, 1500)) return;
      const add = clamp(Number(m.add) || 0, 0, 24 * 60), s = EVT[m.e] + (add ? " (+" + add + " min)" : "");
      h.log = (h.log || []).concat([{ t: now(), s }]).slice(-20); save();
      local("🔑 " + h.name + " " + s + "."); break;
    }
    case "kState": {   // the wearer tells me how it stands
      const h = ST.kholds[from]; if (!h || h.id !== id) return;
      if (m.state === "on") {
        const first = !h.ok; h.ok = true; h.end = Number(m.end) || 0; h.seen = now(); h.silentNoted = false;
        const ack = m.acks && typeof m.acks === "object" ? Number(m.acks[me()]) : NaN;
        if (h.pend && (!h.pend.op || !m.acks || ack === Number(h.pend.op))) { h.pend = null; h.pendAt = 0; }
        h.hide = !!m.hide; h.hideOk = !!m.hideOk; h.pinOn = !!m.pin; h.pen = PENS.some(([, v]) => v === Number(m.pen)) ? Number(m.pen) : 0;
        h.tier = kTier(m.tier); h.anat = m.anat && typeof m.anat === "object" ? { c: !!m.anat.c, p: !!m.anat.p } : null; h.asset = /^[A-Za-z0-9_]{1,60}$/.test(String(m.asset)) ? String(m.asset) : ""; h.rules = m.rules && typeof m.rules === "object" ? { toys: !!m.rules.toys, set: !!m.rules.set } : null;
        if (m.gear === "belt" || m.gear === "cage") h.gear = m.gear;
        h.deps = (Array.isArray(m.deps) ? m.deps : []).slice(0, DEPS_MAX).filter((d) => d && Number(d.mn)).map((d) => ({ mn: Number(d.mn), name: clip(d.name, 40) }));
        save(); if (first) local("🔑 " + nameOf(from) + " is locked in. You " + (h.role === "dep" ? "can open it too" : "hold the key") + ".");
      } else { delete ST.kholds[from]; save(); local("🔓 " + nameOf(from) + "'s lock ended (" + clip(m.why || "opened", 40) + ")."); }
      break;
    }
    case "kLost": {   // 0.34: my wearer's saved lock data was wiped while their lock was still on; offer to rebuild it
      const h = ST.kholds[from];
      if (!h || !h.ok || h.role === "dep" || !rateOk(from, "kLost", 30000)) return;
      kSend(from, "kRestore", { id: h.id, gear: h.gear, end: h.end || 0, pen: h.pen || 0, hideOk: !!h.hideOk, salt: h.pinSalt || "", ph: h.pinHash || "", tier: h.tier || "", asset: h.asset || "", deps: (h.deps || []).map((d) => ({ mn: d.mn, name: d.name })) });
      break;
    }
    case "kRestore": {   // 0.34: my keyholder says the wiped lock can be rebuilt from what they still hold
      if (from !== (Number(S.keyHolder) || 0) || ST.klock) return;   // only my current main keyholder, and only when I'm not already locked
      const gear = m.gear === "cage" ? "cage" : m.gear === "belt" ? "belt" : null; if (!gear) return;
      const salt = /^[a-z0-9]{1,16}$/.test(String(m.salt)) ? String(m.salt) : "", ph = /^[a-z0-9]{1,16}$/.test(String(m.ph)) ? String(m.ph) : "";
      const tier = kTier(m.tier), asset = /^[A-Za-z0-9_]{1,60}$/.test(String(m.asset)) ? String(m.asset) : "";
      const opt = asset ? gearOptions(myAnat()).find((o) => o.asset === asset) : null;
      const end = Number(m.end) > now() ? Number(m.end) : 0;
      const deps = (Array.isArray(m.deps) ? m.deps : []).slice(0, DEPS_MAX).filter((d) => d && Number(d.mn) && Number(d.mn) !== me() && Number(d.mn) !== from).map((d) => ({ mn: Number(d.mn), name: clip(d.name, 40) }));
      const id = Number.isSafeInteger(Number(m.id)) && Number(m.id) > 0 ? Number(m.id) : 100000 + Math.floor(Math.random() * 899999);
      const L = { id, gear, group: "", asset: "", holder: from, holderName: nameOf(from), start: now(), end, deps, cmds: {}, pen: PENS.some(([, v]) => v === Number(m.pen)) ? Number(m.pen) : 0, penAdded: 0, hideOk: !!m.hideOk, hide: false, pin: salt && ph ? { salt, h: ph } : null, pinBad: 0, pinLock: 0, log: [], out: false, tamper: 1, rules: { toys: false, set: false }, choice: opt ? { group: opt.group, asset: opt.asset } : null, lockId: tier };
      const why = equip(L);
      if (why) { kSend(from, "kState", { id: L.id, state: "off", why: "it couldn't be put on" }); local("Couldn't put your lock back: " + why); break; }
      logE(L, "Your lock was rebuilt from " + L.holderName + "'s key after the saved data was lost");
      ST.klock = L; reseal(L); KL.seenSeal = true;
      ST.key = { start: L.start, end: L.end || L.start + 7 * DAY, begs: 0, lastBeg: 0, notified: false, lock: true, open: !L.end };
      save(); tellState(L);
      local("🔒 Your lock was put back from " + L.holderName + "'s key. " + (L.end ? "It opens in " + dur(L.end - now()) + "." : "Only " + L.holderName + " can open it.") + " The safeword always opens it.");
      break;
    }
  }
  try { drawPhone(); } catch (e) { /* closed */ }
}

// ── the keyholder ──
function holdAnswer(mn, ok) {
  const r = ST.kreqs[mn]; if (!r) return; delete ST.kreqs[mn];
  const ack = { id: r.id, ok: !!ok };
  if (ok) {
    const E = { id: r.id, name: r.name, gear: r.gear, start: now(), end: r.ms ? now() + r.ms : 0, seen: now(), pend: null, ok: false, role: r.role, pen: r.pen, hideOk: r.hideOk, hide: false, pin: "", pinSalt: "", pinHash: "", pinOn: false, log: [], deps: [] };
    if (r.pin && r.role === "holder") { const p = mkPin(); E.pin = p.pin; E.pinSalt = p.salt; E.pinHash = p.h; ack.salt = p.salt; ack.ph = p.h; }
    KL.more = null; KL.showPin = null; ST.kholds[mn] = E;   // confirmed when their first "on" arrives
  }
  kSend(mn, "kAck", ack); save();
}
function holdCmd(mn, t, ms) {
  const h = ST.kholds[mn]; if (!h) return;
  h.opSeq = (Number(h.opSeq) || 0) + 1;
  h.pend = { t, ms: ms || 0, op: h.opSeq }; h.pendAt = now(); save(); kSend(mn, t, { id: h.id, ms: ms || 0, op: h.opSeq });
  KL.info = t === "kOpen" ? "Sent the key to " + h.name + "." : (t === "kAdd" ? "Sent +" : "Sent -") + dur(ms) + " to " + h.name + ".";
}
// the lock screen in the game (41-lock-items.js): am I holding this person's key through the Key app, and give it to them
const klockHeld = (mn) => !!(ST.kholds && ST.kholds[mn]);
function klockGiveKey(mn) { if (!klockHeld(mn)) return false; holdCmd(Number(mn), "kOpen", 0); return true; }
function holdDo(mn, t, data) { const h = ST.kholds[mn]; if (h && h.role !== "dep") kSend(mn, t, Object.assign({ id: h.id }, data || {})); }
function klockPeer(mn) {
  mn = Number(mn); if (!mn) return;
  const L = ST.klock;
  if (L && targets(L).includes(mn)) kSend(mn, "kState", Object.assign({ id: L.id }, stateMsg(L)));
  const h = ST.kholds[mn];
  if (h && h.pend) kSend(mn, h.pend.t, { id: h.id, ms: h.pend.ms || 0, op: h.pend.op });
}

// ── the clock: called every few seconds ──
function klockTick() {
  const t = now(), L = ST.klock;
  for (const [mn, r] of Object.entries(ST.kreqs)) if (t - r.at > 15 * MIN) delete ST.kreqs[mn];
  if (KL.asking && t - KL.asking.at > 3 * MIN) { KL.asking = null; local("No answer from your keyholder, so nothing was locked."); }
  else if (KL.asking && t - (KL.asking.sentAt || KL.asking.at) >= STATE_HEARTBEAT) {
    const A = KL.asking; if (kSend(A.mn, "kReq", Object.assign({ id: A.id }, A))) A.sentAt = t;
  }
  if (KL.dep && t - KL.dep.at > 3 * MIN) KL.dep = null;
  if (L) {
    // 0.34 tamper seal: if the saved data was edited to weaken the lock (shorter end, smaller penalty, weaker gear…),
    // put the sealed core back and tell the keyholders. A missing seal (old save) or a different lock id is adopted
    // silently instead of alarming.
    const seal = ST.kseal;
    if (seal && seal.core && seal.id === L.id) {
      if (sealSig(sealCore(L)) !== sealSig(seal.core)) {
        restoreCore(L, seal.core); L.tamper = (L.tamper || 0) + 1;
        logE(L, "The saved lock settings were tampered with and restored");
        tell(L, "kEvt", { e: "seal" });
        local("🔒 Your lock settings were changed in the saved data and put back. " + L.holderName + " has been told.");
        reseal(L); save();
      }
    } else if (!seal || !seal.core) { if (!KL.seenSeal) { KL.seenSeal = true; reseal(L); } }   // seal lost: adopt once, no alarm
    else reseal(L);   // a different lock got in: re-seal it
    if (L.end && t >= L.end) release("timer");
    else if (t - (stateSentAt.get(L.id) || L.start) >= STATE_HEARTBEAT) tellState(L);
    else if (!worn(L)) {
      if (!L.out && t - L.start > 30000) { L.out = true; L.tamper = (L.tamper || 0) + 1; const add = penalize(L, "tamper"); save(); local("🔒 It came off" + (add ? ": +" + add + " min." : ".")); }
      if (t - (L.fix || 0) > 8000) {
        L.fix = t; const why = equip(L);
        if (t - (L.noteAt || 0) > MIN) { L.noteAt = t; local(why ? "🔒 Couldn't put the " + gname(L.gear) + " back on: " + why : "🔒 The lock held: your " + gname(L.gear) + " is back on."); }
      }
    } else if (L.out) { L.out = false; save(); }
  } else {
    // 0.34 wipe check: a lock craft still worn but no ST.klock means the saved data was deleted while it was on.
    // Ask the main keyholder to restore it (they answer kRestore only if they still hold the key). Skipped for 2 min
    // after a release so a legitimate unlock doesn't false-positive, and rate-limited to about one probe every 2 min.
    const kh = Number(S.keyHolder) || 0;
    if (kh && wornLockCrafts().length && t - KL.relaxedAt > 2 * MIN && t - KL.lostAt > 2 * MIN) { KL.lostAt = t; kSend(kh, "kLost", {}); }
  }
  for (const [mn, h] of Object.entries(ST.kholds)) if (!h.ok && t - h.start > 5 * MIN) delete ST.kholds[mn];   // they never finished locking
  for (const [mn, h] of Object.entries(ST.kholds)) if (h.pend && t - (h.pendAt || 0) > 30000) { h.pendAt = t; kSend(Number(mn), h.pend.t, { id: h.id, ms: h.pend.ms || 0, op: h.pend.op }); }
  // 0.34: a wearer who stops checking in (no heartbeat for 3 min) gets a one-time note for the keyholder
  for (const [mn, h] of Object.entries(ST.kholds)) if (h.ok && !h.silentNoted && h.seen && t - h.seen > 3 * MIN) { h.silentNoted = true; local("🔑 " + h.name + " hasn't checked in for a while — their lock may have been opened or the data changed."); save(); }
  const sig = (L ? Math.floor(((L.end || 0) - t) / MIN) + "|" + worn(L) + "|" + (L.log || []).length + "|" + !!L.hide + "|" + (L.deps || []).length + "|" + Math.floor(((L.pinLock || 0) - t) / 30000) : "-") + "|" + Object.keys(ST.kreqs).length + "|" + Object.values(ST.kholds).map((h) => Math.floor(((h.end || 0) - t) / MIN) + String(!!h.pend) + (h.log || []).length + !!h.hide + (h.deps || []).length).join(",") + "|" + !!KL.asking;
  const ch = sig !== KL.sig; KL.sig = sig; return ch;
}
const klockBadge = () => Object.keys(ST.kreqs).length;
const klockLine = () => { const L = ST.klock; return !L ? "" : L.end && !L.hide ? "Locked, " + dur(Math.max(0, L.end - now())) + " left" : L.end ? "Locked, time hidden" : "Locked, no time"; };

// ── the screen ──
function klockClick(d) {
  const a = d.kl, s = sel();
  if (a === "pad") { KL.info = ""; const x = tierOf(d.id); if (!d.id) s.tier = ""; else if (x && !owned(x.id)) KL.info = "You don't own a " + x.name + " yet. Get one in the Playmate Locks app."; else if (x) { s.tier = x.id; Object.assign(s, x.t); } }
  else if (a === "gear") s.gear = d.g === "cage" ? "cage" : "belt";
  else if (a === "time") s.ms = Number(d.ms) || 0;
  else if (a === "holder") s.holder = Number(d.mn) || 0;
  else if (a === "pen") s.pen = PENS.some(([, v]) => v === Number(d.m)) ? Number(d.m) : 0;
  else if (a === "hideok") s.hideOk = !s.hideOk;
  else if (a === "pinon") s.pin = !s.pin;
  else if (a === "psave") { KL.info = ""; const el = document.getElementById("pm-kl-psave"); const nm = el ? String(el.value || "").trim().slice(0, 40) : ""; if (!nm) KL.info = "Give the preset a name first."; else { const list = S.kpresets || (S.kpresets = []); if (list.length >= 8) KL.info = "Eight presets is the max — delete one first."; else { list.push({ name: nm, gear: s.gear, ms: s.ms, pen: s.pen, hideOk: s.hideOk, pin: s.pin, tier: s.tier }); save(); KL.info = "Saved the preset “" + nm + "”."; } } }
  else if (a === "pload") { const p = (S.kpresets || [])[Number(d.i)]; if (p) { KL.info = ""; s.gear = p.gear === "cage" ? "cage" : "belt"; s.ms = Math.min(Math.max(0, Number(p.ms) || 0), 40 * 86400000); s.pen = PENS.some(([, v]) => v === Number(p.pen)) ? Number(p.pen) : 0; s.hideOk = !!p.hideOk; s.pin = !!p.pin; const pt = p.tier || ""; if (!pt || owned(pt)) s.tier = pt; } }
  else if (a === "pdel") { const list = S.kpresets || []; const i = Number(d.i); if (list[i]) { list.splice(i, 1); save(); KL.info = ""; } }
  else if (a === "ask") { KL.info = ""; if (!s.holder) KL.info = "Pick a keyholder first."; else KL.confirm = true; }
  else if (a === "cancel") { KL.confirm = false; KL.asking = null; }
  else if (a === "yes") { KL.confirm = false; KL.info = askLock(); }
  else if (a === "accept") holdAnswer(Number(d.mn), true);
  else if (a === "decline") holdAnswer(Number(d.mn), false);
  else if (a === "give") { const k = d.mn; if (KL.hconf[k] && now() < KL.hconf[k]) { KL.hconf[k] = 0; holdCmd(Number(k), "kOpen", 0); } else KL.hconf[k] = now() + 5000; }
  else if (a === "add") holdCmd(Number(d.mn), "kAdd", Number(d.ms) || HOUR);
  else if (a === "sub") holdCmd(Number(d.mn), "kSub", Number(d.ms) || HOUR);
  else if (a === "hide") { const h = ST.kholds[Number(d.mn)]; if (h) { h.hide = !h.hide; save(); holdDo(Number(d.mn), "kHide", { on: h.hide }); } }
  else if (a === "more") KL.more = KL.more === d.mn ? null : d.mn;
  else if (a === "dep") holdDo(Number(d.mn), "kDeputy", { mn: Number(d.who), on: d.on === "1" });
  else if (a === "newcode") { const h = ST.kholds[Number(d.mn)]; if (h && h.pinOn && h.role !== "dep") { const p = mkPin(); h.pin = p.pin; h.pinSalt = p.salt; h.pinHash = p.h; save(); holdDo(Number(d.mn), "kPin", { salt: p.salt, h: p.h }); KL.showPin = d.mn; } }
  else if (a === "showpin") KL.showPin = KL.showPin === d.mn ? null : d.mn;
  else if (a === "gearpick") { const h = ST.kholds[Number(d.mn)]; if (h && h.role !== "dep") { KL.info = "Sent to " + h.name + "."; holdDo(Number(d.mn), "kGear", { group: String(d.g), asset: String(d.a) }); } }
  else if (a === "rule") { const h = ST.kholds[Number(d.mn)]; if (h && h.role !== "dep" && h.rules && (d.r === "toys" || d.r === "set")) { h.rules = Object.assign({}, h.rules, { [d.r]: !h.rules[d.r] }); save(); holdDo(Number(d.mn), "kRule", h.rules); } }
  else if (a === "forget") { delete ST.kholds[Number(d.mn)]; save(); }
  else if (a === "code") { const el = document.getElementById("pm-kl-pin"); KL.info = tryPin(el ? el.value : ""); }
  else if (a === "safeword") { if (now() < KL.sw) { KL.sw = 0; klockSafeword(); } else KL.sw = now() + 5000; }
  drawPhone();
}
const when = (t) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const logHtml = (log, n) => (log && log.length ? `<div class="ky-note" style="margin-top:6px">${log.slice(-n).reverse().map((e) => esc(when(e.t) + "  " + e.s)).join("<br>")}</div>` : "");
// the main keyholder's extra controls: which chastity, and what the wearer may still do
function holdExtras(mn, h) {
  if (!h.anat || !h.rules) return `<div>Chastity and rules: ${esc(h.name)} needs Playmates 0.26 or newer.</div>`;
  const opts = gearOptions(h.anat), cur = h.asset ? opts.find((o) => o.asset === h.asset) : null;
  const body = h.anat.c && h.anat.p ? "cock and pussy" : h.anat.c ? "cock" : "pussy";
  const pick = opts.length ? opts.map((o) => `<button data-kl="gearpick" data-mn="${mn}" data-g="${esc(o.group)}" data-a="${esc(o.asset)}" class="${o.asset === h.asset ? "" : "dim"}" aria-pressed="${o.asset === h.asset}">${esc(o.label)}</button>`).join("") : "<span>No chastity items found in this game.</span>";
  const rule = (r, on, off) => `<button data-kl="rule" data-mn="${mn}" data-r="${r}" class="${h.rules[r] ? "dim" : ""}" aria-pressed="${!h.rules[r]}">${h.rules[r] ? on : off}</button>`;
  return `<div style="margin-top:4px">Chastity (${esc(body)}): <b>${esc(cur ? cur.label : h.asset ? assetLabel("", h.asset) : gname(h.gear))}</b></div><div>${pick}</div>
    <div style="margin-top:4px">While locked</div><div>${rule("toys", "Own toys: allowed", "Own toys: not allowed")}${rule("set", "Settings: open", "Settings: locked")}</div>`;
}
// { html, locked }: the wearer's screen is the lock card when locked, the lock-up form when not; the keyholder bits show either way
function klockBody() {
  const L = ST.klock, t = now(), out = [], room = [...peers.keys()].filter((mn) => charOf(mn));
  for (const [mn, r] of Object.entries(ST.kreqs)) {
    const terms = r.role === "dep" ? "" : (r.pen ? " Each removal or wrong code adds " + r.pen + " min." : "") + (r.hideOk ? " You may hide the time." : "") + (r.pin ? " It also opens with a code you'll get." : "");
    out.push(`<div class="rc-s"><h4>${esc(r.name)} ${r.role === "dep" ? "asks you to be able to open their lock too" : "asks you to hold their key"}</h4><div class="ky-note">A ${esc(gname(r.gear))}, ${r.ms ? esc(dur(r.ms)) : "no time set, so only you can open it"}.${esc(terms)} You can open it any time from this app.</div><button data-kl="accept" data-mn="${mn}">Accept</button><button class="red" data-kl="decline" data-mn="${mn}">Decline</button></div>`);
  }
  const holds = Object.entries(ST.kholds);
  if (holds.length) out.push(`<div class="rc-s"><h4>Keys you hold</h4>${holds.map(([mn, h]) => {
    const main = h.role !== "dep", more = KL.more === mn;
    const tm = h.hide && !main ? "hidden" : h.end ? esc(dur(Math.max(0, h.end - t))) + " left" : "no time set";
    const subs = h.end ? `<button data-kl="sub" data-mn="${mn}" data-ms="${HOUR}">-1 h</button><button data-kl="sub" data-mn="${mn}" data-ms="${6 * HOUR}">-6 h</button>` : "";
    const adds = (h.deps || []).map((x) => `<span class="ky-note">${esc(x.name)}${main ? ` <button class="dim" data-kl="dep" data-mn="${mn}" data-who="${x.mn}" data-on="0">Remove</button>` : ""}</span>`).join(" ");
    const cand = room.filter((c) => c !== Number(mn) && !(h.deps || []).some((x) => x.mn === c));
    const detail = more ? `<div class="ky-note" style="margin-top:6px">${main && h.hideOk ? `<button data-kl="hide" data-mn="${mn}">${h.hide ? "Show their time" : "Hide their time"}</button>` : ""}${main && h.pinOn ? `<button data-kl="showpin" data-mn="${mn}">${KL.showPin === mn ? "Hide code" : "Show code"}</button><button data-kl="newcode" data-mn="${mn}">New code</button>${KL.showPin === mn ? `<b> ${esc(h.pin || "")}</b>` : ""}` : ""}
      ${h.pen ? `<div>Penalty: ${h.pen} min per removal or wrong code.</div>` : ""}${main ? holdExtras(mn, h) : ""}${main ? `<div>Others who can open it: ${adds || "none"}</div>${(h.deps || []).length < DEPS_MAX && cand.length ? cand.map((c) => `<button class="dim" data-kl="dep" data-mn="${mn}" data-who="${c}" data-on="1">+ ${esc(nameOf(c))}</button>`).join("") : ""}` : ""}${logHtml(h.log, 6)}</div>` : "";
    return `<div style="margin:6px 0"><b>${esc(h.name)}</b> <span class="ky-note">${esc(gname(h.gear))}, ${tm}${main ? "" : ", you can open it too"}${h.pend ? ", waiting for it to arrive" : ""}${h.silentNoted ? ", no check-in for a while" : ""}</span><div><button data-kl="give" data-mn="${mn}">${KL.hconf[mn] && t < KL.hconf[mn] ? "Tap again to give the key" : "Give the key"}</button><button data-kl="add" data-mn="${mn}" data-ms="${HOUR}">+1 h</button><button data-kl="add" data-mn="${mn}" data-ms="${6 * HOUR}">+6 h</button><button data-kl="add" data-mn="${mn}" data-ms="${DAY}">+1 day</button>${subs}<button class="dim" data-kl="more" data-mn="${mn}">${more ? "Less" : "More"}</button>${h.pend ? `<button class="dim" data-kl="forget" data-mn="${mn}">Forget</button>` : ""}</div>${detail}</div>`;
  }).join("")}</div>`);
  if (L) {
    const frac = L.end ? clamp((t - L.start) / (L.end - L.start), 0, 1) : 0, worn0 = worn(L), names = [L.holderName].concat((L.deps || []).map((d) => d.name));
    const timeLine = L.end ? (L.hide ? `<div class="ky-note">The time is hidden by ${esc(L.holderName)}. It opens when the time is up, or when ${esc(L.holderName)} gives you the key.</div>` : `<div class="ky-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(frac * 100)}"><i style="width:${Math.round(frac * 100)}%"></i></div><div class="ky-note">${esc(left(L))} left, or when ${esc(L.holderName)} gives you the key.</div>`) : `<div class="ky-note">No time set. Only ${esc(L.holderName)} can open it.</div>`;
    const pinBox = L.pin ? `<div class="ky-note" style="margin-top:6px">${t < (L.pinLock || 0) ? "Locked out of the code for " + esc(dur(L.pinLock - t)) + "." : "It also opens with the six-digit code " + esc(L.holderName) + " holds."}</div><div><input id="pm-kl-pin" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="Code" aria-label="Six-digit code"><button data-kl="code">Open</button></div>` : "";
    out.unshift(`<div class="rc-s"><h4>Locked in</h4><div class="ky-big">${esc(L.asset ? assetLabel(L.group, L.asset) : gname(L.gear))}</div>${timeLine}<div class="ky-note">It won't come off any other way${worn0 ? "" : " (it's coming back on)"}. ${esc(names.length > 1 ? names.join(", ") + " hold the key" : L.holderName + " holds the key")}.${L.pen ? " A removal or wrong code adds " + L.pen + " min" + ((L.penAdded || 0) ? " (+" + Math.round(L.penAdded / MIN) + " so far)" : "") + "." : ""}</div><div class="ky-note" style="margin-top:4px">${esc(L.holderName)} picks your chastity. Your own toys: ${L.rules && L.rules.toys ? "allowed" : "not allowed"}. Key, remote and real-toy settings: ${L.rules && L.rules.set ? "open" : "locked"}.</div>${pinBox}${KL.info ? `<div class="ky-info" role="status">${esc(KL.info)}</div>` : ""}${logHtml(L.log, 5)}<button class="red" data-kl="safeword">${t < KL.sw ? "Tap again: safeword, open the lock" : "Safeword: open the lock"}</button></div>`);
    return { html: out.join(""), locked: true };
  }
  const s = sel(), a = anatomy(P()), gears = [a.pussy || !a.cock ? "belt" : null, a.cock ? "cage" : null].filter(Boolean), who = s.holder && !room.includes(s.holder) ? 0 : s.holder;
  const termsTxt = (s.pen ? " Each removal or wrong code adds " + s.pen + " min." : "") + (s.hideOk ? " " + nameOf(who) + " may hide the time." : "") + (s.pin ? " It also opens with a code only " + nameOf(who) + " has." : "");
  const pres = S.kpresets || [];
  let form;
  if (KL.asking) form = `<div class="rc-s"><h4>Waiting for ${esc(nameOf(KL.asking.mn))}</h4><div class="ky-note">They have to accept before anything is locked.</div><button data-kl="cancel">Cancel</button></div>`;
  else if (KL.confirm) form = `<div class="rc-s"><h4>Lock yourself in?</h4><div class="ky-note">A ${esc(gname(s.gear))} will go on and a padlock will lock it, ${s.ms ? "for " + esc(dur(s.ms)) : "with <b>no time set</b>"}.${esc(termsTxt)} ${esc(nameOf(who))} has to accept first. After that it only comes off when ${s.ms ? "the time is up or " : ""}${esc(nameOf(who))} gives you the key. While locked, ${esc(nameOf(who))} can change which chastity you wear and decides whether you may play with your own toys, and your key, remote and real-toy settings are locked. The safeword always opens it.</div><button class="red" data-kl="yes">Yes, lock me in</button><button data-kl="cancel">Cancel</button></div>`;
  else form = `<div class="rc-s"><h4>Lock yourself in</h4><div class="ky-note">A real ${esc(gears.map(gname).join(" or "))} in the game that only comes off when the time is up or your keyholder gives you the key.</div>
    <div class="ky-note" style="margin-top:6px">Lock</div><button data-kl="pad" data-id="" class="${s.tier ? "dim" : ""}" title="The free basic lock">Plain</button>${TIERS.map((x) => `<button data-kl="pad" data-id="${x.id}" title="${esc(x.blurb)}" class="${s.tier === x.id ? "" : "dim"}">${esc(x.name)}${owned(x.id) ? " ×" + have(x.id) : " 🔒"}</button>`).join("")}<div class="ky-note">${esc(s.tier ? tierOf(s.tier).blurb : "The free basic lock: you set the terms below.")}</div>
    ${gears.length > 1 ? `<div class="ky-note" style="margin-top:6px">Wear</div>${gears.map((g) => `<button data-kl="gear" data-g="${g}" class="${s.gear === g ? "" : "dim"}">${esc(gname(g))}</button>`).join("")}` : ""}
    <div class="ky-note" style="margin-top:6px">For how long</div>${PRESETS.map(([l, ms]) => `<button data-kl="time" data-ms="${ms}" class="${s.ms === ms ? "" : "dim"}">${l}</button>`).join("")}
    <div class="ky-note" style="margin-top:6px">Time added each time it comes off or a wrong code is tried</div>${PENS.map(([l, v]) => `<button data-kl="pen" data-m="${v}" class="${s.pen === v ? "" : "dim"}">${l}</button>`).join("")}
    <div class="ky-note" style="margin-top:6px">Extras</div><button data-kl="hideok" class="${s.hideOk ? "" : "dim"}">Keyholder may hide the time: ${s.hideOk ? "on" : "off"}</button><button data-kl="pinon" class="${s.pin ? "" : "dim"}">Opens with a code too: ${s.pin ? "on" : "off"}</button>
    <div class="ky-note" style="margin-top:6px">Presets</div>${pres.length ? pres.map((p, i) => `<button data-kl="pload" data-i="${i}" title="Fill the form with this preset">${esc(p.name)}</button><button class="dim" data-kl="pdel" data-i="${i}" title="Delete this preset" aria-label="Delete ${esc(p.name)}">✕</button>`).join("") : `<span class="ky-note">None saved. Set the terms above, give them a name, and save.</span>`}<div style="margin-top:4px"><input id="pm-kl-psave" maxlength="40" autocomplete="off" placeholder="Preset name" aria-label="Preset name"><button data-kl="psave">Save these as a preset</button></div>
    <div class="ky-note" style="margin-top:6px">Keyholder (here in the room, running Playmates)</div>${room.length ? room.map((mn) => `<button data-kl="holder" data-mn="${mn}" class="${who === mn ? "" : "dim"}">${esc(nameOf(mn))}</button>`).join("") : `<div class="ky-note">Nobody here is running Playmates.</div>`}
    <div style="margin-top:8px"><button data-kl="ask" ${who ? "" : "disabled"}>Lock me in…</button></div></div>`;
  if (!KL.confirm && who !== s.holder) s.holder = who;
  if (KL.confirm && !who) KL.confirm = false;
  out.unshift(form + (KL.info ? `<div class="ky-info">${esc(KL.info)}</div>` : ""));
  return { html: out.join(""), locked: false };
}
// tells my keyholders something happened (a pause, a missed check-in); returns how many were told
function klockAlert(e) { const L = ST.klock; if (!L || !EVT[e]) return 0; logE(L, "I " + EVT[e]); save(); tell(L, "kEvt", { e }); return targets(L).length; }
export { cyrb, klockHeld, klockGiveKey, gearOptions, kindsFor, klockAlert, klockBody, klockClick, klockTick, klockBadge, klockLine, klockMsg, klockPeer, klockBeep, klockSafeword, tryPin, findGear, KB as KEY_BEEP };
