import { W, warn, now } from "../core/00-core.js";
import { S, ST, save } from "../core/01-settings.js";
import { ROLE_RANK, SETUP_MS, have, roleRankOf, tierHas } from "../physical/40-lock-tiers.js";
import { hook } from "./12-hooks.js";
import { P, charOf, inRoom, nameOf } from "./02-game-helpers.js";
import { local, send } from "../interaction/03-talking.js";
import { cyrb, klockGiveKey, klockHeld } from "../physical/31-chastity.js";
import { lockScreenTick, openLockScreen } from "./42-lock-screen.js";
import { EXTRA_ART } from "./29-items.js";
import { ART_CIPHER, ART_ROLE, ART_CHRONO, ART_SOLE } from "./lock-art.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  PLAYMATE LOCK ITEMS (0.31): the padlocks are real items in the game's own item menu (the Misc group, next to the game's padlocks), with their own pictures.
//  You get one in your item menu for every lock of that tier you own (buy it in the Lockshop); when you lock yourself in with it, that padlock goes on your
//  chastity, and it's used up. Same mechanism as the cock milker (29-items.js): AssetAdd to register, an image hook for the menu icon, a local InventoryAdd.
//  A tier without its own picture yet keeps using the game's padlock it's listed with (see TIERS in 40-lock-tiers.js). To give a tier its item: add its
//  picture to lock-art.js, then a row to ITEMS below and `item: "<name>"` on the tier.
// ════════════════════════════════════════════════════════════════════════════════════════════════
const FAM = "Female3DCG", GROUP = "ItemMisc";
const ITEMS = [
  { tier: "cipher", name: "BnbCipherPadlock", desc: "Cipher Padlock", art: ART_CIPHER },
  { tier: "role", name: "BnbRoleLatch", desc: "Role Latch", art: ART_ROLE },
  { tier: "chrono", name: "BnbChronoPadlock", desc: "Chrono Padlock", art: ART_CHRONO },
  { tier: "sole", name: "BnbSolePadlock", desc: "Sole-Key Padlock", art: ART_SOLE },
  { tier: "vault", name: "BnbSovereignVault", desc: "Sovereign Vault", art: ART_SOLE },
];
const LI = { plSent: 0, plSendFailed: 0, plGot: 0, prevHooked: false, prevDrew: 0, imgHooked: false, imgAsked: 0, imgLast: "", domHooked: false, domFixed: 0, mo: null, done: false, why: "", ok: {}, seeded: 0, panelOn: false, shown: 0, msg: "", msgAt: 0, hooked: false, wipeNoted: new Set() };
const ours = (n) => ITEMS.some((x) => x.name === n);
const reg = (n) => typeof W.AssetGet === "function" && !!W.AssetGet(FAM, GROUP, n);

