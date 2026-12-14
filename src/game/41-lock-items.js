import { W, warn, now } from "../core/00-core.js";
import { ST, save } from "../core/01-settings.js";
import { have } from "../physical/40-lock-tiers.js";
import { P, charOf, inRoom, nameOf } from "./02-game-helpers.js";
import { local, send } from "../interaction/03-talking.js";
import { klockGiveKey, klockHeld, klockLine } from "../physical/31-chastity.js";
import { esc } from "../ui/14-page.js";
import { EXTRA_ART } from "./29-items.js";
import { ART_CIPHER, ART_ROLE } from "./lock-art.js";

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
];
const LI = { done: false, why: "", ok: {}, seeded: 0, panelOn: false, key: "", conf: 0, shown: 0 };
const ours = (n) => ITEMS.some((x) => x.name === n);
const reg = (n) => typeof W.AssetGet === "function" && !!W.AssetGet(FAM, GROUP, n);

function lockItemsInit() {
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
    if (!LI.panelOn) { LI.panelOn = true; setInterval(() => { try { plockTick(); } catch (e) { warn("plock:", e); } }, 2000);
    setInterval(() => { try { panelTick(); } catch (e) { warn("lock panel:", e); } }, 600); }
    LI.done = true; lockItemsSync();
  } catch (e) { warn("lock items:", e); LI.why = String((e && e.message) || e); }
}
// Put our icons straight into the game's picture cache, under the address the game asks for, so the menu shows them even if the game never goes
// through the image hook (29-items.js). Harmless when the cache isn't there.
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
const lockItemsStatus = () => (LI.done ? ITEMS.filter((x) => LI.ok[x.name]).length + " lock items registered, " + LI.seeded + " pictures in the game's cache, lock panel shown " + LI.shown + " time(s), " + PL.size + " player(s) with locks seen" : "lock items not available: " + (LI.why || "not started"));
export { plsetMsg, plopenMsg, plockMsg, plockSend, lockItemsSafeword, lockItemsInit, lockItemsSync, lockItemFor, lockItemsStatus };