function lockItemsInit() {
  if (S.lockItemsOn === false) { LI.why = "switched off (/pm item locks on)"; return; }   // the emergency switch: no padlock items, hooks, pictures or lock lists at all
  try {
    for (const it of ITEMS) EXTRA_ART[it.name] = it.art;   // the image hook hands the game our picture for it
    if (typeof W.AssetGet !== "function" || typeof W.AssetGroupGet !== "function") { LI.why = "the game's asset functions aren't there"; return; }
    const G = W.AssetGroupGet(FAM, GROUP);
    if (!G) { LI.why = "there's no " + GROUP + " group"; return; }
    if (typeof W.AssetAdd !== "function") { LI.why = "this game version has no AssetAdd"; return; }
    for (const it of ITEMS) {
      if (!reg(it.name)) {
        try { W.AssetAdd(G, { Name: it.name, Value: -1, Random: false, Difficulty: 0, Time: 5, RemoveTime: 5, IsLock: true, Wear: false }, W.AssetFemale3DCGExtended || {}); } catch (e) { warn("lock item:", e); }
        const a = reg(it.name) ? W.AssetGet(FAM, GROUP, it.name) : null;
        if (a) a.Description = it.desc;
      }
      LI.ok[it.name] = reg(it.name);
    }
    seedPictures();
    watchImages();
    if (!LI.prevHooked) LI.prevHooked = !!hook("DrawAssetPreview", 5, (args, next) => { const r = next(args); try { previewOverlay(args); } catch (e) { /* drawing only */ } return r; });
    if (!LI.imgHooked) LI.imgHooked = !!hook("DrawGetImage", 5, (args, next) => { const a = artFor(args[0]); if (a) { LI.imgAsked++; LI.imgLast = String(args[0]).slice(-70); if (a.ready) return a.img; } return next(args); });
    if (!LI.panelOn) { LI.panelOn = true; setInterval(() => { try { plockTick(); } catch (e) { warn("plock:", e); } }, 2000);
    setInterval(() => { try { lockScreenTick(); } catch (e) { warn("lock screen:", e); } }, 600); }
    // "Inspect the lock" (the padlock with the magnifier in the item menu) asks the game to extend the item: our locks get our own screen instead of the game's blank one
    if (!LI.hooked) { LI.hooked = !!hook("DialogExtendItem", 5, (args, next) => { const f = lockFrom(args[0], args[1]); if (f && f.lock) { try { openLockScreen(f); return; } catch (e) { warn("lock screen:", e); } } return next(args); }); }
    LI.done = true; lockItemsSync();
  } catch (e) { warn("lock items:", e); LI.why = String((e && e.message) || e); }
}
// Put our icons straight into the game's picture cache, under the address the game asks for, so the menu shows them even if the game never goes
// through the image hook (29-items.js). Harmless when the cache isn't there.
// the game's own picture loader (DrawGetImage) is asked for "Assets/Female3DCG/ItemMisc/Preview/<name>.png": answer it with our picture, already loaded
const ART = new Map();
function artFor(src) {
  if (typeof src !== "string" || src.indexOf("Bnb") < 0) return null;
  const m = /(?:^|\/)Preview\/(Bnb[A-Za-z0-9]+)\.png(?:\?.*)?$/.exec(src); if (!m) return null;
  const it = ITEMS.find((x) => x.name === m[1]); if (!it) return null;
  let a = ART.get(it.name);
  if (!a) { const img = new W.Image(); a = { img, ready: false }; img.onload = () => { a.ready = img.naturalWidth > 0; }; img.src = it.art; ART.set(it.name, a); }
  return a;
}
// Some game and extension menus use real <img> tags instead of DrawGetImage. Watch only for
// BnB Playmates preview paths, then replace those broken server paths with our local icon data.
const IMG_SEL = 'img[src*="/Preview/Bnb"]';
function fixImg(img) {
  try {
    const src = img.getAttribute("src") || "";
    if (!src || src.slice(0, 5) === "data:" || src.slice(0, 5) === "blob:") return;
    const m = /(?:^|\/)Preview\/(Bnb[A-Za-z0-9]+)\.png(?:\?.*)?$/.exec(src);
    const it = m && ITEMS.find((x) => x.name === m[1]);
    if (it) { img.setAttribute("src", it.art); LI.domFixed++; }
  } catch (e) { /* leave unrelated menu content alone */ }
}
function watchImages() {
  const doc = W.document, MO = W.MutationObserver;
  if (!doc || !doc.documentElement || !MO || LI.mo) return;
  const scan = (node) => {
    if (!node || node.nodeType !== 1) return;
    if (node.tagName === "IMG") fixImg(node);
    if (node.querySelectorAll) for (const img of node.querySelectorAll(IMG_SEL)) fixImg(img);
  };
  try {
    LI.mo = new MO((records) => {
      for (const record of records) {
        if (record.type === "attributes") scan(record.target);
        else for (const node of record.addedNodes) scan(node);
      }
    });
    LI.mo.observe(doc.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ["src"] });
    LI.domHooked = true;
    scan(doc.documentElement);
  } catch (e) { LI.mo = null; }
}
// Fallback for the item menu: if the game never asked its picture loader for our pictures (so the square above stays empty), draw our picture into the
// preview square ourselves, on top of what the game drew. It only does this while the game hasn't asked for any of our pictures.
function previewOverlay(args) {
  if (LI.imgAsked > 0) return;
  const A = args[2], it = A && ITEMS.find((x) => x.name === A.Name); if (!it || typeof W.DrawImageResize !== "function") return;
  const o = args[3] || {}, w = Number(o.Width) || 225, h = Number(o.Height) || 275, side = Math.min(w - 4, h - (o.Description === false ? 4 : 54));
  W.DrawImageResize(it.art, args[0] + 2 + (w - 4 - side) / 2, args[1] + 2, side, side); LI.prevDrew++;
}
function seedPictures() {
  const cache = W.DrawCacheImage; if (!cache || typeof cache.set !== "function") return;
  for (const it of ITEMS) {
    try { const img = new W.Image(); img.src = it.art; for (const k of ["Assets/Female3DCG/" + GROUP + "/Preview/" + it.name + ".png"]) { cache.set(k, img); LI.seeded++; } } catch (e) { warn("seed:", e); }
  }
}
// the lock items in your item menu follow how many locks you own (local only, like the milker; your saved account inventory is left alone)
function lockItemsSync() {
  const C = P(); if (!LI.done || !C || typeof W.InventoryAdd !== "function" || !Array.isArray(C.Inventory)) return;
  for (const it of ITEMS) {
    if (!LI.ok[it.name]) continue;
    const has = C.Inventory.some((i) => i && i.Name === it.name && i.Group === GROUP), want = have(it.tier) > 0;
    try {
      if (want && !has) W.InventoryAdd(C, it.name, GROUP, false);
      else if (!want && has) C.Inventory = C.Inventory.filter((i) => !(i && i.Name === it.name && i.Group === GROUP));
    } catch (e) { warn("lock item menu:", e); }
  }
}
// the game padlock that goes on for a tier: its own item if it's registered, else null
const lockItemFor = (tierId) => { const it = ITEMS.find((x) => x.tier === tierId); return it && LI.ok[it.name] && reg(it.name) ? it.name : null; };
const lockItemsStatus = () => (LI.done ? ITEMS.filter((x) => LI.ok[x.name]).length + " lock items registered, " + LI.seeded + " pictures seeded, the game asked for our pictures " + LI.imgAsked + " time(s)" + (LI.imgLast ? " (last: " + LI.imgLast + ")" : "") + ", " + (LI.imgHooked ? "loader hooked" : "loader NOT hooked") + ", " + (LI.prevHooked ? "preview hooked, drew our picture " + LI.prevDrew + " times" : "preview NOT hooked") + ", DOM icon observer " + (LI.domHooked ? "on (" + LI.domFixed + " fixed)" : "unavailable") + ", cache, lock panel shown " + LI.shown + " time(s), " + PL.size + " wearer sync(s), " + PR.size + " remote-placement sync(s), lock messages sent " + LI.plSent + " / received " + LI.plGot + (LI.plSendFailed ? " (" + LI.plSendFailed + " failed send attempt(s))" : "") : "lock items not available: " + (LI.why || "not started"));
export { LI, ITEMS, ours, getS, pkey, who, left, saveFor, unlockNow, focusNow, lockFrom, plnoMsg, plalertMsg, plsetMsg, plopenMsg, plockMsg, plockSend, plockPeer, lockItemsSafeword, lockItemsInit, lockItemsSync, lockItemFor, lockItemsStatus };


// ── settings, who may open it, and opening it (0.33) ──
// The lock screen itself is in 42-lock-screen.js. It opens from the game's own "Inspect the lock" button (the padlock with the magnifier): that button asks the
// game to extend the item (DialogExtendItem), and we answer it with our screen instead of the game's blank one. Settings live with the wearer (ST.plocks) and are
// sent to the room (without the code) so everyone sees the same note; the wearer's own game does every unlocking, so it never depends on another player's game
// accepting a change to someone else's item. A lock only has the options of its tier (tierHas): the Role Latch has roles, member numbers and a note; the Cipher
// Padlock has member numbers, a code, a penalty for wrong tries and a note. The safeword frees you from every Playmates lock (lockItemsSafeword).
const ROLEKEYS = ["", "anyone", "friend", "whitelist", "family", "lover", "owner"], PENS = [0, 5, 15, 30, 60];
const HRS = [[0, "No timer"], [1, "1 hour"], [2, "2 hours"], [4, "4 hours"], [8, "8 hours"], [12, "12 hours"], [24, "1 day"], [48, "2 days"], [168, "7 days"]];
const pkey = (mn, g) => mn + ":" + g;
const tierOfName = (n) => (ITEMS.find((x) => x.name === n) || {}).tier || "";
const hashOk = (v) => /^[a-z0-9]{1,16}$/.test(String(v));
function cleanS(x) {
  x = x && typeof x === "object" ? x : {};
  const e = Number(x.end) || 0, c = x.code && typeof x.code === "object" && hashOk(x.code.salt) && hashOk(x.code.h) ? { salt: String(x.code.salt), h: String(x.code.h), type: x.code.type === "pw" ? "pw" : "pin" } : null;
  const nums = (Array.isArray(x.nums) ? x.nums : []).map(Number).filter((n) => Number.isInteger(n) && n > 0 && n < 1e9).filter((n, i, a) => a.indexOf(n) === i).slice(0, 10);
  const rm = ROLEKEYS.includes(x.roleMin) ? x.roleMin : x.open === "anyone" ? "anyone" : "";   // 0.32 locks said open: "anyone"
  return { may: Array.isArray(x.may) ? x.may.map(Number).filter((n) => n > 0).slice(0, 40) : null, note: String(x.note || "").slice(0, 140), end: e > 0 && e < now() + 31 * 86400000 ? e : 0, hide: !!x.hide, hideSettings: !!x.hideSettings, roleMin: rm, nums,
    code: c, hasCode: !!c || x.hasCode === true, ctype: c ? c.type : x.ctype === "pw" ? "pw" : x.ctype === "pin" ? "pin" : "", pen: PENS.includes(Number(x.pen)) ? Number(x.pen) : 0,
    guard: !!x.guard, guardName: ours(x.guardName) ? x.guardName : "", guardBy: Math.max(0, Number(x.guardBy) || 0), guardAsset: String(x.guardAsset || "").slice(0, 60),
    guardColor: [].concat(x.guardColor || []).slice(0, 12).map((v) => String(v).slice(0, 20)), lockName: ours(x.lockName) ? x.lockName : "",
    tamperPenalty: PENS.includes(Number(x.tamperPenalty)) ? Number(x.tamperPenalty) : 0, tamperAlert: x.tamperAlert !== false,
    setupAt: Math.max(0, Number(x.setupAt) || 0), log: (Array.isArray(x.log) ? x.log : []).slice(-20).map((e) => ({ t: Number(e.t) || 0, s: String(e.s || "").slice(0, 100) })) };
}
function logLock(s, text) { s.log = (s.log || []).concat({ t: now(), s: String(text).slice(0, 100) }).slice(-20); }
const pubS = (s) => { const o = Object.assign({}, s); delete o.code; return o; };   // what the room sees: never the code's hash
const PLS = new Map();   // "wearer:group" -> settings seen (mine are in ST.plocks too)
// 0.34: the padlock settings' tamper seal. ST.plseal["wearer:group"] = { snap }; the snap covers the settings that
// matter for tamper detection. Resealed whenever the settings change legitimately; plockTick notices when they're gone
// while the lock is still worn (the saved data was wiped).
const plSnap = (s) => ({ end: s.end || 0, guard: !!s.guard, guardName: s.guardName || "", guardBy: s.guardBy || 0, hasCode: !!s.hasCode, code: s.code ? { salt: s.code.salt, h: s.code.h } : null, pen: s.pen || 0, tamperPenalty: s.tamperPenalty || 0, tamperAlert: s.tamperAlert !== false, roleMin: s.roleMin || "", nums: (s.nums || []).slice() });
const plSeal = (k, s) => { if (ST.plseal && s) ST.plseal[k] = { snap: plSnap(s) }; };
const plUnseal = (k) => { if (ST.plseal) delete ST.plseal[k]; };
// a worn item that is the Key app's lock craft (Craft.Name carries the marker). Its guard lives in 31-chastity.js
// (ST.kseal + the kLost/kRestore probe), so the padlock wipe check here must leave it alone.
const isKeyCraft = (it) => !!(it && it.Craft && String(it.Craft.Name || "").indexOf("Playmates lock") >= 0);
// on my own locks the full settings (with the code's hash) are in ST.plocks; for everyone else's, what the room was told (never the code)
const getS = (mn, g) => { const k = pkey(mn, g), mine = P() && P().MemberNumber === mn; return cleanS((mine && ST.plocks && ST.plocks[k]) || PLS.get(k) || (ST.plocks && ST.plocks[k]) || null); };
const mineC = (C) => C === P() || C.ID === 0;
// Every Playmates lock on me gets a saved record the moment it's first seen, whoever placed it: the guard is on and the Vault's setup window starts counting.
// A keyholder can switch the guard off on the lock screen. The Key app's locks look after themselves (31-chastity.js).
function adopt(C, it) {
  if (isKeyCraft(it)) return;
  const g = it.Asset.Group.Name, k = pkey(C.MemberNumber, g), name = it.Property.LockedBy, old = ST.plocks[k];
  if (old && (old.lockName === name || old.guard)) return;
  if (old && !old.lockName) { old.lockName = name; save(); return; }   // saved before locks were recorded: keep what was chosen
  const by = Number(it.Property.LockMemberNumber) || 0;
  const n = cleanS(Object.assign({}, old ? {} : PLS.get(k), { lockName: name, guard: true, guardName: name, guardBy: by || Number(C.MemberNumber), guardAsset: it.Asset.Name, guardColor: it.Color, setupAt: now() }));
  ST.plocks[k] = Object.assign({ by }, n); plSeal(k, n); PLS.set(k, pubS(n)); save();
}
// the lock in play: `a` and `b` are what the game passes when you press "Inspect the lock" (the lock item and the item it's on, in either order)
function lockFrom(a, b) {
  const C = W.CurrentCharacter; if (!C) return null;
  let src = [b, a].find((x) => x && x.Property && ours(x.Property.LockedBy)) || null;
  if (!src && [a, b].some((x) => x && x.Asset && ours(x.Asset.Name)) && C.FocusGroup && typeof W.InventoryGet === "function") {
    const it = W.InventoryGet(C, C.FocusGroup.Name); if (it && it.Property && ours(it.Property.LockedBy)) src = it;
  }
  if (!src) return null;
  const g = (src.Asset && src.Asset.Group && src.Asset.Group.Name) || (C.FocusGroup && C.FocusGroup.Name) || "";
  return { C, it: src, g, lock: ITEMS.find((x) => x.name === src.Property.LockedBy), mn: mineC(C) ? (P() && P().MemberNumber) : C.MemberNumber };
}
// fallback: the game's own screen for the item is up and it's one of our locks (the button didn't go through our hook)
const focusNow = () => lockFrom(W.DialogFocusItem, W.DialogFocusSourceItem);
function who(f) {
  const placer = Number(f.it.Property.LockMemberNumber) || 0, self = mineC(f.C), me0 = P() && P().MemberNumber, s = getS(f.mn, f.g), tier = f.lock.tier;
  const viaKey = !self && klockHeld(f.C.MemberNumber);   // a lock from the Key app: its keyholder opens it through the Key app, so both sides stay in step
  const isPlacer = !!placer && placer === me0, listed = !self && tierHas(tier, "holders") && s.nums.includes(me0);
  // Keyholders are whoever the settings name. The wearer only manages a self-lock during the Vault's setup window,
  // or (other tiers) while no keyholder has been named.
  const setupLeft = self && isPlacer && tierHas(tier, "setup") ? Math.max(0, (s.setupAt || now()) + SETUP_MS - now()) : 0;
  const solo = self && isPlacer && !tierHas(tier, "setup") && !s.nums.length && !s.roleMin;
  const owns = !self && Number(f.C.Ownership && f.C.Ownership.MemberNumber) === me0;
  const holder = !self && (isPlacer || listed || ((tierHas(tier, "sole") || tierHas(tier, "setup")) && owns) || (s.may || []).includes(me0));
  const manage = holder || solo || setupLeft > 0;
  // s.may is the wearer's own list of who qualifies; without it (older wearer) a role lock still offers "Ask"
  const byRole = !self && !holder && !s.may && (tierHas(tier, "sole") || (tierHas(tier, "roles") && !!s.roleMin));
  return { placer, self, me0, viaKey, isPlacer, s, tier, listed, byRole, manage, setupLeft, canManageTimer: manage, canManageProtection: manage, key: manage || viaKey, byCode: tierHas(tier, "code") && s.hasCode };
}
const left = (ms) => { const m = Math.ceil(ms / 60000); return m >= 1440 ? Math.floor(m / 1440) + "d " + Math.floor((m % 1440) / 60) + "h" : m >= 60 ? Math.floor(m / 60) + "h " + (m % 60) + "m" : m + " min"; };
const say = (t) => { LI.msg = t; LI.msgAt = now(); local(t); };
const refusal = (r) => r.why === "wait" ? "Too many wrong tries: wait " + r.wait + " min." : r.why === "code" ? "Wrong code." + (r.wait ? " You can't try again for " + r.wait + " min." : "")
  : r.why === "need" ? "This lock needs its code." : "You don't hold the key to this lock.";