// ── the lock screen (0.32): the big window that opens when you look at one of our locks ──
// The game's own "Inspect the lock" screen has nothing for a lock it doesn't know, so while the item in focus is locked by one of ours Playmates opens
// its own full lock screen over it: the lock, who placed it, who wears it, the note, the timer, and Unlock. The one who placed it also gets the settings
// (note, timer, hide the timer, who may open it). Settings live with the wearer (saved in ST.plocks) and are sent to the room with the lock list, so
// everyone sees the same thing; the wearer's own game does the unlocking (when asked, and when the timer ends), so it never depends on another player's
// game accepting a change to someone else's item. The safeword frees you from every Playmates lock (lockItemsSafeword).
const CSS = `#pm-lockbox{position:fixed;inset:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;background:#0009;font:14px/1.45 'Hanken Grotesk',system-ui,sans-serif;color:#f7e9ec}
#pm-lockbox .lb-card{width:min(560px,94vw);max-height:92vh;overflow:auto;padding:20px 22px;border-radius:22px;background:#1d0e15;border:1px solid #c8566f88;box-shadow:0 20px 60px #000c}
#pm-lockbox .lb-top{display:flex;gap:16px;align-items:center}#pm-lockbox .lb-img{width:96px;height:96px;object-fit:contain;filter:drop-shadow(0 4px 10px #000a)}
#pm-lockbox h2{margin:0;font-size:22px;color:#fff}#pm-lockbox .lb-sub{color:#d9bcc3;font-size:13px}
#pm-lockbox .lb-box{margin:12px 0 0;padding:10px 12px;border-radius:14px;background:#2a1520;border:1px solid #4a2430}
#pm-lockbox .lb-k{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:#d9bcc3;margin-bottom:4px}
#pm-lockbox label{display:block;font-size:12px;color:#d9bcc3;margin-top:8px}
#pm-lockbox input,#pm-lockbox select{width:100%;box-sizing:border-box;margin-top:3px;padding:7px 10px;border-radius:10px;background:#140a0f;color:#f7e9ec;border:1px solid #4a2430;font:14px 'Hanken Grotesk',system-ui,sans-serif}
#pm-lockbox input[type=checkbox]{width:auto;margin-right:8px}
#pm-lockbox .lb-row{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}
#pm-lockbox button{font:600 13px 'Hanken Grotesk',system-ui,sans-serif;color:#f7e9ec;background:#2e1520;border:1px solid #4a2430;border-radius:999px;padding:8px 16px;cursor:pointer}
#pm-lockbox button:hover:not(:disabled){border-color:#f2b5c4}#pm-lockbox button:disabled{opacity:.45;cursor:default}#pm-lockbox button.red{background:#7a2236;border-color:#c8566f}`;
const HRS = [[0, "No timer"], [1, "1 hour"], [2, "2 hours"], [4, "4 hours"], [8, "8 hours"], [12, "12 hours"], [24, "1 day"], [48, "2 days"], [168, "7 days"]];
const pkey = (mn, g) => mn + ":" + g;
const cleanS = (x) => { x = x && typeof x === "object" ? x : {}; const e = Number(x.end) || 0; return { note: String(x.note || "").slice(0, 140), end: e > 0 && e < now() + 31 * 86400000 ? e : 0, hide: !!x.hide, open: x.open === "anyone" ? "anyone" : "placer" }; };
const PLS = new Map();   // "wearer:group" -> settings seen (mine are in ST.plocks too)
const getS = (mn, g) => cleanS(PLS.get(pkey(mn, g)) || (ST.plocks && ST.plocks[pkey(mn, g)]) || null);
function focus() {
  const C = W.CurrentCharacter; if (!C) return null;
  let it = W.DialogFocusItem && W.DialogFocusItem.Property ? W.DialogFocusItem : null;
  if (!it && W.DialogFocusSourceItem && W.DialogFocusSourceItem.Property) it = W.DialogFocusSourceItem;
  if (!it && C.FocusGroup && typeof W.InventoryGet === "function") it = W.InventoryGet(C, C.FocusGroup.Name);
  if (!it || !it.Property || !ours(it.Property.LockedBy)) return null;
  const g = (it.Asset && it.Asset.Group && it.Asset.Group.Name) || (C.FocusGroup && C.FocusGroup.Name) || "";
  return { C, it, g, lock: ITEMS.find((x) => x.name === it.Property.LockedBy), mn: mineC(C) ? (P() && P().MemberNumber) : C.MemberNumber };
}
const mineC = (C) => C === P() || C.ID === 0;
function who(f) {
  const placer = Number(f.it.Property.LockMemberNumber) || 0, self = mineC(f.C), me0 = P() && P().MemberNumber, s = getS(f.mn, f.g);
  const viaKey = !self && klockHeld(f.C.MemberNumber);   // a lock from the Key app: its keyholder opens it through the Key app, so both sides stay in step
  const isPlacer = !!placer && placer === me0;
  return { placer, self, viaKey, isPlacer, s, can: isPlacer || viaKey || (s.open === "anyone" && !self) };
}
const left = (ms) => { const m = Math.ceil(ms / 60000); return m >= 1440 ? Math.floor(m / 1440) + "d " + Math.floor((m % 1440) / 60) + "h" : m >= 60 ? Math.floor(m / 60) + "h " + (m % 60) + "m" : m + " min"; };
function panelHtml(f, edit) {
  const w = who(f), L = ST.klock, nm = f.C.Name || nameOf(f.C.MemberNumber), s = w.s, me0 = P() && P().MemberNumber;
  const placerName = w.placer ? (w.placer === me0 ? "you" : nameOf(w.placer) + " (#" + w.placer + ")") : "unknown";
  const timer = w.self && L && !w.viaKey ? klockLine() : s.end ? (s.hide && !w.isPlacer ? "Time hidden" : left(Math.max(0, s.end - now())) + " left") : "No timer";
  const sure = now() < LI.conf;
  let h = `<div class="lb-card"><div class="lb-top"><img class="lb-img" src="${esc(f.lock.art)}" alt=""><div><h2>${esc(f.lock.desc)}</h2><div class="lb-sub">On <b>${w.self ? "you" : esc(nm)}</b> · placed by <b>${esc(placerName)}</b></div></div></div>`;
  h += `<div class="lb-box"><div class="lb-k">Status</div>🔒 Locked · ${esc(timer)}${w.self && L && !w.viaKey ? "<br>" + esc(L.holderName || "Your keyholder") + " holds the key (Key app)." : ""}</div>`;
  if (s.note) h += `<div class="lb-box"><div class="lb-k">Note</div>“${esc(s.note)}”</div>`;
  h += `<div class="lb-box"><div class="lb-k">Who can open it</div>${s.open === "anyone" ? "Anyone in the room who runs Playmates" : "Only " + esc(placerName === "you" ? "you" : placerName)}. The wearer's safeword always opens it.</div>`;
  if (w.isPlacer) {
    const hrs = s.end ? Math.max(0, Math.round((s.end - now()) / 3600000)) : 0, pick = HRS.some((x) => x[0] === hrs) ? hrs : 0;
    h += `<div class="lb-box"><div class="lb-k">Settings (only you see these)</div>
      <label>Note, shown to anyone who looks at the lock<input id="lb-note" maxlength="140" value="${esc(s.note)}"></label>
      <label>Timer, counted from when you save<select id="lb-hrs">${HRS.map((x) => `<option value="${x[0]}"${x[0] === pick && s.end ? " selected" : x[0] === 0 && !s.end ? " selected" : ""}>${x[1]}</option>`).join("")}</select></label>
      <label><input type="checkbox" id="lb-hide"${s.hide ? " checked" : ""}>Hide the time left from the wearer</label>
      <label>Who may open it<select id="lb-open"><option value="placer"${s.open === "placer" ? " selected" : ""}>Only me</option><option value="anyone"${s.open === "anyone" ? " selected" : ""}>Anyone in the room</option></select></label>
      <div class="lb-row"><button data-lb="save">Save settings</button></div></div>`;
  }
  const canOpen = w.can || (w.self && w.isPlacer);
  h += `<div class="lb-row"><button data-lb="open"${canOpen ? "" : " disabled"} class="${sure ? "red" : ""}">${sure ? "Tap again to unlock" : "Unlock"}</button><button data-lb="close">Close</button></div>`;
  if (!canOpen) h += `<div class="lb-sub" style="margin-top:8px">${w.self ? "You can't open this yourself. " + esc(placerName) + " can, and the safeword (/pm safeword) always frees you." : "You don't hold the key to this one."}</div>`;
  return h + "</div>";
}
function saveSettings(f, el) {
  const w = who(f); if (!w.isPlacer) return;
  const hrs = Number(el.querySelector("#lb-hrs").value) || 0, prev = w.s;
  const sNew = cleanS({ note: el.querySelector("#lb-note").value, hide: el.querySelector("#lb-hide").checked, open: el.querySelector("#lb-open").value, end: hrs ? now() + hrs * 3600000 : 0 });
  if (!hrs && prev.end) sNew.end = 0;
  const k = pkey(f.mn, f.g); PLS.set(k, sNew);
  if (w.self) { ST.plocks[k] = Object.assign({ by: w.placer }, sNew); save(); plockSend(true); }
  else send("plset", { mn: f.mn, g: f.g, s: sNew }, f.C.MemberNumber);
  local("🔒 Saved the settings on the " + f.lock.desc + ".");
}
function unlockSelf(g, byName) {
  const C = P(); if (!C || !Array.isArray(C.Appearance) || typeof W.InventoryUnlock !== "function") return false;
  const it = C.Appearance.find((i) => i && i.Asset && i.Asset.Group && i.Asset.Group.Name === g && i.Property && ours(i.Property.LockedBy)); if (!it) return false;
  const nm = ITEMS.find((x) => x.name === it.Property.LockedBy);
  try {
    W.InventoryUnlock(C, it); delete ST.plocks[pkey(C.MemberNumber, g)]; PLS.delete(pkey(C.MemberNumber, g)); save();
    if (typeof W.CharacterRefresh === "function") W.CharacterRefresh(C, true, false);
    if (typeof W.ChatRoomCharacterUpdate === "function" && inRoom()) W.ChatRoomCharacterUpdate(C);
    plockSend(true); local("🔓 " + (byName ? byName + " opened" : "Opened") + " your " + (nm ? nm.desc : "lock") + ".");
    return true;
  } catch (e) { warn("unlock self:", e); return false; }
}
function unlockNow(f) {
  const w = who(f);
  if (w.viaKey) { klockGiveKey(f.C.MemberNumber); local("🔑 You gave " + (f.C.Name || "them") + " the key. It opens when their game answers."); return; }
  if (w.self) { if (!unlockSelf(f.g, "")) local("Couldn't open it."); return; }
  send("plopen", { g: f.g }, f.C.MemberNumber);
  local("🔓 Asked " + (f.C.Name || "them") + "'s game to open the " + f.lock.desc + ".");
}
let dis = "";
function panelTick() {
  const doc = W.document, f = focus(); let el = doc.getElementById("pm-lockbox");
  if (!f) { if (el) el.remove(); LI.key = ""; dis = ""; LI.conf = 0; return; }
  if (dis === f.mn + ":" + f.g) { if (el) el.remove(); return; }
  if (!el) {
    if (!doc.getElementById("pm-lockbox-style")) { const st = doc.createElement("style"); st.id = "pm-lockbox-style"; st.textContent = CSS; doc.head.appendChild(st); }
    el = doc.createElement("div"); el.id = "pm-lockbox";
    el.addEventListener("click", (e) => {
      const b = e.target.closest ? e.target.closest("button") : null; if (!b || b.disabled) return;
      const g = focus(); if (!g) return; const a = b.dataset.lb;
      if (a === "close") { dis = g.mn + ":" + g.g; el.remove(); return; }
      if (a === "save") { saveSettings(g, el); LI.key = ""; return; }
      if (a === "open") { const w = who(g); if (!(w.can || (w.self && w.isPlacer))) return; if (now() < LI.conf) { LI.conf = 0; unlockNow(g); } else LI.conf = now() + 5000; LI.key = ""; panelTick(); }
    });
    for (const ev of ["keydown", "keyup", "keypress", "wheel", "mousedown", "pointerdown"]) el.addEventListener(ev, (x) => x.stopPropagation());
    doc.body.appendChild(el); LI.key = ""; LI.shown++;
  }
  const ae = doc.activeElement; if (ae && el.contains(ae) && /INPUT|SELECT/.test(ae.tagName)) return;   // don't redraw under someone typing
  const html = panelHtml(f); if (html !== LI.key) { el.innerHTML = html; LI.key = html; }
}
// ── seeing the lock on someone else ──
// The game doesn't always carry an item's lock to a player's screen for a lock it doesn't know, so Playmates tells the room itself: when a Playmates lock is
// on you, a "plock" message lists them (group, lock, who placed it), sent when it changes, once a minute, and when someone joins. A Playmates player who
// gets it puts the lock back on their own copy of your item (on their screen only), so they see it locked and can look at it like any other lock.
const PL = new Map(), PLOCK_TTL = 5 * 60000;
let mySig = "", myAt = 0;
function myLocks() {
  const C = P(), out = []; if (!C || !Array.isArray(C.Appearance)) return out;
  for (const it of C.Appearance) if (it && it.Property && ours(it.Property.LockedBy) && it.Asset && it.Asset.Group) out.push({ g: it.Asset.Group.Name, n: it.Property.LockedBy, by: Number(it.Property.LockMemberNumber) || 0, s: getS(C.MemberNumber, it.Asset.Group.Name) });
  return out.slice(0, 12);
}
function plockSend(force) {
  if (!inRoom()) return;
  const l = myLocks(), sig = JSON.stringify(l);
  if (!force && sig === mySig && now() - myAt < 60000) return;
  if (!l.length && !mySig && !force) return;
  mySig = sig; myAt = now(); send("plock", { l });
}
function plockMsg(m, from) {
  const l = (Array.isArray(m.l) ? m.l : []).slice(0, 12).filter((x) => x && typeof x.g === "string" && /^Item[A-Za-z]{2,40}$/.test(x.g) && ours(x.n)).map((x) => ({ g: x.g, n: x.n, by: Number(x.by) || 0, s: cleanS(x.s) }));
  for (const x of l) PLS.set(pkey(from, x.g), x.s);
  const old = PL.get(from);
  PL.set(from, { l, at: now(), applied: old ? old.applied : new Set() });
  applyPl(from);
}
function applyPl(mn) {
  const e = PL.get(mn), C = charOf(mn); if (!e || !C || !Array.isArray(C.Appearance) || typeof W.InventoryGet !== "function") return;
  let ch = false;
  for (const x of e.l) {
    const it = W.InventoryGet(C, x.g);
    if (it && (!it.Property || it.Property.LockedBy !== x.n)) { it.Property = Object.assign(it.Property || {}, { LockedBy: x.n, LockMemberNumber: x.by }); ch = true; }
    if (it) e.applied.add(x.g);
  }
  for (const g of [...e.applied]) {
    if (e.l.some((x) => x.g === g)) continue;
    e.applied.delete(g);
    const it = W.InventoryGet(C, g);
    if (it && it.Property && ours(it.Property.LockedBy)) { delete it.Property.LockedBy; delete it.Property.LockMemberNumber; ch = true; }
  }
  if (ch && typeof W.CharacterRefresh === "function") { try { W.CharacterRefresh(C, false, false); } catch (x) { warn("plock refresh:", x); } }
}
// the placer changes settings on someone else's lock: the wearer's game checks it really is the placer, keeps them and tells the room
function plsetMsg(m, from) {
  const C = P(), g = String(m.g || ""); if (!C || !Array.isArray(C.Appearance) || !/^Item[A-Za-z]{2,40}$/.test(g)) return;
  const it = C.Appearance.find((i) => i && i.Asset && i.Asset.Group && i.Asset.Group.Name === g && i.Property && ours(i.Property.LockedBy));
  if (!it || Number(it.Property.LockMemberNumber) !== from) return;
  const s = cleanS(m.s), k = pkey(C.MemberNumber, g); ST.plocks[k] = Object.assign({ by: from }, s); PLS.set(k, s); save(); plockSend(true);
  local("🔒 " + nameOf(from) + " changed the settings on your lock.");
}
// someone asks for the lock to be opened: the wearer's game decides
function plopenMsg(m, from) {
  const C = P(), g = String(m.g || ""); if (!C || !Array.isArray(C.Appearance)) return;
  const it = C.Appearance.find((i) => i && i.Asset && i.Asset.Group && i.Asset.Group.Name === g && i.Property && ours(i.Property.LockedBy)); if (!it) return;
  if (Number(it.Property.LockMemberNumber) === from || getS(C.MemberNumber, g).open === "anyone") unlockSelf(g, nameOf(from));
}
function plockTick() {
  const C0 = P();   // my own timers
  if (C0 && Array.isArray(C0.Appearance)) for (const it of C0.Appearance) {
    if (!(it && it.Property && ours(it.Property.LockedBy) && it.Asset && it.Asset.Group)) continue;
    const s = getS(C0.MemberNumber, it.Asset.Group.Name); if (s.end && now() >= s.end) { local("⏳ The timer ran out."); unlockSelf(it.Asset.Group.Name, ""); }
  }
  plockSend();
  for (const [mn, e] of PL) { if (now() - e.at > PLOCK_TTL) { e.l = []; applyPl(mn); PL.delete(mn); } else applyPl(mn); }
}
// the safeword: every Playmates lock on you comes off, however it was put on
function lockItemsSafeword() {
  const C = P(); if (!C || !Array.isArray(C.Appearance) || typeof W.InventoryUnlock !== "function") return 0;
  let n = 0;
  for (const it of C.Appearance) {
    if (it && it.Property && ours(it.Property.LockedBy)) { try { W.InventoryUnlock(C, it); n++; } catch (e) { warn("safeword unlock:", e); } }
  }
  if (n) { for (const k of Object.keys(ST.plocks || {})) delete ST.plocks[k]; PLS.clear(); save(); try { if (typeof W.CharacterRefresh === "function") W.CharacterRefresh(C, true, false); if (typeof W.ChatRoomCharacterUpdate === "function" && inRoom()) W.ChatRoomCharacterUpdate(C); } catch (e) { /* fine */ } local("🔓 Safeword: " + n + " Playmates lock" + (n === 1 ? "" : "s") + " opened."); }
  return n;
}