function codeProblem(type, c) { return type === "pw" ? (c.length >= 6 && c.length <= 32 ? "" : "A password is 6 to 32 characters.") : (/^\d{6}$/.test(c) ? "" : "A PIN is exactly 6 digits."); }

// the wearer's game decides who may open: the one who placed it, a listed member number, someone close enough (by role), or the right code
const LOCKED_OUT = new Map();   // "group:opener" -> until
function mayOpen(it, s, tier, from, code, g) {
  if (holds(it, s, tier, from)) return { ok: true };
  if (tierHas(tier, "code") && s.code && code) {
    const k = g + ":" + from, until = LOCKED_OUT.get(k) || 0;
    if (now() < until) return { ok: false, why: "wait", wait: Math.ceil((until - now()) / 60000) };
    if (cyrb(s.code.salt + ":" + code) === s.code.h) { LOCKED_OUT.delete(k); return { ok: true }; }
    if (s.pen) {
      LOCKED_OUT.set(k, now() + s.pen * 60000);
      if (tierHas(tier, "timer") && s.end) {
        s.end += s.pen * 60000;
        const key = pkey(P().MemberNumber, g), current = Object.assign({}, ST.plocks[key] || {}, s);
        if (tierHas(tier, "log")) logLock(current, "Wrong code; penalty added");
        ST.plocks[key] = current; plSeal(key, current); PLS.set(key, pubS(current)); save(); plockSend(true);
      }
    }
    return { ok: false, why: "code", wait: s.pen };
  }
  return { ok: false, why: tierHas(tier, "code") && s.code ? "need" : "no" };
}
// decided on the wearer's game: does this player hold a key? Never the wearer.
function holds(it, s, tier, from) {
  if (!from || (P() && from === P().MemberNumber)) return false;
  return Number(it.Property.LockMemberNumber) === from || (tierHas(tier, "holders") && s.nums.includes(from)) ||
    ((tierHas(tier, "sole") || tierHas(tier, "setup")) && roleRankOf(from) >= ROLE_RANK.owner) ||
    (tierHas(tier, "roles") && !!s.roleMin && (s.roleMin === "anyone" || roleRankOf(from) >= ROLE_RANK[s.roleMin]));
}
// the placer saves settings. `d` is the screen's draft; only the options of the tier are used. Returns "" or what was wrong.
function saveFor(f, d) {
  const w0 = who(f); if (!w0.manage) return "You don't have permission to change these settings.";
  const w = Object.assign({}, w0, { isPlacer: true });   // every keyholder has the same controls
  const t = w.tier, prev = w.s, k = pkey(f.mn, f.g), pub = {};
  if (w.isPlacer && tierHas(t, "note")) pub.note = String(d.note || "").slice(0, 140);
  if (w.isPlacer && tierHas(t, "roles")) pub.roleMin = ROLEKEYS.includes(d.roleMin) ? d.roleMin : "";
  if (tierHas(t, "guard") && w.isPlacer) pub.guard = !!d.guard;
  if (tierHas(t, "punish") && w.canManageProtection) { pub.tamperPenalty = tierHas(t, "timer") && PENS.includes(Number(d.tamperPenalty)) ? Number(d.tamperPenalty) : 0; pub.tamperAlert = !!d.tamperAlert; }
  if (tierHas(t, "guard") && w.isPlacer && d.guard) {
    pub.guardName = f.it.Property.LockedBy; pub.guardBy = Number(f.it.Property.LockMemberNumber) || 0;
    pub.guardAsset = String(f.it.Asset && f.it.Asset.Name || "").slice(0, 60);
  } else if (w.isPlacer && !d.guard) { pub.guardName = ""; pub.guardBy = 0; pub.guardAsset = ""; }
  if (tierHas(t, "setup") && w.self && prev.setupAt && now() >= prev.setupAt + SETUP_MS) return "The 2-minute setup window has ended.";
  const nums = String(d.nums || "").split(/[^0-9]+/).filter(Boolean).map(Number);
  pub.nums = w.isPlacer && tierHas(t, "holders") ? nums : prev.nums;
  pub.end = tierHas(t, "timer") && d.hrs !== null && d.hrs !== undefined && (w.isPlacer || w.canManageTimer) ? (Number(d.hrs) ? now() + Number(d.hrs) * 3600000 : 0) : prev.end;
  pub.hide = tierHas(t, "retime") && (w.isPlacer || w.canManageTimer) ? !!d.hide : prev.hide;
  pub.hideSettings = w.isPlacer && tierHas(t, "hidden") ? !!d.hideSettings : prev.hideSettings;
  let code, clear = false;
  if (w.isPlacer && tierHas(t, "code")) {
    pub.pen = PENS.includes(Number(d.pen)) ? Number(d.pen) : 0;
    if (d.clearCode) { clear = true; delete ST.plcodes[k]; }
    else if (d.newCode) {
      const bad = codeProblem(d.ctype, String(d.newCode)); if (bad) return bad;
      const salt = Math.random().toString(36).slice(2, 10); code = { salt, h: cyrb(salt + ":" + d.newCode), type: d.ctype === "pw" ? "pw" : "pin" }; ST.plcodes[k] = String(d.newCode);
    }
  }
  if (w.self) {   // on myself: keep it here and tell the room
    const cur = Object.assign({}, ST.plocks[k] || {}), n = cleanS(Object.assign({}, cur, pub, { code: clear ? null : code || cur.code || null }));
    if (tierHas(t, "setup") && !n.setupAt) n.setupAt = now();
    if (tierHas(t, "log") && (w.isPlacer || w.canManageProtection)) logLock(n, "Settings updated");
    ST.plocks[k] = Object.assign({ by: w.placer }, n); plSeal(k, n); PLS.set(k, pubS(n)); save(); plockSend(true);
  } else {
    const n = cleanS(Object.assign({}, prev, pub, { hasCode: clear ? false : !!code || prev.hasCode, ctype: code ? code.type : prev.ctype }));
    if (tierHas(t, "log") && (w.isPlacer || w.canManageProtection)) logLock(n, "Settings updated");
    PLS.set(k, n);
    save(); send("plset", { mn: f.mn, g: f.g, s: pub, code: code || null, clearCode: clear }, f.C.MemberNumber);
  }
  say("🔒 Saved the settings on the " + f.lock.desc + ".");
  return "";
}
function unlockSelf(g, byName) {
  const C = P(); if (!C || !Array.isArray(C.Appearance) || typeof W.InventoryUnlock !== "function") return false;
  const it = C.Appearance.find((i) => i && i.Asset && i.Asset.Group && i.Asset.Group.Name === g && i.Property && ours(i.Property.LockedBy)); if (!it) return false;
  const nm = ITEMS.find((x) => x.name === it.Property.LockedBy);
  try {
    W.InventoryUnlock(C, it); delete ST.plocks[pkey(C.MemberNumber, g)]; plUnseal(pkey(C.MemberNumber, g)); delete ST.plcodes[pkey(C.MemberNumber, g)]; PLS.delete(pkey(C.MemberNumber, g)); save();
    RELEASED.set(g, now());
    for (const e of [...PL.values(), ...PR.values()]) if (!e.mn || e.mn === C.MemberNumber) { e.l = e.l.filter((x) => x.g !== g); e.applied.delete(g); }
    if (typeof W.CharacterRefresh === "function") W.CharacterRefresh(C, true, false);
    if (typeof W.ChatRoomCharacterUpdate === "function" && inRoom()) W.ChatRoomCharacterUpdate(C);
    plockSend(true); local("🔓 " + (byName ? byName + " opened" : "Opened") + " your " + (nm ? nm.desc : "lock") + "."); return true;
  } catch (e) { warn("unlock self:", e); return false; }
}
function unlockNow(f, code) {
  const w = who(f);
  if (w.viaKey) { klockGiveKey(f.C.MemberNumber); say("🔑 You gave " + (f.C.Name || "them") + " the key. It opens when their game answers."); return; }
  if (w.self) {
    if (w.key) { if (!unlockSelf(f.g, "")) say("Couldn't open it."); return; }
    if (w.isPlacer) { say("You're locked out. A keyholder can open it, and /pm safeword always frees you."); return; }
    const r = mayOpen(f.it, w.s, w.tier, w.me0, String(code || ""), f.g);
    if (r.ok) { if (!unlockSelf(f.g, "")) say("Couldn't open it."); } else say(refusal(r));
    return;
  }
  send("plopen", { g: f.g, code: String(code || "").slice(0, 32) }, f.C.MemberNumber);
  say("🔓 Asked " + (f.C.Name || "them") + "'s game to open the " + f.lock.desc + ".");
}

// ── seeing the lock on someone else ──
// The game doesn't always carry an item's lock to a player's screen for a lock it doesn't know, so Playmates tells the room itself: when a Playmates lock is
// on you, a "plock" message lists them (group, lock, who placed it), sent when it changes, once a minute, and when someone joins. Placers also announce
// locks they put on another player, so the wearer sees the lock even if Bondage Club doesn't copy its custom lock property to their client.
const PL = new Map(), PR = new Map(), RELEASED = new Map(), PLOCK_TTL = 5 * 60000;
let mySig = "", myAt = 0, lastAnnounce = 0;
const myRemote = new Set();
function locksOn(C) {
  const out = []; if (!C || !Array.isArray(C.Appearance)) return out;
  for (const it of C.Appearance) if (it && it.Property && ours(it.Property.LockedBy) && it.Asset && it.Asset.Group) {
    const s = getS(C.MemberNumber, it.Asset.Group.Name);
    if (C === P()) s.may = (W.ChatRoomCharacter || []).map((c) => Number(c && c.MemberNumber)).filter((n) => holds(it, s, tierOfName(it.Property.LockedBy), n)).slice(0, 40);
    out.push({ g: it.Asset.Group.Name, n: it.Property.LockedBy, by: Number(it.Property.LockMemberNumber) || 0, s: pubS(s) });
  }
  return out.slice(0, 12);
}
function myLocks() {
  return locksOn(P());
}
function plockSend(force) {
  if (!LI.panelOn) return;   // switched off, or the items never started
  if (!inRoom()) return;
  const me0 = P() && Number(P().MemberNumber), remote = [], active = new Set(); let roomLockCount = 0;
  for (const C of (W.ChatRoomCharacter || [])) {
    const mn = Number(C && C.MemberNumber); if (!mn || mn === me0) continue;
    // Relay every visible Playmates lock; room copies can omit or misreport placer metadata.
    const l = locksOn(C).slice(0, Math.max(0, 12 - roomLockCount));
    if (l.length) { remote.push({ mn, l }); active.add(mn); roomLockCount += l.length; }
  }
  // Send an empty state once when a lock we placed on another player disappears.
  for (const mn of myRemote) if (!active.has(mn)) remote.push({ mn, l: [] });
  const l = myLocks(), payload = { l, r: remote }, sig = JSON.stringify(payload);
  if (!force && sig === mySig && now() - myAt < 60000) return;
  if (!l.length && !remote.length && !mySig && !force) return;
  // Only remember a state after ServerSend accepted it. If sending throws, the next tick retries
  // the changed signature instead of believing the other players already received it.
  if (send("plock", payload)) { mySig = sig; myAt = now(); LI.plSent++; myRemote.clear(); for (const mn of active) myRemote.add(mn); }
  else LI.plSendFailed++;
}
// 0.34.28: someone new appeared or asked us something (their hello): re-announce our lock lists to the room right
// away, so a player who joins mid-scene sees the locks at once instead of waiting out the 60-second signature
// window. At most one forced announce per 3 seconds, whatever number of hellos arrive.
function plockPeer() {
  if (!LI.panelOn || !inRoom()) return;
  const t = now(); if (t - lastAnnounce < 3000) return;
  lastAnnounce = t;
  plockSend(true);
}
function plockMsg(m, from) {
  if (!LI.panelOn) return;
  LI.plGot++;
  const valid = (list) => (Array.isArray(list) ? list : []).slice(0, 12).filter((x) => x && typeof x.g === "string" && /^Item[A-Za-z]{2,40}$/.test(x.g) && ours(x.n)).map((x) => ({ g: x.g, n: x.n, by: Number(x.by) || 0, s: cleanS(x.s) }));
  const l = valid(m.l);
  const old = PL.get(from);
  if (old) for (const x of old.l) if (!l.some((y) => y.g === x.g)) PLS.delete(pkey(from, x.g));
  for (const x of l) PLS.set(pkey(from, x.g), x.s);
  PL.set(from, { l, at: now(), applied: old ? old.applied : new Map() });
  applyPl(from);
  for (const state of (Array.isArray(m.r) ? m.r : []).slice(0, 12)) {
    const mn = Number(state && state.mn); if (!mn || mn === from || !Array.isArray(state.l)) continue;
    const remoteOld = PR.get(from + ":" + mn), remoteLocks = valid(state.l);
    if (!remoteLocks.length && !(remoteOld && remoteOld.l.length)) continue;
    const mine = mn === Number(P() && P().MemberNumber), told = (g) => !!PL.get(mn) && PL.get(mn).l.some((y) => y.g === g);
    if (!mine && remoteOld) for (const x of remoteOld.l) if (!told(x.g) && !remoteLocks.some((y) => y.g === x.g)) PLS.delete(pkey(mn, x.g));
    if (!mine) for (const x of remoteLocks) if (!told(x.g)) PLS.set(pkey(mn, x.g), x.s);
    const key = from + ":" + mn, entry = { mn, from, l: remoteLocks, at: now(), applied: remoteOld ? remoteOld.applied : new Map() };
    PR.set(key, entry); applyPlState(mn, entry);
  }
}
function plockSnapshot(it) {
  const p = it.Property, own = (k) => Object.prototype.hasOwnProperty.call(p, k);
  return { item: it, hadProperty: !!p, hadLockedBy: !!p && own("LockedBy"), lockedBy: p && p.LockedBy,
    hadMember: !!p && own("LockMemberNumber"), member: p && p.LockMemberNumber,
    hadLockEffect: !!(p && Array.isArray(p.Effect) && p.Effect.includes("Lock")), appliedName: "", appliedBy: 0 };
}
function restorePlock(s) {
  const p = s.item && s.item.Property;
  if (!p || p.LockedBy !== s.appliedName || (Number(p.LockMemberNumber) || 0) !== s.appliedBy) return false;
  if (s.hadLockedBy) p.LockedBy = s.lockedBy; else delete p.LockedBy;
  if (s.hadMember) p.LockMemberNumber = s.member; else delete p.LockMemberNumber;
  if (!s.hadLockEffect && Array.isArray(p.Effect)) {
    const i = p.Effect.indexOf("Lock"); if (i >= 0) p.Effect.splice(i, 1);
    if (!p.Effect.length && !(s.hadProperty && Object.prototype.hasOwnProperty.call(p, "Effect"))) delete p.Effect;
  }
  if (!s.hadProperty && Object.keys(p).length === 0) delete s.item.Property;
  return true;
}
function applyPlState(mn, e) {
  const C = charOf(mn); if (!e || !C || !Array.isArray(C.Appearance) || typeof W.InventoryGet !== "function") return;
  let ch = false;
  for (const x of e.l) {
    // on myself only the placer's own announcement counts, and not one that was already on the way when the lock was opened
    if (C === P() && (e.from !== x.by || now() - (RELEASED.get(x.g) || 0) < 15000)) continue;
    const it = W.InventoryGet(C, x.g);
    if (!it) continue;
    let s = e.applied.get(x.g);
    // If the game already supplied the exact lock, it owns that state; don't remove it when
    // the room-side shadow expires. Otherwise remember the prior lock/effects so we can restore them.
    if (!s && it.Property && it.Property.LockedBy === x.n && Array.isArray(it.Property.Effect) && it.Property.Effect.includes("Lock")) continue;
    if (!s || s.item !== it) { s = plockSnapshot(it); e.applied.set(x.g, s); }
    const p = it.Property || (it.Property = {});
    if (p.LockedBy !== x.n || (Number(p.LockMemberNumber) || 0) !== x.by || !Array.isArray(p.Effect) || !p.Effect.includes("Lock")) ch = true;
    p.LockedBy = x.n; p.LockMemberNumber = x.by;
    if (!Array.isArray(p.Effect)) p.Effect = [];
    if (!p.Effect.includes("Lock")) p.Effect.push("Lock");
    s.appliedName = x.n; s.appliedBy = x.by;
  }
  for (const [g, s] of [...e.applied]) {
    if (e.l.some((x) => x.g === g)) continue;
    e.applied.delete(g);
    if (C !== P() && restorePlock(s)) ch = true;   // my own lock only comes off through unlocking it
  }
  if (ch) {
    if (typeof W.CharacterRefresh === "function") { try { W.CharacterRefresh(C, false, false); } catch (x) { warn("plock refresh:", x); } }
    // When this copy is the wearer, publish the applied lock property back to the room so the
    // game server and every non-Playmates client receive the same worn-item state.
    if (C === P() && inRoom() && typeof W.ChatRoomCharacterUpdate === "function") {
      try { W.ChatRoomCharacterUpdate(C); } catch (x) { warn("plock room update:", x); }
    }
  }
}
function applyPl(mn) { applyPlState(mn, PL.get(mn)); }
// the placer changes settings on someone else's lock: the wearer's game checks it really is the placer, keeps them and tells the room
function plsetMsg(m, from) {
  const C = P(), g = String(m.g || ""); if (!C || !Array.isArray(C.Appearance) || !/^Item[A-Za-z]{2,40}$/.test(g)) return;
  const it = C.Appearance.find((i) => i && i.Asset && i.Asset.Group && i.Asset.Group.Name === g && i.Property && ours(i.Property.LockedBy));
  if (!it) return;
  adopt(C, it);
  const k = pkey(C.MemberNumber, g), cur = getS(C.MemberNumber, g), t = tierOfName(it.Property.LockedBy), raw = m.s && typeof m.s === "object" ? m.s : {}, pub = cleanS(raw);
  const placer = Number(it.Property.LockMemberNumber) || 0;
  if (!holds(it, cur, t, from)) return;
  const n0 = Object.assign({}, cur);   // copy only what was sent, so the history and setup time survive
  for (const key of ["note", "roleMin", "nums", "pen", "guard", "guardName", "guardBy", "guardAsset", "tamperPenalty", "tamperAlert", "end", "hide", "hideSettings"]) if (key in raw) n0[key] = pub[key];
  if (tierHas(t, "code") && (m.clearCode || m.code)) { n0.code = m.clearCode ? null : m.code; n0.hasCode = !m.clearCode; delete ST.plcodes[k]; }
  const n = cleanS(n0);
  if (tierHas(t, "log")) logLock(n, "Settings updated by " + nameOf(from));
  ST.plocks[k] = Object.assign({ by: placer }, n); plSeal(k, n); PLS.set(k, pubS(n)); save(); plockSend(true);
  local("🔒 " + nameOf(from) + " changed the settings on your lock.");
}
// someone asks for the lock to be opened: the wearer's game decides
// 0.34 refusal audit: when the wearer refuses an unlock attempt on a log tier, write it onto the wearer's own saved
// settings (the object in ST.plocks, so the entry persists). No saved settings (wiped) -> nothing to write to.
function refuseLog(C, g, tier, from, why) {
  if (!tierHas(tier, "log")) return;
  const s = ST.plocks && ST.plocks[pkey(C.MemberNumber, g)];
  if (s && s && typeof s === "object") { logLock(s, "Refused " + nameOf(from) + "'s attempt (" + why + ")"); save(); }
}
function plopenMsg(m, from) {
  const C = P(), g = String(m.g || ""); if (!C || !Array.isArray(C.Appearance)) return;
  const it = C.Appearance.find((i) => i && i.Asset && i.Asset.Group && i.Asset.Group.Name === g && i.Property && ours(i.Property.LockedBy)); if (!it) return;
  adopt(C, it);
  const tier = tierOfName(it.Property.LockedBy), placer = Number(it.Property.LockMemberNumber) || 0;
  if (tierHas(tier, "sole") && from === placer && roleRankOf(from) < ROLE_RANK.whitelist &&
      !(typeof W.confirm === "function" && W.confirm(nameOf(from) + " placed this Sole-Key lock and is asking to open it. Allow this request?"))) {
    refuseLog(C, g, tier, from, "no");
    send("plno", { g, why: "no" }, from); local("🔒 You refused " + nameOf(from) + "'s Sole-Key request."); return;
  }
  const r = mayOpen(it, getS(C.MemberNumber, g), tier, from, String(m.code || "").slice(0, 32), g);
  if (r.ok) unlockSelf(g, nameOf(from));
  else { refuseLog(C, g, tier, from, r.why); send("plno", { g, why: r.why, wait: r.wait || 0 }, from); local("🔒 " + nameOf(from) + " tried to open your lock and was refused."); }
}
// the wearer's game said no
function plnoMsg(m, from) { say("🔒 " + nameOf(from) + "'s lock: " + refusal({ why: String(m.why || "no"), wait: Math.min(1440, Number(m.wait) || 0) })); }
function plalertMsg(m, from) { local("🛡️ " + nameOf(from) + " reports tampering with a protected " + String(m.lock || "Playmates lock").slice(0, 40) + ". It was restored."); }
function guardTargets(C, s, placer) {
  const out = new Set([Number(placer), ...(s.nums || [])].filter((n) => n > 0 && n !== Number(C.MemberNumber)));
  for (const c of (W.ChatRoomCharacter || [])) {
    const n = Number(c && c.MemberNumber); if (!n || n === Number(C.MemberNumber)) continue;
    const role = roleRankOf(n);
    if ((s.roleMin && (s.roleMin === "anyone" || role >= ROLE_RANK[s.roleMin])) || (tierHas(tierOfName(s.guardName), "sole") && role >= ROLE_RANK.owner)) out.add(n);
  }
  return [...out].slice(0, 12);
}
function restoreGuardedLocks(C) {
  if (!C || C !== P() || !Array.isArray(C.Appearance) || typeof W.InventoryLock !== "function") return;
  let changed = false;
  for (const [key, raw] of Object.entries(ST.plocks || {})) {
    const cut = key.indexOf(":"), mn = Number(key.slice(0, cut)), g = key.slice(cut + 1);
    if (cut < 1 || mn !== Number(C.MemberNumber) || !/^Item[A-Za-z]{2,40}$/.test(g)) continue;
    const saved = raw && typeof raw === "object" ? raw : {}, s = cleanS(saved), name = s.guardName, by = s.guardBy || Number(saved.by) || 0;
    if (!s.guard || !ours(name)) continue;
    let it = C.Appearance.find((x) => x && x.Asset && x.Asset.Group && x.Asset.Group.Name === g);
    if (it && it.Property && it.Property.LockedBy === name && Number(it.Property.LockMemberNumber) === by && Array.isArray(it.Property.Effect) && it.Property.Effect.includes("Lock")) continue;
    try {
      // the locked item itself was taken off (or swapped for an unlocked one): put it back first
      if (s.guardAsset && (!it || it.Asset.Name !== s.guardAsset && !(it.Property && it.Property.LockedBy))) {
        if (typeof W.InventoryWear !== "function") continue;
        W.InventoryWear(C, s.guardAsset, g, s.guardColor.length > 1 ? s.guardColor : s.guardColor[0]);
        it = W.InventoryGet(C, g);
      }
      if (!it) continue;
      W.InventoryLock(C, it, name, by || Number(C.MemberNumber), false);
      const current = W.InventoryGet(C, g) || it;
      if (!current.Property || current.Property.LockedBy !== name) continue;
      const n = cleanS(Object.assign({}, saved, { guard: true, guardName: name, guardBy: by || Number(C.MemberNumber) }));
      if (tierHas(tierOfName(name), "timer") && n.tamperPenalty && n.end) n.end = Math.min(now() + 30 * 86400000, n.end + n.tamperPenalty * 60000);
      if (tierHas(tierOfName(name), "log")) logLock(n, "Removed without unlocking; lock restored");
      ST.plocks[key] = Object.assign({ by: n.guardBy }, n); plSeal(key, n); PLS.set(key, pubS(n)); save(); changed = true;
      const lock = ITEMS.find((x) => x.name === name);
      if (lock && tierHas(lock.tier, "punish") && n.tamperAlert) for (const target of guardTargets(C, n, n.guardBy)) send("plalert", { g, lock: lock.desc }, target);
      local("🛡️ A removed " + (lock ? lock.desc : "Playmates lock") + " was restored.");
    } catch (e) { warn("restore protected lock:", e); }
  }
  if (changed) {
    if (typeof W.CharacterRefresh === "function") { try { W.CharacterRefresh(C, true, false); } catch (e) { warn("refresh protected lock:", e); } }
    if (inRoom() && typeof W.ChatRoomCharacterUpdate === "function") { try { W.ChatRoomCharacterUpdate(C); } catch (e) { warn("publish protected lock:", e); } }
  }
}
function plockTick() {
  const C0 = P();   // my own timers
  if (C0 && Array.isArray(C0.Appearance)) for (const it of C0.Appearance) {
    if (!(it && it.Property && ours(it.Property.LockedBy) && it.Asset && it.Asset.Group)) continue;
    const k = pkey(C0.MemberNumber, it.Asset.Group.Name), tier = tierOfName(it.Property.LockedBy), g = it.Asset.Group.Name;
    // 0.34 wipe check (before anything reads the settings): the lock is worn but its saved settings are gone (both
    // ST.plocks[k] and ST.plseal[k] missing) — the saved data was wiped while it was on. The Key app's own craft
    // (isKeyCraft) is left to 31-chastity.js. Restore from PLS if the room still carries the settings; else one note.
    if (!isKeyCraft(it) && !ST.plocks[k] && !(ST.plseal && ST.plseal[k])) {
      const relayed = PLS.get(k);
      if (relayed && relayed.lockName) {
        const saved = cleanS(relayed);
        ST.plocks[k] = Object.assign({ by: Number(it.Property.LockMemberNumber) || 0 }, saved); plSeal(k, saved);
        if (tierHas(tier, "log")) logLock(ST.plocks[k], "Settings restored after the saved data was wiped");
        local("🔒 Your lock settings were put back from the room after the saved data was lost.");
        if (saved.guard && ours(saved.guardName) && saved.tamperAlert) for (const target of guardTargets(C0, saved, saved.guardBy || Number(it.Property.LockMemberNumber) || 0)) send("plalert", { g, lock: (ITEMS.find((x) => x.name === saved.guardName) || {}).desc || "Playmates lock" }, target);
        save();
      } else if (!LI.wipeNoted.has(k)) { LI.wipeNoted.add(k); local("🔒 Your " + ((ITEMS.find((x) => x.name === it.Property.LockedBy) || {}).desc || "Playmates lock") + " is still on, but its saved settings are gone."); }
    }
    adopt(C0, it);
    let s = getS(C0.MemberNumber, g);
    if (tierHas(tier, "setup") && !s.setupAt && !isKeyCraft(it)) { s.setupAt = now(); ST.plocks[k] = Object.assign({ by: Number(it.Property.LockMemberNumber) || 0 }, s); save(); }
    if (tierHas(tier, "timer") && s.end && now() >= s.end) { local("⏳ The timer ran out."); unlockSelf(g, ""); }
  }
  restoreGuardedLocks(C0);
  plockSend();
  for (const [mn, e] of PL) { if (now() - e.at > PLOCK_TTL) { e.l = []; applyPl(mn); PL.delete(mn); } else applyPl(mn); }
  for (const [key, e] of PR) { if (now() - e.at > PLOCK_TTL) { e.l = []; applyPlState(e.mn, e); PR.delete(key); } else applyPlState(e.mn, e); }
}
// the safeword: every Playmates lock on you comes off, however it was put on
function lockItemsSafeword() {
  const C = P(); if (!C || !Array.isArray(C.Appearance) || typeof W.InventoryUnlock !== "function") return 0;
  let n = 0;
  for (const it of C.Appearance) {
    if (it && it.Property && ours(it.Property.LockedBy)) { try { W.InventoryUnlock(C, it); n++; } catch (e) { warn("safeword unlock:", e); } }
  }
  for (const k of Object.keys(ST.plocks || {})) delete ST.plocks[k]; for (const k of Object.keys(ST.plseal || {})) delete ST.plseal[k]; PLS.clear(); PL.clear(); PR.clear(); save();
  if (n) { try { if (typeof W.CharacterRefresh === "function") W.CharacterRefresh(C, true, false); if (typeof W.ChatRoomCharacterUpdate === "function" && inRoom()) W.ChatRoomCharacterUpdate(C); } catch (e) { /* fine */ } local("🔓 Safeword: " + n + " Playmates lock" + (n === 1 ? "" : "s") + " opened."); }
  return n;
}
