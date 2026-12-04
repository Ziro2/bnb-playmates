// ==UserScript==
// @name         BnB Playmates (RP add-on for BnB Farms)
// @namespace    bnbplaymates
// @version      0.6.1
// @description  Player-to-player RP for Bondage Club: cum inside/on, squirting, breeding, belly and breast fullness, stretching, crafted toys. Piggybacks on BnB Farms' Companion and Dispensary for the drawn body and messes.
// @author       Ziro2
// @homepageURL  https://github.com/Ziro2/bnb-playmates
// @supportURL   https://github.com/Ziro2/bnb-playmates/issues
// @updateURL    https://raw.githubusercontent.com/Ziro2/bnb-playmates/main/dist/bnb-playmates.user.js
// @downloadURL  https://raw.githubusercontent.com/Ziro2/bnb-playmates/main/dist/bnb-playmates.user.js
// @match        *://*.bondageprojects.elementfx.com/*
// @match        *://bondageprojects.elementfx.com/*
// @match        *://*.bondage-europe.com/*
// @match        *://bondage-europe.com/*
// @match        *://*.bondageprojects.com/*
// @match        *://bondageprojects.com/*
// @match        *://*.bondage-asia.com/*
// @match        *://bondage-asia.com/*
// @match        *://*.bondageeurope.com/*
// @match        *://bondageeurope.com/*
// @grant        none
// @run-at       document-end
// ==/UserScript==
//
// HOW IT RIDES ON BnB FARMS (nothing of theirs is loaded twice; we only talk to what they already put on the page)
//  • Drawn belly + breasts: BnB's Farmhand Companion redraws your body every few seconds by asking
//    window.FarmhandDispensary for seedBelly() (0-4) and grow().cup (extra cups), and it tells every other Companion in
//    the room. We put a getter on that window slot. It hands the Companion the real Dispensary (if installed) with our
//    belly stage and cups merged in, or a small stand-in if the Dispensary isn't installed. It works whichever loads first.
//  • Messes: the Companion paints cum/milk on you when it hears a "farmhand-dispensary" event { type: "leak" }.
//    We fire that event for cum on you, drips and milk leaks (Companion → "Farm can mark my body" must be on).
//  • The game's mod SDK (window.bcModSdk, which BnB already brings): our hooks join theirs instead of patching twice.
//  • Without the Companion everything still works (lines, stats, breeding, toys); you just don't get the drawing.
//
// BUILT FILE: don't edit this. The source is in src/parts/ at https://github.com/Ziro2/bnb-playmates (npm run build).
// What changed in each version: CHANGELOG.md. How it all works: docs/HANDOFF.md.

(function () {
  "use strict";
  const W = window;
  if (W.__bnbPlaymates) { console.warn("[Playmates] already running, skipping second copy"); return; }
  const VERSION = "0.6.1";   // filled in from package.json by tools/build.mjs
  W.__bnbPlaymates = VERSION;

  const MOD = "BnBPlaymates", KEY = "BnBPlaymates", TAG = "BnBPMMsg", PROTO = 1;
  const MIN = 60000, HOUR = 3600000, DAY = 86400000;
  const log = (...a) => console.log("[Playmates]", ...a), warn = (...a) => console.warn("[Playmates]", ...a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const now = () => Date.now();

  // ════════════════════════════════════════════════════════════════════════════════════════════════
  //  SETTINGS + STATE (saved on your account: Player.ExtensionSettings, same place BnB keeps its own)
  // ════════════════════════════════════════════════════════════════════════════════════════════════
  const DEFAULTS = {
    on: true,
    // consent
    consentMode: "friends",       // everyone | friends | whitelist | owner
    whitelist: [], blacklist: [],
    allowInside: true, allowOn: true, allowBreed: false, allowToys: true, allowMilking: true, allowInflate: true, maxLoadMl: 5000, shareStats: false,
    // body
    anatomy: "auto", breasts: "auto",   // auto | pussy | cock | both ;  auto | yes | no
    // narration
    narrate: "room",              // room | local | off
    ambient: true, ambientEvery: 8,
    fuckLines: true, fuckEvery: 40, plugLines: true, autoEvery: 3,
    allowWash: true, washInk: false, washMesses: true, washBnb: true,
    gapeOn: true, gapeTrain: "normal", gapeRecover: "normal", gapeOpenSpeed: 6, gapeCloseSpeed: 1.5, gapeHurt: true, cockSize: 4, gapeFeed: true,
    // giving
    finish: "inside",             // inside | outside | random
    loadMl: 120, pentUp: true,
    squirt: true, squirtMl: 60,
    // belly
    growBelly: true, bellyCap: 2000, drainHalfLife: 40, digestHalfLife: 180,
    stretchOn: true, stretchRate: "normal", stretchRecover: "slow", stretchShow: true,
    // breasts
    growChest: true, lactation: "pregnancy", milkRate: 80, milkCap: 800, maxMilkCups: 4, maxStretchCups: 3,
    // breeding
    fertile: true, contraception: false, conceiveChance: 25, pregDays: 3, litterMax: 1,
    // BnB bridge
    companionFeed: true, bridgeStack: "max",
  };
  const freshStats = () => ({ loadsIn: 0, loadsOn: 0, loadsGiven: 0, mlTaken: 0, squirts: 0, bred: 0, births: 0, overfills: 0, milked: 0,
    milkedTimes: 0, orgasms: 0, ruined: 0, mlGiven: 0, mlOn: 0, swallowed: 0, fucked: 0, pegged: 0, toyed: 0, squirtFaces: 0, washes: 0, washedBy: 0,
    uses: { butt: 0, vulva: 0, throat: 0 }, biggest: { butt: 0, vulva: 0, throat: 0 }, byArea: {}, ms: { cage: 0, belt: 0, plug: 0 }, since: Date.now() });
  const freshState = () => ({
    v: 2,
    belly: { vulva: { ml: 0, by: {}, kind: {} }, butt: { ml: 0, by: {}, kind: {} }, stomach: { ml: 0, by: {}, kind: {} }, air: {} },
    stretch: 0,                  // extra belly capacity in mL, earned by overfilling
    gape: { butt: { open: 1, trained: 1, at: 0, wide: false }, vulva: { open: 1, trained: 1, at: 0, wide: false } },
    breast: { milk: 0, stretchCups: 0, lactUntil: 0 },
    preg: null,                  // { sire, sireName, at, due, n }
    stats: freshStats(),
    partners: {},                // mn → { name, n, last, what }
    log: [],                     // last 25 events: [time, text]
    lastClimax: 0, lastTick: 0,
  });
  let S = Object.assign({}, DEFAULTS), ST = freshState();

  function loadStore() {
    let raw = null;
    try {
      const enc = W.Player && W.Player.ExtensionSettings && W.Player.ExtensionSettings[KEY];
      if (enc && W.LZString) raw = JSON.parse(W.LZString.decompressFromBase64(enc) || "null");
    } catch (e) { raw = null; }
    if (!raw) { try { raw = JSON.parse(localStorage.getItem(KEY + ":" + W.Player.MemberNumber) || "null"); } catch (e) { raw = null; } }
    if (raw && typeof raw === "object") {
      S = Object.assign({}, DEFAULTS, raw.s || {});
      const f = freshState();
      ST = Object.assign(f, raw.st || {});
      ST.belly = Object.assign(f.belly, ST.belly || {});
      for (const h of ["vulva", "butt", "stomach"]) ST.belly[h] = Object.assign({ ml: 0, by: {}, kind: {} }, ST.belly[h] || {});
      if (!ST.belly.air || typeof ST.belly.air !== "object") ST.belly.air = {};
      ST.breast = Object.assign(f.breast, ST.breast || {});
      ST.gape = { butt: Object.assign({}, f.gape.butt, (ST.gape || {}).butt), vulva: Object.assign({}, f.gape.vulva, (ST.gape || {}).vulva) };
      const os = ST.stats || {};
      ST.stats = Object.assign(freshStats(), os);
      for (const k of ["uses", "biggest", "ms"]) ST.stats[k] = Object.assign(freshStats()[k], (os[k] && typeof os[k] === "object") ? os[k] : {});
      if (!ST.stats.byArea || typeof ST.stats.byArea !== "object") ST.stats.byArea = {};
      for (const [k, v] of Object.entries(freshStats())) if (typeof v === "number" && !Number.isFinite(Number(ST.stats[k]))) ST.stats[k] = v;
      if (!ST.partners || typeof ST.partners !== "object" || Array.isArray(ST.partners)) ST.partners = {};
      if (!Array.isArray(ST.log)) ST.log = [];
      ST.v = 2;
    }
  }
  let saveT = null;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      const blob = JSON.stringify({ s: S, st: ST });
      try { localStorage.setItem(KEY + ":" + W.Player.MemberNumber, blob); } catch (e) { /* fine */ }
      try {
        if (W.Player && W.Player.ExtensionSettings && W.LZString && typeof W.ServerPlayerExtensionSettingsSync === "function") {
          W.Player.ExtensionSettings[KEY] = W.LZString.compressToBase64(blob);
          W.ServerPlayerExtensionSettingsSync(KEY);
        }
      } catch (e) { warn("save:", e); }
    }, 1500);
  }

  // ════════════════════════════════════════════════════════════════════════════════════════════════
  //  GAME HELPERS
  // ════════════════════════════════════════════════════════════════════════════════════════════════
  const P = () => W.Player;
  const me = () => (W.Player && W.Player.MemberNumber) || 0;
  const inRoom = () => W.CurrentScreen === "ChatRoom" && typeof W.ServerSend === "function";
  const room = () => W.ChatRoomCharacter || [];
  const charOf = (mn) => (mn === me() ? P() : room().find((c) => c && c.MemberNumber === mn)) || null;
  const nameOfC = (C) => (C ? String(C.Nickname || C.Name || "Someone") : "Someone");
  const nameOf = (mn) => nameOfC(charOf(mn));
  const inv = (C, g) => { try { return typeof W.InventoryGet === "function" ? W.InventoryGet(C, g) : (C.Appearance || []).find((i) => i.Asset && i.Asset.Group && i.Asset.Group.Name === g); } catch (e) { return null; } };

  function pronouns(C) {
    const n = String((inv(C, "Pronouns") || {}).Asset ? inv(C, "Pronouns").Asset.Name : "");
    if (/HeHim/i.test(n)) return { he: "he", him: "him", his: "his" };
    if (/SheHer/i.test(n)) return { he: "she", him: "her", his: "her" };
    return { he: "they", him: "them", his: "their" };
  }
  // ── anatomy (0.6.0): one answer for "what's between their legs", used everywhere ──
  function gamePenis(C) { try { if (typeof C.HasPenis === "function") return !!C.HasPenis(); } catch (e) { /* below */ } const p = inv(C, "Pussy"); return !!(p && p.Asset && /Penis/i.test(p.Asset.Name)); }
  function gameVagina(C) { try { if (typeof C.HasVagina === "function") return !!C.HasVagina(); } catch (e) { /* below */ } const p = inv(C, "Pussy"); return !!(p && p.Asset && !/Penis/i.test(p.Asset.Name)); }
  function gameFlat(C) {
    try { if (typeof C.IsFlatChested === "function") return !!C.IsFlatChested(); } catch (e) { /* below */ }
    const b = inv(C, "BodyUpper"); return !!(b && b.Asset && /flat/i.test(b.Asset.Name));
  }
  const FUTA_WORD = /\b(?:futa(?:nari)?|hermaphrodite|herm|intersex|dickgirl)\b/, COCK_WORD = /\b(?:real|living|bio(?:logical)?|grown|working|attached) (?:cock|dick|penis)\b/, PUSSY_WORD = /\b(?:real|living|bio(?:logical)?|grown|working) (?:pussy|vagina|cunt)\b/;
  const anaCache = new Map();
  function anatomy(C) {
    if (!C) return { cock: false, pussy: false, both: false, breasts: false, source: "none" };
    const mn = Number(C.MemberNumber) || 0, hit = anaCache.get(mn);
    if (hit && now() - hit.at < 5000) return hit.a;
    let ov = "auto", bo = "auto";
    if (mn && mn === me()) { ov = S.anatomy || "auto"; bo = S.breasts || "auto"; }
    else { try { const p = peers.get(mn); if (p && p.ana) { ov = p.ana.o; bo = p.ana.b; } } catch (e) { /* peers not ready */ } }
    let cock = gamePenis(C), pussy = gameVagina(C), source = "game body";
    // crafted items can say what's really there ("futa", "real cock", "living pussy")
    let cc = false, cp = false;
    for (const it of (C.Appearance || [])) {
      if (!it || !it.Craft) continue;
      const t = craftText(it);
      if (FUTA_WORD.test(t)) { cc = cp = true; break; }
      if (COCK_WORD.test(t)) cc = true;
      if (PUSSY_WORD.test(t)) cp = true;
    }
    if (cc && !cock) { cock = true; source = "crafted item"; }
    if (cp && !pussy) { pussy = true; source = "crafted item"; }
    if (ov === "pussy") { pussy = true; cock = false; source = "setting"; }
    else if (ov === "cock") { cock = true; pussy = false; source = "setting"; }
    else if (ov === "both") { cock = pussy = true; source = "setting"; }
    if (!cock && !pussy) pussy = true;   // the game always has one; never leave someone with nothing
    const breasts = bo === "yes" ? true : bo === "no" ? false : !gameFlat(C);
    const a = { cock, pussy, both: cock && pussy, breasts, source };
    anaCache.set(mn, { at: now(), a });
    return a;
  }
  const hasPenis = (C) => anatomy(C).cock;
  const hasVagina = (C) => anatomy(C).pussy;
  const anaWord = (a) => (a.both ? "pussy and cock" : a.cock ? "cock" : "pussy") + (a.breasts ? ", breasts" : ", flat chest");
  const effectsOf = (it) => (it ? [].concat((it.Asset && it.Asset.Effect) || [], (it.Property && it.Property.Effect) || []) : []);
  function chastity(C) {
    let belt = false, cage = false;
    for (const g of ["ItemPelvis", "ItemVulva", "ItemVulvaPiercings", "ItemButt"]) {
      const it = inv(C, g); if (!it || !it.Asset) continue;
      const fx = effectsOf(it), nm = it.Asset.Name || "", ct = craftText(it);
      const ctCage = /\b(?:cock|penis|dick|cum) ?cage\b|chastity cage|\bcaged\b/.test(ct), ctBelt = /chastity belt|chastity/.test(ct);
      if (fx.includes("Chaste") || /chastity|cage|belt/i.test(nm) || ctCage || ctBelt) {
        if (hasPenis(C) && (/cage|chastity/i.test(nm) || ctCage || g === "ItemVulva" || g === "ItemVulvaPiercings")) cage = true;
        if ((fx.includes("Chaste") || (ctBelt && !ctCage)) && g === "ItemPelvis") belt = true;
      }
    }
    return { cage, belt, any: cage || belt };
  }
  // a plug seals its hole unless the craft says it is hollow/tunnel/leaky/draining
  const OPEN_PLUG = /\b(?:hollow|tunnel|open ?ended|leaky|drain(?:s|ing)?|unsealed|funnel)\b/;
  const plugItem = (C, hole) => { const g = hole === "vulva" ? "ItemVulva" : hole === "butt" ? "ItemButt" : null; const it = g && inv(C, g); return it && it.Asset ? it : null; };
  const plugged = (C, hole) => {
    if (hole !== "vulva" && hole !== "butt") return false;
    const it = plugItem(C, hole);
    if (it) return !OPEN_PLUG.test(craftText(it));
    return hole === "vulva" && chastity(C).belt;
  };
  const plugLabel = (C, hole) => { const it = plugItem(C, hole); return it ? String((it.Craft && it.Craft.Name) || (it.Asset && it.Asset.Description) || "plug").slice(0, 40) : "plug"; };
  // can leaks reach the outside? (a cage only covers the cock; a belt or panties cover the holes)
  function holeExposed(C, h) { if (inv(C, "Panties") || inv(C, "ClothLower")) return false; const c = chastity(C); return h === "butt" ? !c.belt : !c.any; }
  const crotchBare = (C) => !inv(C, "Panties") && !inv(C, "ClothLower") && !chastity(C).any;
  const nipsBare = (C) => !inv(C, "Bra") && !inv(C, "Cloth") && !inv(C, "ItemNipples") && !inv(C, "ItemBreast");
  function arousal() { const A = P() && P().ArousalSettings; return A && A.Active !== "Inactive" && A.Active !== "NoMeter" ? A : null; }
  function addArousal(n) {
    const A = arousal(); if (!A || typeof W.ActivitySetArousal !== "function") return;
    try {
      const v = clamp((Number(A.Progress) || 0) + n, 0, 100);
      W.ActivitySetArousal(P(), v);
      if (v >= 98 && !(Number(A.OrgasmStage) > 0) && typeof W.ActivityOrgasmPrepare === "function") W.ActivityOrgasmPrepare(P());
    } catch (e) { /* fine */ }
  }
  function craftText(item) {
    if (!item || !item.Craft) return "";
    let d = item.Craft.Description || "";
    try { if (W.CraftingDescription && typeof W.CraftingDescription.Decode === "function") d = W.CraftingDescription.Decode(d); } catch (e) { /* as is */ }
    return ((item.Craft.Name || "") + " | " + d).toLowerCase().replace(/[_\-]+/g, " ");
  }
  // "500ml", "2 l", "1.5 liters", "a gallon", "3 cups", "8oz" → mL
  function parseAmount(t, fallback) {
    const m = /(?<![\w.,])(?:(\d+(?:[.,]\d+)?)\s*|(a|an|one|two|three)\s+)(ml|millilit\w*|l|lit(?:er|re)s?|gal(?:lon)?s?|cups?|oz|ounces?)\b/i.exec(String(t || ""));
    if (!m) return fallback;
    const words = { a: 1, an: 1, one: 1, two: 2, three: 3 };
    const n = m[1] ? parseFloat(m[1].replace(",", ".")) : words[m[2].toLowerCase()];
    const u = m[3].toLowerCase();
    const mult = /^ml|^milli/.test(u) ? 1 : /^l/.test(u) ? 1000 : /^gal/.test(u) ? 3785 : /^cup/.test(u) ? 240 : 30;
    return clamp(Math.round(n * mult), 1, 40000);
  }
  const amountSay = (ml) => (ml >= 3785 ? (ml / 3785).toFixed(1).replace(/\.0$/, "") + " gallons" : ml >= 1000 ? (ml / 1000).toFixed(1).replace(/\.0$/, "") + " L" : Math.round(ml) + " mL");

  // ── stat helpers (0.6.0) ──
  function statLog(text) { try { ST.log.push([now(), String(text).slice(0, 140)]); if (ST.log.length > 25) ST.log.splice(0, ST.log.length - 25); } catch (e) { /* fine */ } }
  function partnerHit(mn, what) {
    mn = Number(mn) || 0; if (!mn || mn === me()) return;
    const p = ST.partners[mn] || (ST.partners[mn] = { name: "", n: 0, last: 0, what: "" });
    p.name = String(nameOf(mn) || p.name || "#" + mn).slice(0, 40); p.n++; p.last = now(); p.what = String(what || "").slice(0, 40);
    const ks = Object.keys(ST.partners);
    if (ks.length > 40) { ks.sort((a, b) => ST.partners[a].last - ST.partners[b].last); for (const k of ks.slice(0, ks.length - 40)) delete ST.partners[k]; }
  }
  const holeStat = (h) => (h === "stomach" ? "throat" : h);
  const holeWord = (h) => (h === "butt" ? "ass" : h === "vulva" ? "pussy" : h === "stomach" ? "throat" : String(h || "hole"));
  // ── consent ──
  function allowed(mn) {
    mn = Number(mn) || 0;
    if (!mn || mn === me()) return true;
    if (S.blacklist.includes(mn)) return false;
    const p = P() || {};
    const owner = p.Ownership && p.Ownership.MemberNumber === mn;
    const lover = Array.isArray(p.Lovership) && p.Lovership.some((l) => l && l.MemberNumber === mn);
    const white = S.whitelist.includes(mn) || (Array.isArray(p.WhiteList) && p.WhiteList.includes(mn));
    const friend = Array.isArray(p.FriendList) && p.FriendList.includes(mn);
    switch (S.consentMode) {
      case "everyone": return !(Array.isArray(p.BlackList) && p.BlackList.includes(mn));
      case "friends": return owner || lover || white || friend;
      case "whitelist": return owner || lover || white;
      case "owner": return owner || lover;
      default: return false;
    }
  }

  // ════════════════════════════════════════════════════════════════════════════════════════════════
  //  TALKING: narration to the room, notes only you see, hidden messages between Playmates scripts
  // ════════════════════════════════════════════════════════════════════════════════════════════════
  function local(text, color) {
    try {
      if (typeof W.ChatRoomSendLocal !== "function" || W.CurrentScreen !== "ChatRoom") return false;
      const d = document.createElement("div");
      d.style.cssText = "color:" + (color || "#e8a0c8") + ";white-space:pre-wrap";
      d.textContent = "💦 " + text;
      W.ChatRoomSendLocal(d.outerHTML);
      return true;
    } catch (e) { return false; }
  }
  // ── errors and the activity trace (/pm trace, /pm debug): nothing fails silently any more ──
  const TRACE = [], ERRS = [];
  let traceLive = false, errShown = 0;
  const hookState = { sdk: false, room: false, orgasm: false };
  function oops(where, e) {
    const msg = String((e && e.message) || e).slice(0, 160);
    ERRS.push(new Date().toLocaleTimeString() + " " + where + ": " + msg); if (ERRS.length > 10) ERRS.shift();
    warn(where + ":", e);
    if (errShown < 3 && local("Playmates hit an error (" + where + "): " + msg + ". /pm debug lists the last ones.", "#ff8fa3")) errShown++;
  }
  const traceFmt = (e) => new Date(e.at).toLocaleTimeString() + " " + (e.name || "?") + " · " + (e.src === me() ? "me" : (nameOf(e.src) || "?") + "#" + e.src) + " → " +
    (e.tgt === me() ? "me" : e.tgt ? (nameOf(e.tgt) || "?") + "#" + e.tgt : "-") + " @" + (e.grp || "-") + (e.asset ? " [" + e.asset + "]" : "") + " ⇒ " + e.what;
  function traceAdd(f, what) {
    const e = { at: now(), name: f.name, src: f.src, tgt: f.tgt, grp: f.grp, asset: (f.assetName || "") + (f.craftName ? " \"" + f.craftName + "\"" : ""), what: what || "ignored" };
    TRACE.push(e); if (TRACE.length > 30) TRACE.shift();
    if (traceLive) local(traceFmt(e), "#9fc8e8");
    return e;
  }
  // the room sees it as narration without a name in front (the same message shape BnB's Dispensary uses)
  function roomAction(text) {
    if (!inRoom() || !text) return false;
    try {
      W.ServerSend("ChatRoomChat", { Content: "Beep", Type: "Action", Dictionary: [
        { Tag: "Beep", Text: "msg" }, { Tag: "发送私聊", Text: "msg" }, { Tag: "Biep", Text: "msg" }, { Tag: "Sonner", Text: "msg" },
        { Tag: "msg", Text: String(text).slice(0, 900) },
      ] });
      return true;
    } catch (e) { return false; }
  }
  let lastRoomLine = 0;
  // say(): narration, obeying your "Narration" setting. private: always only-you.
  function say(text, opts) {
    if (!text || !S.on) return;
    const o = opts || {};
    if (S.narrate === "off" && !o.force) return;
    if (o.private || S.narrate === "local") { local(text); return; }
    if (o.ambient && now() - lastRoomLine < 20000) { local(text); return; }   // never spam the room
    lastRoomLine = now();
    roomAction(text);
  }
  function send(type, data, target) {
    if (!inRoom()) return false;
    const m = { Content: TAG, Type: "Hidden", Dictionary: [{ BnBPM: Object.assign({ v: PROTO, t: type }, data || {}) }] };
    if (target) m.Target = target;
    try { W.ServerSend("ChatRoomChat", m); return true; } catch (e) { return false; }
  }
  function readMsg(data) {
    if (!data || data.Type !== "Hidden" || data.Content !== TAG || !Array.isArray(data.Dictionary)) return null;
    const d = data.Dictionary[0] && data.Dictionary[0].BnBPM;
    return d && typeof d === "object" && typeof d.t === "string" ? Object.assign({}, d, { from: data.Sender }) : null;
  }

  // ════════════════════════════════════════════════════════════════════════════════════════════════
  //  LINES (ERP narration). {n} = the person, {his}/{him}/{he} = their pronouns, {t} = the other person,
  //  {t_his}/{t_him} = theirs, {hole} = where, {amt} = how much. Written so verbs never depend on pronouns.
  // ════════════════════════════════════════════════════════════════════════════════════════════════
  const HOLE_WORD = { vulva: ["pussy", "cunt", "slit"], butt: ["ass", "hole", "rear"], stomach: ["throat", "mouth", "throat"] };
  const LINES = {
    precum_cage: ["{n}'s penis leaks from {his} chastity, dripping down {his} balls.", "A slow string of precum oozes through the bars of {n}'s cage and drips onto the floor.", "{n}'s caged cock throbs uselessly, a wet bead welling at the tip of {his} chastity."],
    precum_free: ["{n}'s cock twitches, a clear drop of precum beading at the tip.", "Precum drools from {n}'s stiff cock, glistening down the shaft.", "{n}'s cock leaks steadily, slick and eager."],
    wet_belt: ["Slick seeps out around the edges of {n}'s chastity belt.", "{n} squirms in {his} belt, wetness trickling down {his} thighs from under the steel."],
    wet_free: ["{n}'s pussy glistens, slick running down {his} inner thighs.", "A wet sheen coats {n}'s swollen lips, {his} arousal impossible to hide."],
    cum_in: ["{n} buries {himself} deep in {t}'s {hole} and cums, pumping {amt} of hot seed inside.", "{n} groans and floods {t}'s {hole}, thick ropes of cum filling {t_him} up.", "With a final thrust {n} empties {his} balls into {t}'s {hole}, holding there until every drop is in."],
    cum_in_strap: ["{n}'s strap-on twitches and pumps {amt} of warm fake cum deep into {t}'s {hole}.", "{n} grinds in deep and the strap-on gushes, flooding {t}'s {hole}."],
    cum_on: ["{n} pulls out and paints {t}'s {area} with thick ropes of cum.", "{n} strokes {himself} over {t} and splatters {t_his} {area} with hot seed.", "{n} pulls free just in time, cum spurting across {t}'s {area}."],
    cum_self: ["{n} cums hard, splattering {his} own belly and thighs.", "{n} shudders as {his} cock spurts across {his} own stomach."],
    cum_cage: ["{n}'s caged cock dribbles a ruined load through the bars, cum oozing down {his} balls.", "{n} shudders in {his} chastity as cum leaks pathetically from the cage, no relief at all."],
    squirt: ["{n} squirts hard, a gush splashing down {his} thighs.", "{n} cries out as {his} pussy gushes, soaking everything beneath {him}.", "{n}'s thighs shake as {he} squirts, again and again."],
    squirt_belt: ["{n} cums inside {his} belt, squirt seeping out around the steel and running down {his} legs."],
    squirt_face: ["{n} squirts right into {t}'s face, drenching {t_him}.", "{n} grinds down and gushes all over {t}'s mouth and chin."],
    filled: ["{n} moans as warmth floods {his} {hole}.", "{n} feels {amt} of cum pump into {his} {hole}, belly tightening."],
    full1: ["{n}'s belly has a soft, sloshing curve to it now."],
    full2: ["{n}'s stomach is visibly rounded, sloshing with every movement."],
    full3: ["{n}'s belly is taut and swollen, stuffed full of cum."],
    full4: ["{n}'s belly is grotesquely bloated, skin drum-tight, gurgling with every breath."],
    overfill_plug: ["{n} whimpers, belly straining against the plug, nowhere for it all to go.", "{n}'s plugged belly strains, stretching to make room."],
    overfill_spill: ["Cum gushes out of {n}'s overfilled {hole}, splattering {his} thighs.", "{n} can't hold any more; it spills out of {his} {hole} in a thick stream."],
    stretch: ["{n}'s belly gives a little more, stretched out by the abuse. It'll hold more next time.", "{n} feels {his} insides stretch, permanently a little roomier."],
    drip: ["Cum drips steadily from {n}'s {hole}, running down {his} thighs.", "A thick dribble of cum leaks out of {n}'s used {hole}.", "{n} clenches, but cum still oozes from {his} {hole}."],
    slosh: ["{n}'s full belly sloshes audibly as {he} moves.", "A wet gurgle comes from {n}'s stuffed belly."],
    milk_full: ["{n}'s breasts are swollen and heavy, aching with milk.", "{n}'s nipples are stiff and beading with milk, breasts tight and full."],
    milk_leak: ["Milk leaks from {n}'s nipples, running down {his} chest.", "{n}'s overfull breasts drip milk in steady drops."],
    milked: ["{t} drinks from {n}'s breast, warm milk flowing into {t_his} mouth.", "{t} suckles at {n}'s nipple, drawing out a rich stream of milk."],
    conceive: ["A warm flutter settles deep in your belly. Something has taken."],
    preg1: ["{n}'s belly has started to round out, just a soft swell."],
    preg2: ["{n}'s pregnant belly is obvious now, round and firm."],
    preg3: ["{n}'s belly is heavily swollen with child."],
    preg4: ["{n} is enormously pregnant, belly huge and heavy, ready to pop."],
    birth: ["{n} gasps and strains, and after a long, sweaty struggle, gives birth. {his_cap} belly slowly softens, breasts swelling with milk."],
    toy_inflate: ["{n}'s {toy} pumps up, swelling inside {him} and pushing {his} belly out.", "With a hiss, {n}'s {toy} inflates bigger, stretching {him} wide."],
    toy_deflate: ["{n}'s {toy} hisses and deflates, letting {his} belly ease back."],
    toy_squirt: ["{n}'s {toy} spurts {amt} of {kind} deep inside {him}.", "{n} squeals as {his} {toy} floods {him} with {amt} of warm {kind}."],
    toy_buzz: ["{n}'s {toy} buzzes to life, making {him} squirm.", "{n}'s {toy} vibrates hard, {his} hips jerking."],
    toy_thrust: ["{n}'s {toy} starts thrusting, pumping in and out of {him}.", "{n}'s {toy} pounds into {him} relentlessly."],
    toy_pump: ["{n}'s {toy} sucks rhythmically, drawing milk from {his} nipples.", "{n}'s {toy} pumps, milk spraying into the cups."],
    toy_by: [" ({by} set it off.)"],
    wash_self: ["{n} scrubs {himself} clean, washing the sticky mess off {his} skin.", "{n} rinses down under warm water until every streak of cum is gone.", "{n} wipes {himself} down, cleaning off the dried mess."],
    wash_by: ["{t} washes {n} down, wiping the cum and mess from {his} skin.", "{t} scrubs {n} clean with a warm, soapy cloth.", "{t} rinses {n} off, rubbing the dried mess away."],
    rinse_self: ["{n} splashes some water over {himself}, rinsing off part of the mess.", "{n} wipes off the worst of it, though some still clings to {him}."],
    rinse_by: ["{t} wipes some of the mess off {n}, though not all of it.", "{t} rinses part of the mess off {n}."],
  };
  Object.assign(LINES, {
    // ── leaking / precum, aware of cage and plug ──
    precum_cage_plug: ["The {plug} in {n}'s ass presses {his} prostate and {his} caged cock drools through the bars, helpless.", "{n} clenches around {his} {plug}; precum runs down the bars of {his} cage and drips from {his} balls.", "Every little shift grinds the {plug} against {n}'s sweet spot, and {his} caged cock dribbles precum."],
    precum_free_plug: ["{n}'s cock leaks steadily, the {plug} filling {his} ass and pressing against {his} prostate.", "Precum drools from {n}'s stiff cock while {he} clenches around {his} {plug}."],
    wet_plug: ["{n} squirms around the {plug} in {his} pussy, slick seeping out around the base and down {his} thighs.", "{n}'s pussy clenches on {his} {plug}, wetness dripping off the base.", "Slick glistens around the {plug} stuffed in {n}'s pussy, {his} thighs shaking."],
    wet_butt_plug: ["{n} shifts on the {plug} in {his} ass, {his} pussy soaking wet and dripping down {his} thighs."],
    drip_cage: ["Cum leaks from {n}'s used {hole} while {his} caged cock hangs useless and dripping.", "{n} clenches, but cum still oozes from {his} {hole}, {his} locked-up cock twitching in its cage."],
    held: ["{n} clenches around {his} {plug}, every drop of cum held deep inside, belly sloshing.", "The {plug} keeps {n} sealed up tight, {his} belly gurgling with all that cum.", "{n} whimpers, desperate to let go, but the {plug} holds all of it inside."],
    held_cage: ["{n}'s caged cock drips pitifully while the {plug} keeps every drop of cum sealed inside {his} {hole}."],
    plug_in: ["{n} whimpers as the {plug} sinks into {his} {hole}, sealing it shut.", "The {plug} slides into {n}'s {hole} and stays, stopping up every drop."],
    plug_out: ["{n} gasps as the {plug} slips free and cum floods out of {his} {hole}, spattering {his} thighs.", "The {plug} pops out of {n}'s {hole} and a thick, hot gush of cum runs down {his} legs.", "{n} shudders as {his} {plug} comes out, {his} {hole} gaping and spilling cum."],
    // ── being fucked (my body, my reactions) ──
    fuckin_butt: ["{t} pushes deep into {n}'s ass, each thrust rocking {him} forward.", "{n} moans as {t} pounds {his} ass, deep and slow.", "{t} grips {n}'s hips and fucks {his} ass hard, the slap of skin echoing.", "{n}'s ass clenches around {t} as {he} takes every inch."],
    fuckin_butt_cage: ["{t} fucks {n}'s ass and every thrust milks a string of precum from {his} caged cock.", "{n}'s cage clinks with each thrust while {t} pounds {his} ass, precum dripping from the bars.", "{t} drives into {n}'s ass, rubbing {his} prostate until {his} locked-up cock leaks helplessly."],
    fuckin_butt_free: ["{t} fucks {n}'s ass, {n}'s hard cock bouncing and dripping precum with every thrust.", "{n}'s cock leaks all over {his} belly as {t} pounds {his} prostate."],
    fuckin_vulva: ["{t} thrusts into {n}'s pussy, slick sounds filling the room.", "{n} gasps as {t} fills {his} pussy, hips rocking to meet each thrust.", "{t} fucks {n} deep, {n}'s wetness running down {his} thighs."],
    fuckin_stomach: ["{t} slides into {n}'s throat, {n} gagging around every inch.", "{n} chokes and drools around {t}, eyes watering."],
    fuckout_cock: ["{n} grinds deep into {t} with a groan, {his} cock throbbing and leaking inside.", "{n} fucks into {t} harder, {his} balls tightening with every thrust."],
    fuckout_strap: ["{n} drives the strap-on into {t}, {his} hips snapping forward.", "{n} fucks {t} with the strap-on, steady and deep."],
    // ── orgasms ──
    cum_self_plug: ["{n} arches and cums, the {plug} in {his} ass milking {him} as cum spurts across {his} belly."],
    cum_ruined: ["{n}'s cock twitches and spills a weak, ruined dribble, no relief at all.", "{n} whimpers as the orgasm is ruined, cum dribbling out uselessly."],
    cum_fucked_free: ["{n} cums untouched as {t} pounds {his} prostate, cum spurting over {his} belly.", "{n} shudders and cums hard while {t} keeps fucking {him}, ropes of cum landing across {his} chest."],
    cum_fucked_cage: ["{n} cums while {t} fucks {him}, {his} caged cock spasming and dribbling through the bars."],
    cum_cage_plug: ["{n} cums with a muffled cry, the {plug} milking {him} as cum oozes helplessly from {his} cage.", "The {plug} grinds {n}'s prostate and {his} caged cock dribbles out a ruined orgasm."],
    squirt_plug: ["{n} squirts around the {plug}, slick running out past the base and down {his} thighs.", "{n}'s pussy clamps on the {plug} and gushes, soaking {his} thighs."],
    squirt_fucked: ["{n} clamps down on {t} and cums, squirting around the cock inside {him}.", "{n} cries out and gushes while {t} keeps fucking {him}, soaking them both."],
    // ── toys ──
    toy_leak: ["{n}'s {toy} leaks {kind}, dripping down {his} thighs.", "A slow drizzle of {kind} oozes out around {n}'s {toy}."],
    toy_climax: ["{n}'s {toy} drives {him} over the edge, {his} body locking up in a helpless orgasm.", "{n} cries out as {his} {toy} forces a climax out of {him}."],
  });
  const more = (k, a) => { LINES[k] = (LINES[k] || []).concat(a); };
  more("precum_cage", ["A glistening thread of precum slips through the bars of {n}'s cage and swings from the tip.", "{n}'s caged cock swells against the steel, a wet bead sliding down between the bars.", "Precum pools inside {n}'s cage, trickling out in a slow, helpless drip.", "{n} shifts and the cage clinks; {his} trapped cock leaks a clear string onto {his} thigh."]);
  more("precum_free", ["{n}'s hard cock bobs, a long string of precum stretching from the tip as {he} squirms.", "A bead of precum slides down the head of {n}'s cock and drips off.", "{n}'s cock is rock hard and dripping, {his} thighs trembling with need."]);
  more("wet_belt", ["{n} rocks {his} hips in {his} belt, slick leaking out around the steel and shining on {his} thighs."]);
  more("wet_free", ["{n} squeezes {his} thighs together, but the wetness running down them gives {him} away."]);
  more("cum_self", ["{n} arches and cums, thick ropes landing across {his} chest and belly.", "{n} groans as {his} cock jerks and shoots, cum spilling over {his} fingers."]);
  more("cum_cage", ["{n}'s caged cock spasms behind the bars, cum dribbling out in a slow, unsatisfying ooze.", "{n} cries out as {he} cums in {his} cage, a messy trickle running down {his} balls."]);
  more("squirt", ["{n}'s orgasm hits and {he} squirts hard, spraying {his} thighs and the floor."]);
  Object.assign(LINES, {
    gape_fit_tight: ["{n}'s {hole} takes the {plug} easily, snug and sealed around it.", "The {plug} slides into {n}'s {hole} with barely a stretch, held in tight."],
    gape_fit_stretch: ["{n} groans as the {plug} stretches {his} {hole} wide, a deep, full stretch.", "{n}'s {hole} spreads around the {plug}, stretched and stuffed."],
    gape_fit_hard: ["{n}'s {hole} strains around the {plug}, aching as it is forced to open.", "{n} whimpers, {his} {hole} stretched to the limit around the {plug}."],
    gape_fit_hurts: ["{n} cries out as the oversized {plug} forces {his} {hole} open; it hurts.", "The {plug} is far too big for {n}'s {hole}, and {n} shakes, stretched past what {he} can take."],
    gape_ache: ["{n} shifts uncomfortably, {his} {hole} aching around the {plug}.", "The {plug} is too much for {n}'s {hole}; every movement aches."],
    gape_up: ["{n}'s {hole} has been stretched wider; it stays a little looser now.", "{n} feels {his} {hole} give for good, a size roomier than before."],
    gape_out: ["{n}'s {hole} stays stretched open after the {plug} comes out, slowly clenching shut.", "{n}'s {hole} winks open around nothing, gaping where the {plug} was."],
    gape_closed: ["{n}'s {hole} has tightened back up, snug again."],
    gape_idle: ["{n}'s well-used {hole} still gapes slightly, clenching shut a little at a time."],
    gape_idle_leak: ["{n}'s gaping {hole} winks open and shut, cum oozing out of it.", "Cum trickles from {n}'s stretched-out {hole}, which can't quite close."],
    fuckin_butt_tight: ["{t} has to work to push into {n}'s tight ass, {n} gasping as it gives way.", "{n}'s tight ass grips {t} like a vise with every thrust."],
    fuckin_butt_loose: ["{t} slides easily into {n}'s stretched ass, wet sounds filling the room.", "{n}'s loose ass takes {t} to the hilt without a struggle."],
    fuckin_vulva_tight: ["{t} pushes into {n}'s tight pussy, {n} gasping as it gives way.", "{n}'s tight pussy squeezes {t} with every thrust."],
    fuckin_vulva_loose: ["{t} sinks easily into {n}'s stretched pussy, slick sounds filling the room.", "{n}'s loose pussy takes {t} deep without a struggle."],
  });
  // ── 0.5.0: the act itself ({n} = the one doing it, {t} = the one taking it, {toy} = the toy's name) ──
  Object.assign(LINES, {
    act_cock_first: ["{n} lines up behind {t} and slowly pushes {his} cock into {t_his} {hole}.", "{n} presses the head of {his} cock against {t}'s {hole}, then sinks in inch by inch.", "{n} grabs {t}'s hips and slides {his} cock deep into {t_his} {hole} in one long push.", "{n} rubs {his} cock against {t}'s {hole} until it gives, then buries {himself} inside."],
    act_cock: ["{n} keeps fucking {t}'s {hole}, steady and deep.", "{n} rolls {his} hips, cock sliding in and out of {t}'s {hole}.", "{n} works {his} cock into {t}'s {hole} again and again."],
    act_cock_rough: ["{n} slams {his} cock into {t}'s {hole}, hard and fast.", "{n} pounds {t}'s {hole} without mercy, hips slapping against {t_him}.", "{n} grips {t} tight and fucks {t_his} {hole} rough and fast.", "{n} picks up the pace, ramming {t}'s {hole} until {t} can barely keep up."],
    act_strap_first: ["{n} buckles {his} strap-on tight and eases it into {t}'s {hole}.", "{n} presses the tip of {his} {toy} to {t}'s {hole} and slowly pegs {t_him}.", "{n} spreads {t} open and pushes {his} {toy} deep into {t_his} {hole}.", "{n} grinds {his} {toy} against {t}'s {hole} until it slips inside."],
    act_strap: ["{n} pegs {t} with long, slow strokes of {his} {toy}.", "{n} rocks {his} hips, the {toy} sliding in and out of {t}'s {hole}.", "{n} keeps {t} stuffed with {his} {toy}, thrusting steadily."],
    act_strap_rough: ["{n} pegs {t} hard, slamming {his} {toy} into {t_his} {hole}.", "{n} fucks {t}'s {hole} fast and rough with {his} {toy}.", "{n} grabs {t} by the hips and drives {his} {toy} in to the base, again and again."],
    act_strap_caged: ["{n}, caged and useless, straps on a {toy} instead and pushes it into {t}'s {hole}.", "{n}'s own cock stays locked away while {he} pegs {t}'s {hole} with a {toy}."],
    act_toy_first: ["{n} presses a {toy} against {t}'s {hole} and slowly works it inside.", "{n} slides the {toy} into {t}'s {hole}, twisting it in deeper.", "{n} teases {t}'s {hole} with the tip of a {toy}, then pushes it in."],
    act_toy: ["{n} fucks {t}'s {hole} with the {toy}, slow and deep.", "{n} pumps the {toy} in and out of {t}'s {hole}.", "{n} twists the {toy} inside {t}'s {hole}, working it around."],
    act_toy_rough: ["{n} rams the {toy} into {t}'s {hole}, hard and fast.", "{n} pounds {t}'s {hole} with the {toy} until {t} squirms.", "{n} jackhammers the {toy} into {t}'s {hole} without slowing down."],
    act_tentacle_first: ["A slick tentacle curls up {t}'s thigh and pushes into {t_his} {hole}.", "{n}'s tentacle prods at {t}'s {hole} and wriggles its way inside."],
    act_tentacle: ["The tentacle squirms deep in {t}'s {hole}, pulsing and twisting.", "{n}'s tentacle thrusts in and out of {t}'s {hole}, slick and relentless."],
    act_tentacle_rough: ["The tentacle swells and pounds {t}'s {hole} brutally fast.", "{n}'s tentacle forces itself deeper into {t}'s {hole}, thrashing."],
    act_throat_cock_first: ["{n} holds {t}'s head and slides {his} cock past {t_his} lips and down {t_his} throat.", "{n} pushes {his} cock into {t}'s mouth, all the way to the back of {t_his} throat."],
    act_throat_cock: ["{n} fucks {t}'s mouth, slow and deep.", "{n} slides {his} cock in and out of {t}'s throat."],
    act_throat_cock_rough: ["{n} grips {t}'s hair and fucks {t_his} throat hard, {t} gagging around {him}.", "{n} face-fucks {t} roughly, drool running down {t_his} chin."],
    act_throat_first: ["{n} pushes the {toy} past {t}'s lips and deep into {t_his} throat.", "{n} feeds {t} the {toy} inch by inch until {t} gags."],
    act_throat: ["{n} works the {toy} in and out of {t}'s mouth.", "{n} pushes the {toy} deeper down {t}'s throat."],
    act_throat_rough: ["{n} thrusts the {toy} down {t}'s throat roughly, {t} choking around it."],
    // ── leaking: bare (drip/drip_cage), clothed, belted ──
    drip_clothed: ["A dark wet patch spreads across {n}'s panties as cum seeps out of {his} {hole}.", "{n} shifts uncomfortably; cum is soaking through {his} clothes from {his} used {hole}.", "Cum leaks from {n}'s {hole} into {his} underwear, a sticky trickle running down {his} thigh.", "{n}'s clothes cling wetly between {his} legs as cum keeps oozing out of {him}."],
    drip_belt: ["Cum seeps out around the edges of {n}'s chastity belt and trickles down {his} thighs.", "{n} squirms in {his} belt as cum oozes out past the steel.", "A slow stream of cum leaks from under {n}'s chastity belt, glistening on {his} legs."],
    leak_after: ["{n} clenches, but a warm trickle of cum still escapes {his} {hole} and runs down {his} thigh.", "A thick dribble of fresh cum oozes back out of {n}'s {hole}.", "{n} shifts and cum starts leaking out of {his} freshly filled {hole}.", "{n}'s {hole} twitches, letting a slow string of cum spill out."],
    leak_after_clothed: ["A wet spot blooms on {n}'s clothes as the fresh load starts leaking out of {his} {hole}.", "{n} feels the cum seep out into {his} panties, warm and sticky.", "Cum soaks through {n}'s underwear only moments after {he} was filled."],
    leak_after_belt: ["Fresh cum leaks out around the edges of {n}'s chastity belt.", "{n}'s belt can't hold it all; cum seeps out from under the steel."],
  });
  // "they squirts" -> "they squirt": verbs after a neutral "they" lose their -s
  const THEY_VERBS = { shakes: "shake", squirts: "squirt", cums: "cum", squirms: "squirm", takes: "take", clenches: "clench", moves: "move", groans: "groan", gasps: "gasp", whimpers: "whimper",
    pegs: "peg", was: "were", feels: "feel", shifts: "shift", is: "are", has: "have", moans: "moan", cries: "cry", arches: "arch", melts: "melt", leans: "lean", pushes: "push", slides: "slide", sighs: "sigh", purrs: "purr", giggles: "giggle", yelps: "yelp", tries: "try", wiggles: "wiggle", winces: "wince", blushes: "blush", grinds: "grind", sinks: "sink", rubs: "rub", relaxes: "relax" };
  const THEY_RE = new RegExp("\\bthey (" + Object.keys(THEY_VERBS).join("|") + ")\\b", "gi");
  function fixThey(text, pr) {
    if (pr.he !== "they") return text;
    return text.replace(THEY_RE, (m, v) => m.slice(0, 5) + THEY_VERBS[v.toLowerCase()]);
  }
  function line(key, who, extra) {
    const arr = LINES[key]; if (!arr) return "";
    const C = charOf(who) || P(), pr = pronouns(C), x = extra || {};
    const T = x.t ? charOf(x.t) : null, tp = T ? pronouns(T) : { his: "their", him: "them" };
    const self = { he: "himself", she: "herself", they: "themself" }[pr.he] || "themself";
    return fixThey(pick(arr)      .replace(/\{n\}/g, nameOfC(C)).replace(/\{himself\}/g, self)
      .replace(/\{his_cap\}/g, pr.his.charAt(0).toUpperCase() + pr.his.slice(1))
      .replace(/\{his\}/g, pr.his).replace(/\{him\}/g, pr.him).replace(/\{he\}/g, pr.he)
      .replace(/\{t\}/g, T ? nameOfC(T) : x.tName || "someone").replace(/\{t_his\}/g, tp.his).replace(/\{t_him\}/g, tp.him)
      .replace(/\{hole\}/g, x.hole ? pick(HOLE_WORD[x.hole] || [x.hole]) : "hole")
      .replace(/\{amt\}/g, x.ml ? amountSay(x.ml) : "a load").replace(/\{area\}/g, x.area || "body")
      .replace(/\{plug\}/g, x.plug || "plug").replace(/\{toy\}/g, x.toy || "toy").replace(/\{kind\}/g, x.kind || "cum").replace(/\{by\}/g, x.by || "someone"), pr);
  }

  // ════════════════════════════════════════════════════════════════════════════════════════════════
  //  BODY: belly fullness, stretching, milk, pregnancy → numbers for the BnB Companion's drawing
  // ════════════════════════════════════════════════════════════════════════════════════════════════
  const HOLES = ["vulva", "butt", "stomach"];
  const STRETCH_RATE = { slow: 0.05, normal: 0.15, fast: 0.4 }, RECOVER = { none: 0, slow: 0.01, normal: 0.04 };
  const airTotal = () => Object.values(ST.belly.air).reduce((a, b) => a + (Number(b) || 0), 0);
  const liquidTotal = () => HOLES.reduce((a, h) => a + (ST.belly[h].ml || 0), 0);
  const bellyCap = () => Math.max(100, Number(S.bellyCap) || 2000) + (S.stretchOn ? ST.stretch : 0);
  const bellyFrac = () => (liquidTotal() + airTotal()) / bellyCap();
  function fillStage() { const f = bellyFrac(); return f >= 1 ? 4 : f >= 0.7 ? 3 : f >= 0.4 ? 2 : f >= 0.15 ? 1 : 0; }
  function pregProgress() { const p = ST.preg; return p ? clamp((now() - p.at) / Math.max(1, p.due - p.at), 0, 1) : 0; }
  function pregStage() { if (!ST.preg) return 0; const p = pregProgress(); return p >= 0.85 ? 4 : p >= 0.6 ? 3 : p >= 0.35 ? 2 : p >= 0.15 ? 1 : 0; }
  function ourBellyStage() {
    if (!S.on || !S.growBelly) return 0;
    const f = fillStage(), g = pregStage();
    let s = Math.max(f, g); if (f >= 2 && g >= 2) s++;
    if (S.stretchShow && S.stretchOn && ST.stretch >= Number(S.bellyCap) * 1) s = Math.max(s, 1);   // a well-stretched belly keeps a soft curve
    return clamp(s, 0, 4);
  }
  const milkCap = () => Math.max(50, Number(S.milkCap) || 800) * (1 + 0.25 * ST.breast.stretchCups);
  const lactating = () => S.lactation === "always" || ST.breast.lactUntil > now() || (S.lactation === "pregnancy" && ST.preg && pregProgress() >= 0.4) || toysLactate();
  function ourCups() {
    if (!S.on || !S.growChest) return 0;
    const milk = Math.round(clamp(ST.breast.milk / milkCap(), 0, 1.25) * Number(S.maxMilkCups));
    const preg = ST.preg ? Math.round(pregProgress() * 2) : 0;
    return clamp(milk + Math.floor(ST.breast.stretchCups) + preg, 0, 8);
  }

  function addToHole(h, ml, by, kind) {
    if (!(ml > 0)) return;
    const x = ST.belly[h]; x.ml += ml;
    x.by[by] = (x.by[by] || 0) + ml;
    x.kind[kind || "cum"] = (x.kind[kind || "cum"] || 0) + ml;
  }
  function scaleHole(h, ml) {
    const x = ST.belly[h]; ml = Math.max(0, ml);
    if (ml < 0.5) { x.ml = 0; x.by = {}; x.kind = {}; return; }
    const f = x.ml > 0 ? ml / x.ml : 0;
    for (const k of Object.keys(x.by)) x.by[k] *= f;
    for (const k of Object.keys(x.kind)) x.kind[k] *= f;
    x.ml = ml;
  }
  const mainKind = (h) => { const k = ST.belly[h].kind; let best = "cum", n = 0; for (const [a, b] of Object.entries(k)) if (b > n) { n = b; best = a; } return best; };

  // ── leaks for the Companion's mess painter ──
  function leakMess(mess, areas, amount) {
    try { W.dispatchEvent(new CustomEvent("farmhand-dispensary", { detail: { type: "leak", mess, areas, amount } })); } catch (e) { /* fine */ }
  }
  const MESS_KIND = (k) => (["cum", "milk", "slime", "honey", "piss"].includes(k) ? k : k === "water" ? "slime" : "cum");
  // ── leak lines (0.5.0): what's over the hole decides the line; only a plug stops it ──
  function coverOf(C, h) {
    if (plugged(C, h)) return "plug";
    if (chastity(C).belt) return "belt";
    if (inv(C, "Panties") || inv(C, "ClothLower")) return "clothed";
    return "bare";
  }
  const fluidSwap = (text, kind) => (!kind || kind === "cum" ? text : text.replace(/\bcum\b/g, kind).replace(/\bCum\b/g, kind.charAt(0).toUpperCase() + kind.slice(1)));
  function lineKey(base, variants) { for (const v of variants || []) if (v && LINES[base + "_" + v]) return base + "_" + v; return LINES[base] ? base : ""; }
  // says a leak line for hole h ("drip" passive, "leak_after" right after a load). Returns the key used, or "" if held in.
  function leakLine(h, base, ml) {
    const C = P(), cov = coverOf(C, h); if (cov === "plug") return "";
    const caged = hasPenis(C) && chastity(C).cage, kind = mainKind(h);
    const key = lineKey(base, cov === "bare" ? [caged ? "cage" : null] : [cov]); if (!key) return "";
    say(fluidSwap(line(key, me(), { hole: h, kind }), kind), { ambient: true });
    leakMess(MESS_KIND(kind), ["thighs"], clamp((ml || 40) / 150, 0.5, 1.5));
    return key;
  }
  const afterLeakT = {};
  function leakSoon(h) {
    if (h !== "vulva" && h !== "butt") return;
    clearTimeout(afterLeakT[h]);
    afterLeakT[h] = setTimeout(() => {
      try {
        const x = ST.belly[h]; if (!S.on || !(x.ml > 20) || plugged(P(), h)) return;
        const out = x.ml * 0.08; scaleHole(h, x.ml - out);
        if (leakLine(h, "leak_after", out)) { save(); bridgeNudge(); }
      } catch (e) { oops("leak", e); }
    }, rnd(20, 60) * 1000);
  }

  // ════════════════════════════════════════════════════════════════════════════════════════════════
  //  CRAFTED TOYS (worn on you). Keywords in the crafted item's name/description give it abilities.
  // ════════════════════════════════════════════════════════════════════════════════════════════════
  const TOY_WORDS = {
    inflate: /inflat|expand|swell|balloon|pump(?:s|ing)? up|grow(?:s|ing)? inside/,
    squirt: /squirt|(?<!auto )inject(?!or)|spray|ejaculat|flood|cum(?:s|ming)? inside|pump(?:s|ing)? (?:cum|milk|slime|water|honey)|fill(?:s|ing)? (?:you|her|him|them)/,
    vibe: /vibrat|buzz|\bvibe/,
    thrust: /thrust|\bmov(?:e|es|ing)\b|wriggl|squirm|piston|fuck(?:ing)? machine|grind|writh/,
    arouse: /aphrodis|arous|tease|teasing|edging/,
    pump: /milker|milking|breast pump|nipple pump|suction|suck(?:s|ing)? (?:milk|nipples?)/,
    lactate: /lactat|let ?down|milk ?inducing|hucow/,
    breed: /breed|impregnat|fertil|virile|potent/,
    auto: /\bauto\b(?! ?inject)|automatic|random|possessed|timer|on its own|by itself/,
    leak: /leaky|leaking|\bleaks?\b|drool|dribbl|ooz(?:e|es|ing)|dripping|\bdrips\b/,   // bare "drip" is Dispensary gear (an IV drip), not a leak
    climax: /forced orgasm|force orgasm|forces? (?:an? )?(?:orgasm|climax)|makes? (?:you|her|him|them) (?:cum|climax)|orgasm trigger/,
  };
  const KIND_WORDS = [["milk", /\bmilk/], ["slime", /\bslime|\bgoo(?:ey|y)?\b|\booze\b|\booz(?:es|ing)\b/], ["honey", /\bhoney|\bsyrup/], ["water", /\bwater|\benema/], ["piss", /\bpiss|\bpee(?:s|ing)?\b|\burine\b/], ["cum", /\bcum|\bseed|\bsemen|\bspunk|\bloads?\b/]];
  const kindOf = (t) => { for (const [k, re] of KIND_WORDS) if (re.test(t)) return k; return "cum"; };
  const powerOf = (t) => (/\b(?:brutal|cruel|max|maximum|extreme|relentless)\b/.test(t) ? 3 : /\b(?:strong|hard|rough|intense)\b/.test(t) ? 2 : 1);
  const HOLE_OF_GROUP = { ItemVulva: "vulva", ItemButt: "butt", ItemMouth: "stomach", ItemMouth2: "stomach", ItemMouth3: "stomach", ItemNipples: "breast", ItemBreast: "breast", ItemPelvis: "vulva", ItemTorso: "stomach", ItemVulvaPiercings: "vulva" };
  function toyFromItem(it) {
    const t = craftText(it); if (!t) return null;
    const a = {}; for (const [k, re] of Object.entries(TOY_WORDS)) if (re.test(t)) a[k] = true;
    // "stops leaking" must not make a plug leak: strip those phrases before testing the leak words
    a.leak = TOY_WORDS.leak.test(t.replace(/(?:stop(?:s|ping)?|prevent(?:s|ing)?|no|never|without|won'?t) (?:\w+ ){0,2}leak\w*/g, " "));
    if (!a.leak) delete a.leak;
    if (!a.inflate && !a.squirt && !a.vibe && !a.thrust && !a.arouse && !a.pump && !a.lactate && !a.leak && !a.climax) return null;
    const g = it.Asset.Group.Name;
    return {
      key: g, group: g, hole: HOLE_OF_GROUP[g] || "stomach", label: String(it.Craft.Name || it.Asset.Description || it.Asset.Name).slice(0, 40),
      crafter: Number(it.Craft.MemberNumber) || 0, a, power: powerOf(t), kind: kindOf(t),
      ml: parseAmount(t, 250), max: parseAmount((/up to ([^|,.]+)/.exec(t) || [])[1], Number(S.bellyCap) || 2000),
    };
  }
  let toyCache = [], toyCacheAt = 0;
  function myToys() {
    if (now() - toyCacheAt < 3000) return toyCache;
    toyCacheAt = now();
    toyCache = ((P() && P().Appearance) || []).filter((it) => it && it.Craft && it.Asset && it.Asset.Group).map(toyFromItem).filter(Boolean);
    return toyCache;
  }
  const toysLactate = () => myToys().some((t) => t.a.lactate);
  const toyActs = (t) => [t.a.inflate && "inflate", t.a.inflate && "deflate", t.a.squirt && "squirt", t.a.vibe && "buzz", t.a.thrust && "thrust", t.a.pump && "pump", t.a.leak && "leak", t.a.climax && "climax"].filter(Boolean);

  function toyAct(t, act, by) {
    if (!t || !S.on) return false;
    const byName = by && by !== me() ? nameOf(by) : "";
    const tail = byName ? line("toy_by", me(), { by: byName }) : "";
    const X = { toy: t.label };
    switch (act) {
      case "inflate": {
        if (!S.allowInflate || !t.a.inflate) return false;
        const cur = ST.belly.air[t.key] || 0, step = Math.max(100, Math.round(t.ml * (0.6 + 0.4 * t.power)));
        if (cur >= t.max) { local("Your " + t.label + " is already pumped as far as it goes."); return false; }
        ST.belly.air[t.key] = Math.min(t.max, cur + step);
        say(line("toy_inflate", me(), X) + tail); addArousal(4 * t.power); break;
      }
      case "deflate": {
        if (!t.a.inflate || !ST.belly.air[t.key]) return false;
        ST.belly.air[t.key] = Math.max(0, ST.belly.air[t.key] - Math.max(100, t.ml));
        if (!ST.belly.air[t.key]) delete ST.belly.air[t.key];
        say(line("toy_deflate", me(), X) + tail); break;
      }
      case "squirt": {
        if (!t.a.squirt) return false;
        if (t.hole === "breast") { ST.breast.milk += t.ml; say(line("toy_squirt", me(), Object.assign(X, { ml: t.ml, kind: t.kind })) + tail); break; }
        receiveInside(t.hole, t.ml, t.a.breed ? (t.crafter || by || 0) : 0, t.kind, { quiet: true, potent: !!t.a.breed, sireName: t.a.breed ? (nameOf(t.crafter) || "the toy") : "" });
        say(line("toy_squirt", me(), Object.assign(X, { ml: t.ml, kind: t.kind })) + tail); addArousal(6 * t.power); break;
      }
      case "leak": {
        if (!t.a.leak) return false;
        say(line("toy_leak", me(), Object.assign(X, { kind: t.kind })) + tail, { ambient: !by });
        leakMess(MESS_KIND(t.kind), ["thighs"], clamp(0.5 * t.power, 0.5, 2)); addArousal(2); break;
      }
      case "climax": {
        if (!t.a.climax) return false;
        say(line("toy_climax", me(), X) + tail); addArousal(100); break;
      }
      case "buzz": if (!t.a.vibe && !t.a.arouse) return false; say(line("toy_buzz", me(), X) + tail, { ambient: !by }); addArousal(8 * t.power); break;
      case "thrust": if (!t.a.thrust) return false; say(line("toy_thrust", me(), X) + tail, { ambient: !by }); addArousal(12 * t.power); break;
      case "pump": {
        if (!t.a.pump) return false;
        const took = Math.min(ST.breast.milk, 60 * t.power + rnd(0, 60));
        ST.breast.milk -= took; ST.stats.milked += took;
        if (!lactating() && Math.random() < 0.15) ST.breast.lactUntil = Math.max(ST.breast.lactUntil, now() + 6 * HOUR);   // pumping can bring milk in
        say(line("toy_pump", me(), X) + tail + (took > 5 ? " (" + amountSay(took) + ")" : ""), { ambient: !by }); addArousal(3 * t.power); break;
      }
      default: return false;
    }
    save(); bridgeNudge(); helloSoon();
    return true;
  }

  // ════════════════════════════════════════════════════════════════════════════════════════════════
  //  RECEIVING: loads inside, loads on you, squirts on you, milking
  // ════════════════════════════════════════════════════════════════════════════════════════════════
  function receiveInside(hole, ml, sire, kind, o) {
    o = o || {};
    hole = HOLES.includes(hole) ? hole : "stomach";
    ml = clamp(Number(ml) || 0, 1, 40000);
    const cap = bellyCap(), before = liquidTotal() + airTotal();
    addToHole(hole, ml, sire || 0, kind);
    if (kind === "cum" || !kind) { ST.stats.loadsIn++; ST.stats.mlTaken += ml; }
    if (hole === "stomach") ST.stats.swallowed += ml;
    if (!o.quiet) say(line("filled", me(), { hole, ml }), { ambient: true });
    // overfilling: spill out of an open hole, strain (and stretch) against a plug
    const after = liquidTotal() + airTotal();
    if (after > cap * 1.25 && hole !== "stomach") {
      if (plugged(P(), hole)) { say(line("overfill_plug", me(), { hole })); ST.stats.overfills++; }
      else {
        const spill = Math.min(ST.belly[hole].ml, after - cap * 1.25);
        scaleHole(hole, ST.belly[hole].ml - spill);
        say(line("overfill_spill", me(), { hole })); leakMess(MESS_KIND(kind), ["thighs"], clamp(spill / 400, 0.6, 3));
      }
    } else if (hole === "stomach" && after > cap * 1.6) scaleHole("stomach", Math.max(0, ST.belly.stomach.ml - (after - cap * 1.6)));
    else if (after > cap && before <= cap) ST.stats.overfills++;
    // stage changes get a line of their own
    stageLine();
    leakSoon(hole);
    // breeding
    if (hole === "vulva" && (o.potent !== false) && (kind === "cum" || o.potent)) tryConceive(sire, o.sireName);
    save(); bridgeNudge(); helloSoon();
  }
  function receiveOn(areas, ml, kind) {
    ST.stats.loadsOn++; ST.stats.mlOn += Number(ml) || 0;
    for (const a of (areas && areas.length ? areas : ["chest"])) ST.stats.byArea[a] = (ST.stats.byArea[a] || 0) + 1;
    leakMess(MESS_KIND(kind || "cum"), areas && areas.length ? areas : ["chest"], clamp((ml || 100) / 150, 0.6, 3));
    save();
  }
  function tryConceive(sire, sireName) {
    if (!S.allowBreed || !S.fertile || S.contraception || ST.preg || !hasVagina(P())) return;
    if (sire && sire !== me() && !allowed(sire)) return;
    if (Math.random() * 100 >= clamp(Number(S.conceiveChance) || 0, 0, 100)) return;
    const n = 1 + Math.floor(Math.random() * clamp(Number(S.litterMax) || 1, 1, 6));
    ST.preg = { sire: sire || 0, sireName: sireName || (sire ? nameOf(sire) : "unknown"), at: now(), due: now() + clamp(Number(S.pregDays) || 3, 0.05, 60) * DAY, n };
    ST.stats.bred++; statLog("Bred by " + (ST.preg.sireName || "someone") + (n > 1 ? " (" + n + ")" : ""));
    say(line("conceive", me()), { private: true });
    log("conceived", ST.preg);
  }
  let lastStage = -1, lastPregStage = -1;
  function stageLine() {
    const f = fillStage();
    if (f > lastStage && lastStage >= 0 && f >= 1) say(line("full" + f, me()), { ambient: f < 3 });
    lastStage = f;
  }

  // ════════════════════════════════════════════════════════════════════════════════════════════════
  //  THE CLOCK: draining, digesting, milk, stretch, pregnancy, ambient lines, auto toys
  // ════════════════════════════════════════════════════════════════════════════════════════════════
  // ════════════════════════════════════════════════════════════════════════════════════════════════
  //  HOLE STRETCHING (ass + pussy): worn toys open the hole to their size, use trains it, time recovers it.
  //  open = how wide it is right now; trained = its usual size (the part that only slowly comes back). Scale 1-10.
  // ════════════════════════════════════════════════════════════════════════════════════════════════
  const HOLE2 = ["butt", "vulva"];
  const GAPE_TRAIN = { slow: 0.02, normal: 0.05, fast: 0.15 };            // fraction of the gap closed per hour
  const GAPE_RECOVER = { none: 0, slow: 0.25, normal: 0.75, fast: 2 };  // sizes per day
  const gapeLabel = (v) => (v < 2.5 ? "tight" : v < 4.5 ? "snug" : v < 6.5 ? "relaxed" : v < 8.5 ? "loose" : "gaping");
  const holeName = (h) => (h === "butt" ? "Ass" : "Pussy");
  function toySize(it) {
    const nm = String((it.Asset && it.Asset.Name) || "") + " " + String((it.Asset && it.Asset.Description) || ""), ct = craftText(it);
    let s = 3;
    if (/dildo|cock|phallus|shaft|knot|fist/i.test(nm)) s = 5;
    else if (/bead|egg|bullet|ben ?wa|jewel|gem/i.test(nm)) s = 2;
    if (/inflat|pump/i.test(nm)) s = 2 + (Number(it.Property && it.Property.InflateLevel) || 0) * 1.5;
    const txt = nm.toLowerCase() + " " + ct;
    if (/tiny|mini|small|slim|thin/.test(txt)) s -= 1.5;
    if (/\b(?:big|large|thick|wide|xl|fat)\b/.test(txt)) s += 1.5;
    if (/huge|giant|massive|\bxxl\b/.test(txt)) s += 2.5;
    if (/monster|colossal|enormous/.test(txt)) s += 4;
    const ex = /\bsize ?(\d+(?:\.\d+)?)\b/.exec(ct); if (ex) s = Number(ex[1]);
    return { size: clamp(s, 1, 10), trainer: /train|stretch|gaper|dilat|widen|gape/.test(ct), cruel: /cruel|sadist|brutal/.test(ct) };
  }
  const looseness = (h) => (S.gapeOn && ST.gape[h] ? 1 + Math.max(0, ST.gape[h].open - 3) * 0.25 : 1);   // loose holes leak faster
  const ourAssStep = () => (S.gapeOn && S.gapeFeed ? clamp(Math.floor((ST.gape.butt.trained - 3) / 2), 0, 3) : 0);
  const gapeSeen = { butt: null, vulva: null }, gapeName = {}, hurtNext = {}, gapeUseAt = {};
  function fitLine(h, sz) {
    const d = sz.size - ST.gape[h].trained;
    let key = sz.cruel || d > 3.5 ? "gape_fit_hurts" : d > 2 ? "gape_fit_hard" : d > 0.5 ? "gape_fit_stretch" : "gape_fit_tight";
    if (!S.gapeHurt && key === "gape_fit_hurts") key = "gape_fit_hard";
    say(line(key, me(), { hole: h, plug: plugLabel(P(), h) }), { ambient: true });
    if (key === "gape_fit_stretch") addArousal(2); else if (key === "gape_fit_hurts") addArousal(-6);
  }
  function gapeTick(dtH) {
    if (!S.gapeOn) return;
    const C = P(), tr = GAPE_TRAIN[S.gapeTrain] || 0.05, openSp = Number(S.gapeOpenSpeed) || 6, closeSp = Number(S.gapeCloseSpeed) || 1.5;
    for (const h of HOLE2) {
      if (h === "vulva" && !hasVagina(C)) continue;
      const g = ST.gape[h], it = plugItem(C, h), sz = it ? toySize(it) : null;
      if (sz) {
        g.at = now(); gapeName[h] = plugLabel(C, h);
        const key = gapeName[h] + "|" + sz.size.toFixed(1);
        if (gapeSeen[h] !== key) { const had = gapeSeen[h] !== null; gapeSeen[h] = key; if (had) fitLine(h, sz); }
        if (g.open < sz.size) g.open = Math.min(sz.size, g.open + openSp * dtH);
        else if (g.open > Math.max(sz.size, g.trained)) g.open = Math.max(sz.size, g.trained, g.open - closeSp * dtH);
        const gap = g.open - g.trained;
        if (gap > 0.3) {
          const before = Math.floor(g.trained);
          g.trained = Math.min(10, g.open, g.trained + tr * (sz.trainer ? 2 : 1) * (sz.cruel ? 1.5 : 1) * gap * dtH);
          if (Math.floor(g.trained) > before) say(line("gape_up", me(), { hole: h }), { ambient: true });
        }
        const d = sz.size - g.trained;
        if (S.gapeHurt && (d > 3.5 || (sz.cruel && d > 1)) && now() >= (hurtNext[h] || 0)) {
          hurtNext[h] = now() + rnd(6, 12) * MIN;
          say(line("gape_ache", me(), { hole: h, plug: gapeName[h] }), { ambient: true }); addArousal(-4);
        }
      } else {
        if (gapeSeen[h]) { gapeSeen[h] = ""; if (g.open >= 5) { say(line("gape_out", me(), { hole: h, plug: gapeName[h] || "toy" }), { ambient: true }); g.wide = g.open > g.trained + 0.5; } }
        else if (gapeSeen[h] === null) gapeSeen[h] = "";
        if (g.open > g.trained) {
          g.open = Math.max(g.trained, g.open - closeSp * dtH);
          if (g.wide && g.open <= g.trained + 0.3) { g.wide = false; say(line("gape_closed", me(), { hole: h }), { ambient: true }); }
        }
        if (now() - (g.at || 0) > 6 * HOUR) { const r = GAPE_RECOVER[S.gapeRecover] || 0; if (r && g.trained > 1) g.trained = Math.max(1, g.trained - r * dtH / 24); }
        if (g.open < g.trained) g.open = g.trained;
      }
      if (g.open >= 5 && g.open > g.trained + 0.5) g.wide = true;
    }
  }
  // a cock or strap-on in you: opens the hole to its size at once and trains a little for every 20 s of use
  function gapeUse(h, size) {
    if (!S.gapeOn || (h !== "butt" && h !== "vulva") || (h === "vulva" && !hasVagina(P()))) return;
    const g = ST.gape[h], t = now();
    if (t - (gapeUseAt[h] || 0) < 20000) return;
    gapeUseAt[h] = t; g.at = t; g.open = Math.max(g.open, clamp(size, 1, 10));
    const gap = g.open - g.trained;
    if (gap > 0.3) g.trained = Math.min(10, g.open, g.trained + (GAPE_TRAIN[S.gapeTrain] || 0.05) * gap * (20000 / HOUR));
  }
  function gapeStatus() { return HOLE2.map((h) => "\n" + holeName(h) + ": open " + ST.gape[h].open.toFixed(1) + " (" + gapeLabel(ST.gape[h].open) + "), trained " + ST.gape[h].trained.toFixed(1) + " (" + gapeLabel(ST.gape[h].trained) + ")").join(""); }
  function gapeClose(full) { for (const h of HOLE2) { const g = ST.gape[h]; if (full) g.trained = 1; g.open = g.trained; g.wide = false; } save(); }

  // plug in / plug out: pulling a plug lets most of what it held rush out
  const plugSeen = { vulva: null, butt: null }, plugNames = {};
  function plugWatch() {
    for (const h of ["vulva", "butt"]) {
      const is = plugged(P(), h), was = plugSeen[h];
      plugSeen[h] = is;
      if (is) plugNames[h] = plugLabel(P(), h);
      if (was === null || !S.plugLines) continue;
      if (!was && is && !S.gapeOn) say(line("plug_in", me(), { hole: h, plug: plugNames[h] }), { ambient: true });
      else if (was && !is && ST.belly[h].ml > 20) {
        say(line("plug_out", me(), { hole: h, plug: plugNames[h] || "plug" }));
        leakMess(MESS_KIND(mainKind(h)), ["thighs"], clamp(ST.belly[h].ml / 300, 0.8, 3));
        scaleHole(h, ST.belly[h].ml * 0.4);
        save(); bridgeNudge();
      }
    }
  }
  let nextAmbient = now() + 3 * MIN, nextDrip = 0, dripAcc = 0, toyNext = {}, leakNext = {}, greeted = false;
  const toyKnown = new Set();
  function tick() {
    if (!S.on || !P()) return;
    const t = now(), dtMs = ST.lastTick ? clamp(t - ST.lastTick, 0, 12 * HOUR) : 5000, dtH = dtMs / HOUR;
    ST.lastTick = t;
    try { const cg = chastity(P()); if (cg.cage) ST.stats.ms.cage += dtMs; if (cg.belt) ST.stats.ms.belt += dtMs; if (plugItem(P(), "butt") || plugItem(P(), "vulva")) ST.stats.ms.plug += dtMs; } catch (e) { /* fine */ }
    plugWatch();
    gapeTick(dtH);
    // drain the holes (a plug holds it in), digest the stomach
    for (const h of ["vulva", "butt"]) {
      const x = ST.belly[h]; if (!(x.ml > 0) || plugged(P(), h)) continue;
      const keep = Math.pow(0.5, dtMs / (Math.max(1, Number(S.drainHalfLife) || 40) * MIN / looseness(h)));
      const out = x.ml * (1 - keep); scaleHole(h, x.ml * keep); dripAcc += out;
      // (0.4.x skipped this line whenever you wore anything below and threw the leak away: now clothes change the line)
      if (dripAcc >= 25 && t >= nextDrip) {
        nextDrip = t + rnd(4, 9) * MIN;
        if (leakLine(h, "drip", dripAcc)) dripAcc = 0;
      }
    }
    if (ST.belly.stomach.ml > 0) scaleHole("stomach", ST.belly.stomach.ml * Math.pow(0.5, dtMs / (Math.max(1, Number(S.digestHalfLife) || 180) * MIN)));
    // drop inflation from toys that came off
    const worn = new Set(myToys().map((x) => x.key));
    for (const k of Object.keys(ST.belly.air)) if (!worn.has(k)) delete ST.belly.air[k];
    // stretching and recovering
    const base = Math.max(100, Number(S.bellyCap) || 2000), frac = bellyFrac();
    if (S.stretchOn && frac > 1) {
      const was = ST.stretch;
      ST.stretch = Math.min(base * 3, ST.stretch + base * (STRETCH_RATE[S.stretchRate] || 0.15) * (frac - 1) * dtH);
      if (Math.floor(was / (base * 0.25)) < Math.floor(ST.stretch / (base * 0.25))) say(line("stretch", me()));
    } else if (ST.stretch > 0 && frac < 0.5) ST.stretch = Math.max(0, ST.stretch - base * (RECOVER[S.stretchRecover] || 0) * dtH);
    // milk
    if (S.lactation !== "off" && lactating()) {
      ST.breast.milk += (Number(S.milkRate) || 80) * dtH;
      const cap = milkCap();
      if (ST.breast.milk > cap) {
        if (nipsBare(P()) && Math.random() < 0.1) { const out = (ST.breast.milk - cap) * 0.5; ST.breast.milk -= out; say(line("milk_leak", me()), { ambient: true }); leakMess("milk", ["chest"], clamp(out / 100, 0.5, 2)); }
        if (ST.breast.milk > cap * 1.1 && ST.breast.stretchCups < (Number(S.maxStretchCups) || 0)) ST.breast.stretchCups = Math.min(Number(S.maxStretchCups), ST.breast.stretchCups + 0.25 * dtH);
        ST.breast.milk = Math.min(ST.breast.milk, cap * 1.25);
      }
    } else if (ST.breast.milk > 0) ST.breast.milk = Math.max(0, ST.breast.milk - 40 * dtH);   // not lactating: it dries up
    // pregnancy
    if (ST.preg) {
      const g = pregStage();
      if (g > lastPregStage && lastPregStage >= 0 && g >= 1) say(line("preg" + g, me()), { ambient: true });
      lastPregStage = g;
      if (t >= ST.preg.due) birth();
    } else lastPregStage = 0;
    // ambient arousal lines (chastity aware)
    if (S.ambient && t >= nextAmbient) {
      nextAmbient = t + Math.max(2, Number(S.ambientEvery) || 8) * MIN * rnd(0.7, 1.3);
      const A = arousal(), c = chastity(P()), hi = A && Number(A.Progress) >= 60;
      const opts = [], Pl = P(), bp = plugged(Pl, "butt"), vp = plugged(Pl, "vulva") && !c.belt;
      if (hi && hasPenis(Pl)) opts.push([c.cage ? (bp ? "precum_cage_plug" : "precum_cage") : (bp ? "precum_free_plug" : "precum_free"), { plug: plugLabel(Pl, "butt"), hole: "butt" }]);
      if (hi && hasVagina(Pl)) opts.push([c.belt ? "wet_belt" : vp ? "wet_plug" : bp ? "wet_butt_plug" : "wet_free", { plug: plugLabel(Pl, vp ? "vulva" : "butt"), hole: vp ? "vulva" : "butt" }]);
      for (const h of ["vulva", "butt"]) if (S.plugLines && plugged(Pl, h) && ST.belly[h].ml >= 150) opts.push([c.cage && hasPenis(Pl) ? "held_cage" : "held", { hole: h, plug: plugLabel(Pl, h) }]);
      for (const h of ["vulva", "butt"]) if (S.gapeOn && ST.gape[h].open >= 6 && !plugged(Pl, h) && holeExposed(Pl, h) && (h === "butt" || hasVagina(Pl))) opts.push([ST.belly[h].ml > 20 ? "gape_idle_leak" : "gape_idle", { hole: h }]);
      if (fillStage() >= 2) opts.push(["slosh", {}]);
      if (lactating() && ST.breast.milk > milkCap() * 0.8) opts.push(["milk_full", {}]);
      if (opts.length) { const [k, x] = pick(opts); say(line(k, me(), x), { ambient: true }); }
    }
    // toys that work on their own
    for (const ty of myToys()) {
      if (!ty.a.auto) continue;
      if (!toyNext[ty.key]) { toyNext[ty.key] = t + rnd(15, 40) * 1000; continue; }
      if (t < toyNext[ty.key]) continue;
      toyNext[ty.key] = t + Math.max(0.5, Number(S.autoEvery) || 3) * MIN * rnd(0.6, 1.4) / ty.power;
      const acts = toyActs(ty).filter((a) => (a !== "deflate" || Math.random() < 0.3) && a !== "climax" && a !== "leak");
      if (acts.length) toyAct(ty, pick(acts), 0);
    }
    for (const k of Object.keys(toyNext)) if (!worn.has(k)) delete toyNext[k];
    // tell the wearer what was found (only they see it), plus one "running" note per session
    if (!greeted && local("BnB Playmates v" + VERSION + " is running. /pm for commands, /pm toys for your crafted toys, /pm debug if something doesn't work.")) greeted = true;
    const sigs = new Set(myToys().map((x) => x.key + ":" + x.label));
    for (const x of myToys()) {
      const sg = x.key + ":" + x.label; if (toyKnown.has(sg)) continue;
      if (local("Found your " + x.label + " (" + x.group + "): " + toyActs(x).join(", ") + "." + (x.a.auto ? " It acts on its own: first within a minute, then about every " + (Number(S.autoEvery) || 3) + " min." : "") + " /pm toys lists buttons.")) toyKnown.add(sg);
    }
    for (const sg of [...toyKnown]) if (!sigs.has(sg)) toyKnown.delete(sg);
    // toys that leak on their own
    for (const ty of myToys()) {
      if (!ty.a.leak) continue;
      if (!leakNext[ty.key]) { leakNext[ty.key] = t + rnd(1, 4) * MIN; continue; }
      if (t < leakNext[ty.key]) continue;
      leakNext[ty.key] = t + rnd(3, 8) * MIN / ty.power;
      toyAct(ty, "leak", 0);
    }
    bridgeTick();
    if (t - (ST.savedAt || 0) > MIN) { ST.savedAt = t; save(); }
  }
  function birth() {
    const p = ST.preg; if (!p) return;
    ST.stats.births += p.n || 1; statLog("Gave birth" + (p.n > 1 ? " to " + p.n : "") + " (sire " + (p.sireName || "unknown") + ")"); ST.preg = null;
    ST.breast.lactUntil = Math.max(ST.breast.lactUntil, now() + 3 * DAY);
    if (S.stretchOn) ST.stretch = Math.min(Number(S.bellyCap) * 3, ST.stretch + Number(S.bellyCap) * 0.3);
    say(line("birth", me()) + (p.n > 1 ? " (" + p.n + " of them!)" : ""));
    local("Birth recorded. Sire: " + (p.sireName || "unknown") + ".");
    save(); bridgeNudge();
  }

  // ════════════════════════════════════════════════════════════════════════════════════════════════
  //  HEARING THE ROOM: activities, orgasms, and other Playmates scripts
  // ════════════════════════════════════════════════════════════════════════════════════════════════
  const peers = new Map();             // member number → { ver, at, toys, stage, cups, name }
  let lastOut = null;                  // what I'm doing to someone: { target, hole, strap, kind, ml, potent, at }
  const lastIn = new Map();            // who's doing it to me: mn → { hole, cum, strap, kind, ml, at }
  const mouthOnMe = new Map();         // mn → when they last licked/kissed my vulva
  const pendingInfer = new Map();      // mn → timeout
  let nextFinish = null;               // { mode: "on", area } set by command

  const PEN_HOLE = { ItemVulva: "vulva", ItemButt: "butt", ItemMouth: "stomach", ItemMouth2: "stomach", ItemMouth3: "stomach" };
  const CUM_TOY = /cum|ejaculat|squirt|breed|seed|load|spurt/;
  // the game's own penetrating assets (same list as BnB's shared/holes.js USE_ASSET) and words that make a crafted item one
  const PEN_ASSETS = { Penis: 3, SmallDildo: 2, LargeDildo: 4, StraponPanties: 3, StrapOnSmooth: 3, StrapOnStuds: 3, Tentacles: 4, UnicornHorn: 3, DildocornHorn: 4, GrilledSausage: 2, DildoGag: 3 };
  const PEN_WORD = /dildo|strap ?on|phallus|\bcock\b|penis|tentacle|vibrator|\bknot/;
  function dictGet(D, k) { const e = (Array.isArray(D) ? D : []).find((x) => x && x[k] != null); return e ? e[k] : null; }
  const dictTag = (D, tag, field) => { const e = (Array.isArray(D) ? D : []).find((x) => x && x.Tag === tag); return e ? e[field] : null; };
  function activityFacts(data) {
    const D = Array.isArray(data.Dictionary) ? data.Dictionary : [];
    // the usual shape is { ActivityName }, { SourceCharacter }, { TargetCharacter }, { FocusGroupName }; older tagged entries
    // and the message text ("ChatOther-ItemButt-PenetrateSlow") are read as a fallback
    const cm = /^Chat(?:Other|Self)-(\w+)-(\w+)/.exec(String(data.Content || ""));
    const name = String(dictGet(D, "ActivityName") || dictTag(D, "ActivityName", "Text") || (cm ? cm[2] : "") || "");
    const src = Number(dictGet(D, "SourceCharacter")) || Number(dictTag(D, "SourceCharacter", "MemberNumber")) || Number(data.Sender) || 0;
    let tgt = Number(dictGet(D, "TargetCharacter")) || Number(dictTag(D, "TargetCharacter", "MemberNumber")) || 0;
    if (!tgt && cm && /^ChatSelf/.test(String(data.Content))) tgt = src;
    const grp = String(dictGet(D, "FocusGroupName") || (cm ? cm[1] : "") || "");
    const A = D.find((x) => x && x.Tag === "ActivityAsset");
    return { name, src, tgt, grp, assetName: A ? String(A.AssetName || "") : "", assetGroup: A ? String(A.GroupName || "") : "", craftName: A ? String(A.CraftName || "") : "" };
  }
  // what's penetrating: a real penis, a strap-on, a toy or a tentacle (a crafted one with cum words can cum too)
  function penOf(f) {
    const hole = PEN_HOLE[f.grp]; if (!hole) return null;
    const byName = /^(?:Penetrate|Insert|Thrust|Fuck|Peg)/i.test(f.name);
    const a = f.assetName, C = a ? charOf(f.src) : null;
    const it = C && (C.Appearance || []).find((i) => i && i.Asset && i.Asset.Name === a && (!f.assetGroup || (i.Asset.Group && i.Asset.Group.Name === f.assetGroup)));
    const t = it ? craftText(it) || f.craftName.toLowerCase() : f.craftName.toLowerCase();
    const toyish = !!a && a !== "Penis" && (!!PEN_ASSETS[a] || PEN_WORD.test(t) || PEN_WORD.test(a.toLowerCase()));
    // a held toy used on a pussy or ass (MasturbateItem and friends) counts too
    const byToy = !byName && toyish && hole !== "stomach" && /^(?:MasturbateItem|Masturbate(?!Hand|Tongue|Fist)|Push|Slide|Pump|Stuff|Plunge)/i.test(f.name);
    if (!byName && !byToy) return null;
    const rough = /Fast|Rough|Hard/i.test(f.name);
    if (!a || a === "Penis") return { hole, tool: "cock", cum: true, strap: false, kind: "cum", ml: 0, potent: true, rough, size: Number(S.cockSize) || 4, label: "cock" };
    const tool = /tentacle/i.test(a + " " + t) ? "tentacle" : /strap/i.test(a + " " + t) || f.assetGroup === "ItemPelvis" ? "strap" : "toy";
    const label = String((it && it.Craft && it.Craft.Name) || f.craftName || (tool === "strap" ? "strap-on" : tool === "tentacle" ? "tentacle" : (it && it.Asset && it.Asset.Description ? String(it.Asset.Description).toLowerCase() : /dildo/i.test(a) ? "dildo" : "toy"))).slice(0, 40);
    const size = it ? toySize(it).size : PEN_ASSETS[a] || 3;
    const base = { hole, tool, strap: tool !== "tentacle", rough, size, label };
    if (!CUM_TOY.test(t)) return Object.assign(base, { cum: false });
    return Object.assign(base, { cum: true, kind: kindOf(t), ml: parseAmount(t, 250), potent: TOY_WORDS.breed.test(t) });
  }
  const fuckNext = {}, actSeen = {}, actRoughNext = {};
  function fuckedNow() { let best = 0, at = 0; for (const [mn, v] of lastIn) if (now() - v.at < 60000 && v.at > at && charOf(mn)) { best = mn; at = v.at; } return best; }
  // the act line: {n} = the giver, {t} = the receiver. phase: "first" | "rough" | ""
  function actText(giver, receiver, pen, phase) {
    const G = charOf(giver), caged = G && hasPenis(G) && chastity(G).cage, tool = pen.tool || (pen.strap ? "strap" : "cock"), c = [];
    if (pen.hole === "stomach") c.push("act_throat_" + tool + "_" + phase, "act_throat_" + tool, "act_throat_" + phase, "act_throat");
    if (tool === "strap" && caged && phase === "first") c.push("act_strap_caged");
    c.push("act_" + tool + "_" + phase, "act_" + tool, "act_toy_" + phase, "act_toy");
    const key = c.find((k) => k && !/_$/.test(k) && LINES[k]); if (!key) return "";
    return line(key, giver, { t: receiver, hole: pen.hole, toy: pen.label });
  }
  // the body line for whoever is being fucked (me, or someone without Playmates)
  function bodyKey(R, pen, isMe) {
    const pe = hasPenis(R), cg = chastity(R);
    let key = "fuckin_" + pen.hole + (pen.hole === "butt" && pe ? (cg.cage ? "_cage" : "_free") : "");
    if (isMe && S.gapeOn && (pen.hole === "butt" || pen.hole === "vulva") && ST.gape[pen.hole]) {
      const o = ST.gape[pen.hole].open, v = o >= 7 ? "_loose" : o <= 3 ? "_tight" : "";
      if (v && (!(pen.hole === "butt" && pe) || Math.random() < 0.5)) key = "fuckin_" + pen.hole + v;
    }
    return LINES[key] ? key : LINES["fuckin_" + pen.hole] ? "fuckin_" + pen.hole : "";
  }
  // stats for the start of a penetration scene (once per partner + hole every 3 min)
  function sceneStats(giver, receiver, pen) {
    const hs = holeStat(pen.hole), sz = Number(pen.size) || 0;
    if (receiver === me()) {
      ST.stats.uses[hs] = (ST.stats.uses[hs] || 0) + 1;
      if (sz > (ST.stats.biggest[hs] || 0)) ST.stats.biggest[hs] = sz;
      partnerHit(giver, (pen.tool === "cock" ? "fucked your " : pen.tool === "strap" ? "pegged your " : "toyed your ") + holeWord(pen.hole));
      statLog(nameOf(giver) + (pen.tool === "cock" ? " started fucking your " : pen.tool === "strap" ? " started pegging your " : " put a " + (pen.label || "toy") + " in your ") + holeWord(pen.hole));
    } else if (giver === me()) {
      if (pen.tool === "cock") ST.stats.fucked++; else if (pen.tool === "strap") ST.stats.pegged++; else ST.stats.toyed++;
      partnerHit(receiver, (pen.tool === "cock" ? "you fucked their " : pen.tool === "strap" ? "you pegged their " : "you toyed their ") + holeWord(pen.hole));
      statLog("You started " + (pen.tool === "cock" ? "fucking " : pen.tool === "strap" ? "pegging " : "toying ") + nameOf(receiver) + "'s " + holeWord(pen.hole));
    }
    save();
  }
  const due = (map, k, ms) => { if (now() < (map[k] || 0)) return false; map[k] = now() + ms; return true; };
  const fuckGap = () => clamp(Number(S.fuckEvery) || 40, 8, 600) * 1000 * rnd(0.8, 1.3);
  // one penetration seen: works out which lines to say. Returns what it did (for the trace).
  function penLines(giver, receiver, pen) {
    if (!S.on || !S.fuckLines) return "lines off (Narration → Lines while being fucked)";
    const k = giver + ":" + receiver + ":" + pen.hole, iGive = giver === me(), iTake = receiver === me();
    const first = now() - (actSeen[k] || 0) > 3 * MIN; actSeen[k] = now();
    if (first) sceneStats(giver, receiver, pen);
    const other = iGive ? receiver : giver, otherHasPM = peers.has(other);
    // the act: the giver's script says it; if the giver has no Playmates, the receiver's script does
    const sayAct = iGive || (iTake && !otherHasPM);
    let act = "", phase = "";
    if (sayAct && first) phase = "first";
    else if (sayAct && pen.rough && due(actRoughNext, k, 25000)) phase = "rough";
    if (phase) act = actText(giver, receiver, pen, phase);
    // the body: the receiver's script says it; if the receiver has no Playmates, the giver's script does
    let body = "", bodyNote = "";
    const bodyMine = iTake || (iGive && !otherHasPM);
    if (bodyMine && due(fuckNext, "in:" + k, fuckGap())) {
      const R = charOf(receiver), key = R ? bodyKey(R, pen, iTake) : "";
      if (key) body = line(key, receiver, { t: giver, hole: pen.hole });
      bodyNote = key;
    } else if (iGive && !act && due(fuckNext, "out:" + k, fuckGap())) {
      body = line(pen.strap ? "fuckout_strap" : "fuckout_cock", me(), { t: receiver, hole: pen.hole }); bodyNote = "giver line";
    }
    if (iTake) { addArousal(pen.rough ? 4 : 3); if (hasPenis(P()) && !chastity(P()).cage && Math.random() < 0.3) leakMess("cum", ["thighs"], 0.3); }
    else if (iGive) addArousal(2);
    const text = [act, body].filter(Boolean).join(" ");
    if (!text) return "penetration " + pen.hole + " by " + pen.tool + ": no line (cooldown " + Math.max(0, Math.round(((fuckNext["in:" + k] || 0) - now()) / 1000)) + "s)";
    say(text, { ambient: !act || phase === "rough" });
    return "penetration " + pen.hole + " by " + pen.tool + (act ? ", act " + phase : "") + (body ? ", body " + bodyNote : "");
  }
  function onActivity(data) {
    const f = activityFacts(data); if (!f.name) return;
    let what = "ignored";
    try { what = onActivityBody(f) || "ignored"; } catch (e) { what = "ERROR: " + String((e && e.message) || e).slice(0, 60); oops("activity", e); }
    traceAdd(f, what);
  }
  // returns a short "what I did" string for /pm trace. Keep that when adding actions.
  function onActivityBody(f) {
    const pen = penOf(f);
    if (f.src === me() && f.tgt && f.tgt !== me()) {
      if (!pen) return "mine, not penetration";
      lastOut = Object.assign({ target: f.tgt, at: now() }, pen);
      return "I give: " + penLines(me(), f.tgt, pen);
    }
    if (f.tgt !== me()) return pen ? "not me (" + pen.tool + " in " + pen.hole + ")" : "not me";
    if (!f.src || f.src === me()) return "on myself";
    let what = "";
    if (pen) {
      lastIn.set(f.src, Object.assign({ at: now() }, pen));
      gapeUse(pen.hole, pen.tool === "cock" ? Number(S.cockSize) || 4 : pen.size || 3);
      what = "I take: " + penLines(f.src, me(), pen);
    }
    if (f.grp === "ItemVulva" && /Lick|Kiss|Suck|Tongue/.test(f.name)) { mouthOnMe.set(f.src, now()); what = what || "mouth on my pussy (noted for squirting)"; }
    // milking by mouth
    if ((f.grp === "ItemNipples" || f.grp === "ItemBreast") && /Suck|Lick|Nibble|Milk/.test(f.name) && ST.breast.milk > 10 && S.allowMilking && allowed(f.src)) {
      const took = Math.min(ST.breast.milk, rnd(30, 90));
      ST.breast.milk -= took; ST.stats.milked += took; ST.stats.milkedTimes++; partnerHit(f.src, "drank from you"); say(line("milked", me(), { t: f.src })); save(); bridgeNudge();
      what = "milked " + Math.round(took) + " mL";
    }
    return what || "no Playmates action for this";
  }

  // ── MY climax ──
  function pentUpX() { if (!S.pentUp || !ST.lastClimax) return 1; const h = (now() - ST.lastClimax) / HOUR; return clamp(1 + h / 24, 1, 3) * (chastity(P()).cage ? 1.25 : 1); }
  function onMyClimax() {
    if (!S.on) return;
    const C = P(), c = chastity(C), ruined = !!W.ActivityOrgasmRuined;
    ST.stats.orgasms++; if (ruined) ST.stats.ruined++;
    const out = lastOut && now() - lastOut.at < 90000 && charOf(lastOut.target) ? lastOut : null;
    const strapCum = out && out.strap && out.cum;
    const fk = fuckedNow();
    // penis (or a cum-capable strap-on in someone)
    if ((hasPenis(C) && !c.cage) || strapCum) {
      const ml = Math.round((strapCum ? out.ml : Number(S.loadMl) || 120) * (strapCum ? 1 : pentUpX()) * (ruined ? 0.3 : 1));
      if (out && out.cum) {
        let mode = nextFinish ? "on" : S.finish === "random" ? (Math.random() < 0.5 ? "in" : "on") : S.finish === "outside" ? "on" : "in";
        const area = (nextFinish && nextFinish.area) || ({ stomach: "face", vulva: "tummy", butt: "back" })[out.hole] || "tummy";
        nextFinish = null;
        ST.stats.loadsGiven++; ST.stats.mlGiven += ml;
        partnerHit(out.target, mode === "in" ? "you came in their " + holeWord(out.hole) : "you came on them");
        statLog("You came " + (mode === "in" ? "in " + nameOf(out.target) + "'s " + holeWord(out.hole) : "on " + nameOf(out.target)) + ", " + amountSay(ml));
        if (peers.has(out.target)) send("load", { hole: out.hole, ml, kind: out.kind || "cum", mode, areas: [area], strap: !!out.strap, potent: out.potent !== false, name: nameOfC(C) }, out.target);   // they narrate the result
        else say(line(mode === "in" ? (out.strap ? "cum_in_strap" : "cum_in") : "cum_on", me(), { t: out.target, hole: out.hole, ml, area: areaWord(area) }));
      } else if (hasPenis(C)) { say(line(ruined ? "cum_ruined" : fk ? "cum_fucked_free" : plugged(C, "butt") ? "cum_self_plug" : "cum_self", me(), { t: fk, plug: plugLabel(C, "butt") })); leakMess("cum", ["tummy", "thighs"], clamp(ml / 150, 0.6, 2)); }
    } else if (hasPenis(C) && c.cage) { say(line(fk ? "cum_fucked_cage" : plugged(C, "butt") ? "cum_cage_plug" : "cum_cage", me(), { t: fk, plug: plugLabel(C, "butt") })); leakMess("cum", ["thighs"], 0.6); }
    // pussy
    if (hasVagina(C) && S.squirt && !ruined) {
      const mouth = [...mouthOnMe.entries()].find(([mn, at]) => now() - at < 60000 && charOf(mn));
      ST.stats.squirts++;
      if (mouth && !c.belt) {
        ST.stats.squirtFaces++; partnerHit(mouth[0], "you squirted in their face");
        if (peers.has(mouth[0])) send("splash", { areas: ["face"], kind: "cum", ml: S.squirtMl, name: nameOfC(C) }, mouth[0]);
        say(line("squirt_face", me(), { t: mouth[0] }));
      } else { say(line(c.belt ? "squirt_belt" : plugged(C, "vulva") ? "squirt_plug" : fk ? "squirt_fucked" : "squirt", me(), { t: fk, plug: plugLabel(C, "vulva") })); leakMess("cum", ["thighs"], clamp((Number(S.squirtMl) || 60) / 80, 0.5, 1.5)); }
    }
    if (!ST.log.length || now() - ST.log[ST.log.length - 1][0] > 5000) statLog(ruined ? "Your orgasm was ruined" : "You came" + (fk ? " while " + nameOf(fk) + " was inside you" : ""));
    ST.lastClimax = now();
    save();
  }
  const areaWord = (a) => ({ face: "face", forehead: "forehead", chest: "chest", tummy: "belly", hair: "hair", thighs: "thighs", back: "back" })[a] || a;

  // ── SOMEONE ELSE's climax ──
  function onOtherClimax(mn) {
    const pin = lastIn.get(mn);
    if (!pin || now() - pin.at > 90000 || !pin.cum || !charOf(mn)) return;
    // if they run Playmates, wait for their "load" message; otherwise we work it out ourselves
    clearTimeout(pendingInfer.get(mn));
    pendingInfer.set(mn, setTimeout(() => {
      pendingInfer.delete(mn);
      const ml = pin.strap ? pin.ml : Number(S.loadMl) || 120;
      handleLoad(mn, { hole: pin.hole, ml, kind: pin.kind || "cum", mode: "in", areas: [], strap: pin.strap, potent: pin.potent !== false }, true);
    }, peers.has(mn) ? 4000 : 1200));
  }
  const rateAt = new Map();
  const rateOk = (from, type, ms) => { const k = type + ":" + from, t = now(); if (t - (rateAt.get(k) || 0) < ms) return false; rateAt.set(k, t); return true; };
  const TOY_ACTS_OK = /^(?:inflate|deflate|squirt|buzz|thrust|pump|leak|climax)$/;
  const cleanToys = (a) => (Array.isArray(a) ? a : []).slice(0, 12).filter((t) => t && typeof t === "object").map((t) => ({
    key: String(t.key || "").slice(0, 40), label: String(t.label || "").slice(0, 40),
    acts: (Array.isArray(t.acts) ? t.acts : []).map(String).filter((x) => TOY_ACTS_OK.test(x)).slice(0, 8) }));
  const cleanAreas = (a) => (Array.isArray(a) ? a : []).filter((x) => typeof x === "string").map((x) => x.slice(0, 16)).slice(0, 4);
  function handleLoad(from, m, inferred) {
    clearTimeout(pendingInfer.get(from)); pendingInfer.delete(from);
    if (!S.on) return;
    if (!rateOk(from, "load", 1500)) return;   // nobody cums that fast; stops message floods
    const maxMl = Math.max(10, Number(S.maxLoadMl) || 5000);
    const hole = HOLES.includes(m.hole) ? m.hole : "stomach", ml = clamp(Number(m.ml) || 100, 1, maxMl), kind = typeof m.kind === "string" ? m.kind.slice(0, 12) : "cum";
    const ok = allowed(from);
    let mode = m.mode === "on" ? "on" : "in";
    if (mode === "in" && (!ok || !S.allowInside)) mode = "on";
    if (mode === "on" && (!ok || !S.allowOn)) {
      // not allowed at all: they still came, we just don't change your body
      say(line(m.strap ? "cum_in_strap" : "cum_in", from, { t: me(), hole, ml }).replace(/inside|deep into|into/, "into"), { private: true });
      return;
    }
    partnerHit(from, mode === "in" ? "came in your " + holeWord(hole) : "came on you");
    statLog(nameOf(from) + (mode === "in" ? " came in your " + holeWord(hole) + ", " + amountSay(ml) : " came on you") + (m.strap ? " (strap-on)" : "") + (inferred ? "" : ""));
    if (mode === "in") {
      say(line(m.strap ? "cum_in_strap" : "cum_in", from, { t: me(), hole, ml }));
      receiveInside(hole, ml, from, kind, { quiet: true, potent: m.potent !== false && (!m.strap || m.potent), sireName: nameOf(from) });
    } else {
      const areas = cleanAreas(m.areas).length ? cleanAreas(m.areas) : ["tummy"];
      say(line("cum_on", from, { t: me(), area: areaWord(areas[0]) }));
      receiveOn(areas, ml, kind);
    }
    if (inferred) log("inferred load from", from);
  }

  // ── messages from other Playmates ──
  function onMsg(m) {
    const from = m.from; if (!from || from === me()) return;
    const p = peers.get(from) || {};
    p.at = now(); p.name = nameOf(from); peers.set(from, p);
    switch (m.t) {
      case "hello": Object.assign(p, { ver: String(m.ver || "").slice(0, 16), toys: cleanToys(m.toys), stage: clamp(m.stage | 0, 0, 4), cups: clamp(m.cups | 0, 0, 8), preg: !!m.preg,
          ana: m.ana && typeof m.ana === "object" ? { o: ["auto", "pussy", "cock", "both"].includes(m.ana.o) ? m.ana.o : "auto", b: ["auto", "yes", "no"].includes(m.ana.b) ? m.ana.b : "auto" } : null,
          sum: typeof m.sum === "string" ? m.sum.slice(0, 400) : "" }); anaCache.delete(from); if (m.ask) helloSoon(true); refreshPage(); break;
      case "load": handleLoad(from, m, false); break;
      case "splash": if (allowed(from) && S.allowOn && rateOk(from, "splash", 1500)) { const ar = cleanAreas(m.areas); receiveOn(ar.length ? ar : ["face"], clamp(Number(m.ml) || 100, 1, Math.max(10, Number(S.maxLoadMl) || 5000)), typeof m.kind === "string" ? m.kind.slice(0, 12) : "cum"); } break;
      case "wash": {
        if (!rateOk(from, "wash", 3000)) break;
        if (!S.allowWash || !allowed(from)) { send("toyNo", { why: "wash" }, from); local(nameOf(from) + " tried to wash you (not allowed by your settings)."); break; }
        washBody(m.mode === "rinse" ? "rinse" : "wash", from); break;
      }
      case "toy": {
        if (!rateOk(from, "toy", 1000)) break;
        const ty = myToys().find((x) => x.key === m.key) || myToys().find((x) => toyActs(x).includes(m.act));
        if (!ty) { send("toyNo", { why: "none" }, from); break; }
        if (!S.allowToys || !(allowed(from) || from === ty.crafter)) { send("toyNo", { why: "consent" }, from); local(nameOf(from) + " tried to use your " + ty.label + " (not allowed by your settings)."); break; }
        if (!toyAct(ty, String(m.act), from)) send("toyNo", { why: "cant" }, from);
        break;
      }
      case "toyNo": local("Couldn't: " + ({ none: "they have no toy that does that", consent: "their settings don't allow you", cant: "the toy can't do that right now", wash: "their settings don't let you wash them" })[m.why] || "no"); break;
    }
  }
  let helloT = null, lastHello = 0;
  function helloSoon(force) {
    clearTimeout(helloT);
    helloT = setTimeout(() => hello(false), force ? 300 + Math.random() * 1200 : 2500);
  }
  function hello(ask) {
    if (!inRoom() || !S.on) return;
    lastHello = now();
    send("hello", { ver: VERSION, ask: !!ask, stage: ourBellyStage(), cups: ourCups(), preg: !!ST.preg && pregStage() >= 1,
      ana: { o: S.anatomy || "auto", b: S.breasts || "auto" }, sum: S.shareStats ? statSummary() : null,
      toys: myToys().map((t) => ({ key: t.key, label: t.label, acts: toyActs(t) })) });
  }

  // ════════════════════════════════════════════════════════════════════════════════════════════════
  //  WASHING: the stains BnB leaves on you
  //  • The game's own "Splatters" item, which BnB's Companion puts in the first free slot of Mask / FaceMarkings /
  //    BodyMarkings (extension/src/marks.js SPLAT_GROUPS), and its "BodyWritings" in BodyMarkings / ClothAccessory.
  //    These are real worn items: we take them off and send your appearance once. Locked ones are left alone, like BnB does.
  //  • The Companion's own drawn messes (extension/src/messes.js) live inside the Companion. It has no public wash, only
  //    the bot's ?wash. Order we try: FarmhandCompanion.wash() if a future Companion adds one; then bnbLocalWash() (hands
  //    the Companion's own hook the bot's hidden "mark" {wash} locally, so the goo comes off at once; setting washBnb);
  //    last, empty its saved copy ("farmhand-messes@<member number>" in localStorage) so they're gone after a reload.
  // ════════════════════════════════════════════════════════════════════════════════════════════════
  const SPLAT_GROUPS = ["Mask", "FaceMarkings", "BodyMarkings"], WRITE_GROUPS = ["BodyMarkings", "ClothAccessory"];
  const STAIN_SLOT = /^(?:Mask|FaceMarkings\w*|BodyMarkings\w*|Fluids)$/;           // where the game (and mods) keep marks on skin
  const STAIN_NAME = /splatter|semen|\bcum|fluid|drip|goo\b|slime|mess|sticky/i;
  const MESS_KEY = "farmhand-messes";
  function stainItems(C, ink) {
    return ((C && C.Appearance) || []).filter((it) => {
      const g = it && it.Asset && it.Asset.Group && it.Asset.Group.Name; if (!g) return false;
      const nm = String(it.Asset.Name || "") + " " + String(it.Asset.Description || "");
      return (it.Asset.Name === "Splatters" && SPLAT_GROUPS.includes(g)) || (STAIN_SLOT.test(g) && STAIN_NAME.test(nm)) || (ink && it.Asset.Name === "BodyWritings" && WRITE_GROUPS.includes(g));
    });
  }
  const lockedItem = (it) => !!(it && it.Property && it.Property.LockedBy);
  const messKeys = () => [MESS_KEY + "@" + me(), MESS_KEY];   // this account's, and the old shared name from before BnB's Nov 24 update
  const messLen = (k) => { try { const v = JSON.parse(localStorage.getItem(k) || "[]"); return Array.isArray(v) ? v.length : 0; } catch (e) { return 0; } };
  function drawnMessCount() { return messKeys().reduce((a, k) => a + messLen(k), 0); }
  const BNB_BOT = 260239, FARM_MSG = "FarmhandMsg";
  function bnbLocalWash(rinse) {
    if (!S.washBnb || !companionHere() || typeof W.ChatRoomMessage !== "function") return false;
    try { W.ChatRoomMessage({ Type: "Hidden", Content: FARM_MSG, Sender: BNB_BOT, Dictionary: rinse ? { type: "mark", rinse: true } : { type: "mark", wash: true } }); return true; }
    catch (e) { oops("BnB wash", e); return false; }
  }
  function washCompanionMesses(rinse) {
    try { const F = W.FarmhandCompanion; if (F && typeof F[rinse ? "rinse" : "wash"] === "function") { F[rinse ? "rinse" : "wash"](); return "live"; } } catch (e) { /* below */ }
    if (bnbLocalWash(rinse)) return "bnb";
    if (rinse) return "";   // a rinse leaves the drawn ones be: there's no live way to take just some
    try {
      if (!drawnMessCount()) return "";
      for (const k of messKeys()) if (messLen(k)) localStorage.setItem(k, "[]");
      return "saved";
    } catch (e) { return ""; }
  }
  // mode: "wash" (everything) or "rinse" (one splatter). by: who did it (0 or me = yourself). Returns what came off.
  function washBody(mode, by) {
    const C = P(); if (!C) return null;
    const rinse = mode === "rinse";
    const freeBefore = stainItems(C, S.washInk && !rinse).filter((it) => !lockedItem(it)).length, drawnBefore = drawnMessCount();
    const drawn = S.washMesses ? washCompanionMesses(rinse) : "";
    const all = stainItems(C, S.washInk && !rinse), stuck = all.filter(lockedItem);
    let off = all.filter((it) => !lockedItem(it));
    // BnB's own wash already took its splatters off (a rinse takes one): count those, don't take another on top of a rinse
    let removed = drawn === "bnb" ? Math.max(0, freeBefore - off.length) : 0;
    if (rinse) off = removed ? [] : off.filter((it) => it.Asset.Name === "Splatters").slice(0, 1);
    for (const it of off) {
      try { if (typeof W.InventoryRemove === "function") { W.InventoryRemove(C, it.Asset.Group.Name, false); removed++; } } catch (e) { warn("wash:", e); }
    }
    if (removed) {
      try {
        if (inRoom() && typeof W.ChatRoomCharacterUpdate === "function") W.ChatRoomCharacterUpdate(C);
        else if (typeof W.CharacterRefresh === "function") W.CharacterRefresh(C);
      } catch (e) { warn("wash update:", e); }
    }
    const someone = by && by !== me();
    const drawnGone = drawn === "bnb" ? Math.max(0, drawnBefore - drawnMessCount()) : 0;
    if (removed || drawn) { ST.stats.washes++; if (someone) { ST.stats.washedBy++; partnerHit(by, "washed you"); } statLog((someone ? nameOf(by) + " washed you" : rinse ? "You rinsed off" : "You washed up")); save(); }
    if (removed || drawn) say(line((rinse ? "rinse" : "wash") + (someone ? "_by" : "_self"), me(), { t: someone ? by : 0 }));
    const notes = [];
    if (removed) notes.push(removed + " game splatter" + (removed > 1 ? "s" : "") + " washed off");
    if (stuck.length) notes.push(stuck.length + " locked one" + (stuck.length > 1 ? "s" : "") + " left on (" + stuck.map((it) => it.Asset.Group.Name).join(", ") + ")");
    if (drawn === "saved") notes.push("the Companion's drawn messes are cleared from its save and vanish on your next reload (the Companion has no live wash; BnB's ?wash at the farm clears them now)");
    if (drawn === "live") notes.push("the Companion's drawn messes washed off");
    if (drawn === "bnb") notes.push(rinse ? "BnB rinsed one drawn mess off" : "BnB's drawn messes washed off" + (drawnGone ? " (" + drawnGone + ")" : ""));
    if (!notes.length) notes.push(rinse ? "nothing to rinse off" : "you're already clean" + (S.washInk ? "" : " (body writing is kept: turn on \"Wash off body writing\" to remove it)"));
    local((someone ? nameOf(by) + " washed you: " : rinse ? "Rinse: " : "Wash: ") + notes.join("; ") + ".");
    refreshPage();
    return { removed, stuck: stuck.length, drawn };
  }
  function washHtml() {
    const C = P(), sp = stainItems(C, false), ink = stainItems(C, true).filter((it) => it.Asset.Name === "BodyWritings");
    const list = (a) => a.map((it) => esc(it.Asset.Group.Name) + (lockedItem(it) ? " (locked)" : "")).join(", ") || "none";
    return `<div class="pm-card"><h3>Stains on you now</h3>
      <div class="pm-row"><div class="pm-l"><b>Game splatters</b><small>The game's "Splatters" item BnB puts on you: ${list(sp)}</small></div><span>${sp.length}</span></div>
      <div class="pm-row"><div class="pm-l"><b>Body writing</b><small>BnB's "BodyWritings": ${list(ink)}</small></div><span>${ink.length}</span></div>
      <div class="pm-row"><div class="pm-l"><b>Companion's drawn messes</b><small>Drawn by the Companion. ${S.washBnb ? "Wash runs BnB's own wash, so they come off right away." : "Wash clears the save; they leave on the next reload (turn on \"Use BnB's own wash\" to take them off at once)."}</small></div><span>${drawnMessCount()}</span></div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="pm-b" data-do="wash">Wash everything off</button><button class="pm-b" data-do="rinse">Rinse (one splatter)</button></div></div>`;
  }

  // ════════════════════════════════════════════════════════════════════════════════════════════════
  //  THE BnB BRIDGE: a getter on window.FarmhandDispensary
  // ════════════════════════════════════════════════════════════════════════════════════════════════
  const bridge = { real: null, stage: -1, cups: -1, ass: -1, warned: false };
  const STUB = { active: () => false, dose: () => null, nipples: () => 0, hard: () => null, keyholders: () => [], doses: () => [], who: () => null };
  const realDispensary = () => !!(bridge.real && !bridge.real.__mahShim && (bridge.real.version || typeof bridge.real.seedBelly === "function"));
  const companionHere = () => { try { return !!(W.FarmhandCompanion && W.FarmhandCompanion.version) || !!W.__farmhandCompanion; } catch (e) { return false; } };
  function realStage() { try { return bridge.real && typeof bridge.real.seedBelly === "function" ? Number(bridge.real.seedBelly()) || 0 : 0; } catch (e) { return 0; } }
  function realGrow() { try { const g = bridge.real && typeof bridge.real.grow === "function" ? bridge.real.grow() : null; return g && typeof g === "object" ? g : {}; } catch (e) { return {}; } }
  const bridgeStageOut = () => { const r = realStage(), m = ourBellyStage(); return clamp(S.bridgeStack === "add" ? r + m : Math.max(r, m), 0, 4); };
  const bridgeGrowOut = () => { const g = realGrow(); return Object.assign({ cup: 0, ass: 0, cock: 0, balls: 0 }, g, { cup: (Number(g.cup) || 0) + ourCups(), ass: (Number(g.ass) || 0) + ourAssStep() }); };
  // The slot holds a Proxy, not a copy: everything except seedBelly() and grow() is read live from the real Dispensary
  // (or a small stand-in), so new Dispensary methods work untouched. The proxy target is an empty object on purpose:
  // a frozen real Dispensary would otherwise make the proxy break JS's own rules the moment we override a method.
  let bridgeProxy = null;
  function makeBridgeProxy() {
    const src = () => bridge.real || STUB, mine = { seedBelly: bridgeStageOut, grow: bridgeGrowOut };
    const own = (k) => Object.prototype.hasOwnProperty.call(mine, k);
    return new Proxy({}, {
      get(_, k) {
        if (k === "__bnbpm") return true;
        if (k === "__bnbpmReal") return bridge.real;
        if (own(k)) return mine[k];
        const s = src(), v = s[k];
        return typeof v === "function" ? v.bind(s) : v;
      },
      has(_, k) { return k === "__bnbpm" || own(k) || k in src(); },
      set(_, k, v) { try { src()[k] = v; } catch (e) { /* frozen: ignore */ } return true; },
      ownKeys() { return Array.from(new Set(Reflect.ownKeys(src()).concat(Object.keys(mine)))); },
      getOwnPropertyDescriptor(_, k) {
        if (own(k)) return { value: mine[k], enumerable: true, configurable: true, writable: true };
        const d = Reflect.getOwnPropertyDescriptor(src(), k);
        return d ? { value: src()[k], enumerable: !!d.enumerable, configurable: true, writable: true } : undefined;
      },
    });
  }
  function mergedDispensary() {
    if (!S.on || !S.companionFeed) return bridge.real || undefined;
    return bridgeProxy || (bridgeProxy = makeBridgeProxy());
  }
  function bridgeInstall() {
    const d = Object.getOwnPropertyDescriptor(W, "FarmhandDispensary");
    if (d && d.get && d.get.__bnbpm) return true;
    let cur; try { cur = d ? (d.get ? d.get.call(W) : d.value) : undefined; } catch (e) { cur = undefined; }
    if (cur && !cur.__bnbpm) bridge.real = cur.__mahWrapOf || (cur.__mahShim ? null : cur);   // (your old Master Addon's stand-in is dropped)
    const get = function () { return mergedDispensary(); };
    get.__bnbpm = true;
    try {
      Object.defineProperty(W, "FarmhandDispensary", { configurable: true, enumerable: true, get,
        set(v) { if (v && v.__bnbpm) return; bridge.real = v ? (v.__mahWrapOf || (v.__mahShim ? bridge.real : v)) : null; bridgeNudge(); } });
      bridge.warned = false;
      return true;
    } catch (e) { if (!bridge.warned) { bridge.warned = true; warn("bridge: can't take the FarmhandDispensary slot (something locked it):", e); } return false; }
  }
  function bridgeNudge() {
    try { W.dispatchEvent(new CustomEvent("farmhand-dispensary", { detail: { type: "seed" } })); W.dispatchEvent(new CustomEvent("farmhand-dispensary", { detail: { type: "grow" } })); } catch (e) { /* fine */ }
  }
  function bridgeTick() {
    bridgeInstall();   // re-takes the slot if something replaced it
    const s = ourBellyStage(), c = ourCups(), a = ourAssStep();
    if (s !== bridge.stage || c !== bridge.cups || a !== bridge.ass) { bridge.stage = s; bridge.cups = c; bridge.ass = a; bridgeNudge(); helloSoon(); }
  }

  // ════════════════════════════════════════════════════════════════════════════════════════════════
  //  HOOKS (through the mod SDK BnB already loaded, so we join instead of double-patching)
  // ════════════════════════════════════════════════════════════════════════════════════════════════
  let sdk = null;
  function hook(fn, prio, cb) {
    if (sdk) { try { return sdk.hookFunction(fn, prio, cb); } catch (e) { warn("hook " + fn + ":", e); return null; } }
    const orig = W[fn]; if (typeof orig !== "function") return null;
    W[fn] = function (...args) { return cb(args, (a) => orig.apply(this, a)); };
    return true;
  }
  function installHooks() {
    hookState.room = !!hook("ChatRoomMessage", 5, (args, next) => {
      try {
        const data = args[0];
        if (data && data.Type === "Activity") {
          if (/^Orgasm\d$/.test(String(data.Content || "")) && typeof data.Sender === "number" && data.Sender !== me()) onOtherClimax(data.Sender);
          else onActivity(data);
        } else if (data && data.Type === "Hidden") { const m = readMsg(data); if (m) onMsg(m); }
      } catch (e) { oops("room", e); }
      return next(args);
    });
    hookState.orgasm = !!hook("ActivityOrgasmStart", 3, (args, next) => {
      try { const C = args[0]; if (C && typeof C.IsPlayer === "function" && C.IsPlayer()) setTimeout(onMyClimax, 350); } catch (e) { /* fine */ }
      return next(args);
    });
  }

  // ════════════════════════════════════════════════════════════════════════════════════════════════
  //  COMMANDS: /pm
  // ════════════════════════════════════════════════════════════════════════════════════════════════
  function findChar(q) {
    q = String(q || "").trim().toLowerCase(); if (!q) return null;
    if (q === "me" || q === "self") return P();
    const n = Number(q); if (n) return charOf(n);
    return room().find((c) => c && (String(c.Nickname || "").toLowerCase() === q || String(c.Name || "").toLowerCase() === q)) ||
      room().find((c) => c && (String(c.Nickname || "").toLowerCase().startsWith(q) || String(c.Name || "").toLowerCase().startsWith(q))) || null;
  }
  function statusText() {
    const b = ST.belly;
    return "Belly: " + amountSay(liquidTotal()) + (airTotal() ? " + " + amountSay(airTotal()) + " toy" : "") + " of " + amountSay(bellyCap()) + " (" + Math.round(bellyFrac() * 100) + "%, stage " + ourBellyStage() + ")" +
      " · pussy " + amountSay(b.vulva.ml) + ", ass " + amountSay(b.butt.ml) + ", stomach " + amountSay(b.stomach.ml) +
      "\nBreasts: " + amountSay(ST.breast.milk) + " milk of " + amountSay(milkCap()) + (lactating() ? " (lactating)" : "") + ", +" + ourCups() + " cups" +
      "\n" + (ST.preg ? "Pregnant by " + ST.preg.sireName + ": " + Math.round(pregProgress() * 100) + "%" : "Not pregnant") + (S.allowBreed ? "" : " (breeding off)") +
      "\nStretch: +" + amountSay(ST.stretch) + " belly, +" + ST.breast.stretchCups.toFixed(1) + " cups" + (S.gapeOn ? gapeStatus() : "");
  }
  function debugText() {
    const C = P(), out = [], c = chastity(C);
    out.push("Cage: " + (c.cage ? "yes" : "no") + " · belt: " + (c.belt ? "yes" : "no") + " · pussy plugged: " + plugged(C, "vulva") + " · ass plugged: " + plugged(C, "butt") + " · body: " + anaWord(anatomy(C)) + " (from " + anatomy(C).source + "; game says penis " + gamePenis(C) + ", vagina " + gameVagina(C) + ", flat " + gameFlat(C) + ")");
    let n = 0;
    for (const it of (C.Appearance || [])) {
      if (!it || !it.Craft || !it.Asset) continue; n++;
      const t = craftText(it), ty = toyFromItem(it);
      out.push("• " + it.Asset.Group.Name + " / " + it.Asset.Name + " read as: \"" + t.slice(0, 160) + "\" → " + (ty ? "TOY: " + Object.keys(ty.a).join(", ") + " · " + amountSay(ty.ml) + " of " + ty.kind + " · max " + amountSay(ty.max) + " · power " + ty.power : "no Playmates keywords matched"));
    }
    if (!n) out.push("No crafted items are worn. Playmates only reads items made in the Crafting screen; normal items have no keywords.");
    out.push("Running v" + VERSION + " · master switch " + (S.on ? "on" : "OFF") + " · in a chat room: " + inRoom() + " · narration: " + S.narrate + " · belly stage " + ourBellyStage() + " (" + amountSay(liquidTotal()) + " of " + amountSay(bellyCap()) + ") · auto toys about every " + (Number(S.autoEvery) || 3) + " min");
    out.push("Skin slots: " + ((C.Appearance || []).filter((it) => it && it.Asset && it.Asset.Group && (STAIN_SLOT.test(it.Asset.Group.Name) || it.Asset.Group.Name === "ClothAccessory")).map((it) => it.Asset.Group.Name + "/" + it.Asset.Name + (lockedItem(it) ? " (locked)" : "")).join(", ") || "empty"));
    out.push("Companion saved messes: " + messKeys().map((k) => k + " = " + messLen(k)).join(", ") + " · Companion mess drawing loaded: " + (typeof W.__farmMessSpots === "function"));
    out.push("Stains: game splatters " + stainItems(C, false).length + ", body writing " + stainItems(C, true).filter((it) => it.Asset.Name === "BodyWritings").length + ", Companion drawn messes saved " + drawnMessCount());
    out.push("BnB: Companion " + (companionHere() ? "found" : "not found") + ", Dispensary " + (realDispensary() ? "found v" + (bridge.real.version || "?") : "not found"));
    out.push("Hooks: mod SDK " + (sdk ? "yes" : "no (direct patch)") + " · room messages " + (hookState.room ? "hooked" : "NOT hooked") + " · orgasm " + (hookState.orgasm ? "hooked" : "NOT hooked") + " · trace entries " + TRACE.length + " (/pm trace)");
    out.push(ERRS.length ? "Last errors:\n  " + ERRS.join("\n  ") : "Errors this session: none");
    return out.join("\n");
  }
  function bridgeText() {
    const d = Object.getOwnPropertyDescriptor(W, "FarmhandDispensary"), held = !!(d && d.get && d.get.__bnbpm);
    const rg = realGrow(), og = bridgeGrowOut();
    return ["Companion: " + (companionHere() ? "found" : "not found") + " · Dispensary: " + (realDispensary() ? "found v" + (bridge.real.version || "?") : "not found (stand-in used)"),
      "Slot window.FarmhandDispensary: " + (held ? "held by Playmates" : "NOT held (something else took it; it is re-taken every 5 s)") + " · feed " + (S.on && S.companionFeed ? "on" : "OFF") + " · stack " + S.bridgeStack,
      "Belly stage: ours " + ourBellyStage() + ", Dispensary " + realStage() + " → sent " + bridgeStageOut(),
      "Cups: ours +" + ourCups() + ", Dispensary +" + (Number(rg.cup) || 0) + " → sent +" + og.cup + " · ass step sent " + og.ass].join("\n");
  }
  function commands() {
    if (typeof W.CommandCombine !== "function") return;
    W.CommandCombine([{
      Tag: "pm",
      Description: "[status | stats | body [auto|pussy|cock|both] | page | safeword | out [area] | in | toy <who> <inflate|deflate|squirt|buzz|thrust|pump> | toys | milk | wash [who] | rinse [who] | trace | debug | bridge]: BnB Playmates",
      Action: (args) => {
        const a = String(args || "").trim(), lw = a.toLowerCase();
        let m;
        if (!a || lw === "status") { local(statusText()); return; }
        if (/^(page|settings|open)$/.test(lw)) { openPage(); return; }
        if (/^(safeword|safe|red|reset)$/.test(lw)) { safeword(); return; }
        if ((m = /^out(?:\s+(face|forehead|chest|tummy|belly|hair|thighs|back))?$/.exec(lw))) { nextFinish = { mode: "on", area: m[1] === "belly" ? "tummy" : m[1] || null }; local("Next time you finish, you'll pull out" + (m[1] ? " onto their " + m[1] : "") + "."); return; }
        if (lw === "in") { nextFinish = null; local("Next time you finish, it's going " + (S.finish === "outside" ? "outside (your setting)" : "inside") + "."); return; }
        if ((m = /^(?:ass|hole|holes|gape|stretch)(?:\s+(close|reset))?$/.exec(lw))) { if (m[1]) { gapeClose(m[1] === "reset"); bridgeNudge(); } local((m[1] === "reset" ? "Training reset. " : m[1] === "close" ? "Closed back up to your trained size. " : "") + gapeStatus().trim()); return; }
        if ((m = /^trace(?:\s+(live|clear|off))?$/.exec(lw))) {
          if (m[1] === "clear") { TRACE.length = 0; local("Trace cleared."); return; }
          if (m[1] === "off") { traceLive = false; local("Live trace off."); return; }
          if (m[1] === "live") { traceLive = !traceLive; local(traceLive ? "Live trace on: every action Playmates sees prints here. /pm trace live again to stop." : "Live trace off."); return; }
          local(TRACE.length ? "Last " + TRACE.length + " actions Playmates saw (newest last):\n" + TRACE.map(traceFmt).join("\n") : "Nothing seen yet. Do something with another character in a chat room, then run /pm trace again.");
          return;
        }
        if (lw === "debug") { local(debugText()); return; }
        if (lw === "stats") { local(statsText()); return; }
        if ((m = /^body(?:\s+(auto|pussy|cock|both))?$/.exec(lw))) { if (m[1]) { S.anatomy = m[1]; anaCache.clear(); save(); helloSoon(); } local("Body: " + anaWord(anatomy(P())) + " (from " + anatomy(P()).source + "). Set it with /pm body auto|pussy|cock|both."); return; }
        if (lw === "bridge") { local(bridgeText()); return; }
        if (lw === "toys") { const t = myToys(); local(t.length ? t.map((x) => x.label + " [" + x.group + "]: " + toyActs(x).join(", ") + (x.a.auto ? ", auto" : "") + (x.a.lactate ? ", lactation" : "")).join("\n") : "No crafted toys with Playmates keywords on you."); return; }
        if ((m = /^toy\s+(\S+)\s+(inflate|deflate|squirt|buzz|thrust|pump|leak|climax)$/i.exec(a))) {
          const C = findChar(m[1]); if (!C) { local("Who? A name or member number in this room."); return; }
          if (C.MemberNumber === me()) { const ty = myToys().find((x) => toyActs(x).includes(m[2].toLowerCase())); if (!ty || !toyAct(ty, m[2].toLowerCase(), me())) local("None of your toys can do that."); return; }
          if (!peers.has(C.MemberNumber)) { local(nameOfC(C) + " isn't running BnB Playmates."); return; }
          send("toy", { act: m[2].toLowerCase() }, C.MemberNumber); return;
        }
        if ((m = /^(wash|rinse|clean|shower)(?:\s+(.+))?$/.exec(lw))) {
          const mode = m[1] === "rinse" ? "rinse" : "wash", who = m[2] ? findChar(m[2]) : null;
          if (m[2] && !who) { local("Who? A name or member number in this room."); return; }
          if (!who || who.MemberNumber === me()) { washBody(mode, me()); return; }
          if (!peers.has(who.MemberNumber)) { local(nameOfC(who) + " isn't running BnB Playmates, so it can't wash them."); return; }
          send("wash", { mode }, who.MemberNumber); local("Washing " + nameOfC(who) + "..."); return;
        }
        if (lw === "milk") { local("Milk: " + amountSay(ST.breast.milk) + " / " + amountSay(milkCap()) + (lactating() ? ", lactating" : ", not lactating")); return; }
        local("/pm status · stats · body [auto|pussy|cock|both] · debug · bridge · trace [live|clear] · ass [close|reset] · page · safeword · out [face|chest|tummy|back|thighs|hair] · in · toys · toy <who> <action> · milk · wash [who] · rinse [who]");
      },
    }]);
  }
  function safeword() {
    for (const h of HOLES) scaleHole(h, 0);
    ST.belly.air = {}; ST.breast.milk = 0; ST.preg = null; ST.breast.lactUntil = 0; gapeClose(false);
    nextFinish = null; lastOut = null; lastIn.clear();
    save(); bridgeNudge(); helloSoon();
    local("Safeword: belly emptied, toys deflated, milk and pregnancy cleared. (Stretch and stats are kept; reset them on the page.)");
    refreshPage();
  }

  // ════════════════════════════════════════════════════════════════════════════════════════════════
  //  THE PAGE (Preferences → Extensions → BnB Playmates)
  // ════════════════════════════════════════════════════════════════════════════════════════════════
  const CSS = `
#pm-page{position:fixed;left:50%;top:3%;transform:translateX(-50%);width:min(920px,96vw);max-height:94vh;overflow:auto;z-index:2147483000;
 background:#1d1620;color:#f1e4ec;border:1px solid #6b3f5e;border-radius:14px;font:14px/1.45 system-ui,sans-serif;box-shadow:0 10px 40px #000b;box-sizing:border-box}
@media (max-width:700px){#pm-page{left:0;top:0;transform:none;width:100vw;max-height:100vh;height:100vh;border-radius:0}}
#pm-page *{box-sizing:border-box}
#pm-head{display:flex;align-items:center;gap:10px;padding:14px 18px;border-bottom:1px solid #3a2836;position:sticky;top:0;background:#1d1620;z-index:2}
#pm-head h2{margin:0;flex:1;font-size:18px;color:#f6b7d8;font-weight:650;letter-spacing:.2px}
#pm-head .pm-ver{color:#a98ea0;font-size:12px}
#pm-wrap{display:flex;gap:0;min-height:420px}
#pm-nav{width:170px;flex-shrink:0;padding:10px;border-right:1px solid #3a2836;display:flex;flex-direction:column;gap:2px}
#pm-nav button{all:unset;cursor:pointer;padding:8px 12px;border-radius:8px;color:#d9c3d1;font-weight:550}
#pm-nav button:hover{background:#2a1f29}
#pm-nav button.on{background:#3b2536;color:#ffd0e6}
#pm-body{flex:1;min-width:0;padding:14px 18px 22px}
@media (max-width:700px){#pm-wrap{flex-direction:column}#pm-nav{width:auto;flex-direction:row;flex-wrap:wrap;border-right:0;border-bottom:1px solid #3a2836}}
#pm-page h3{margin:14px 0 8px;font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:#c993b4}
#pm-page h3:first-child{margin-top:0}
.pm-card{background:#251c25;border:1px solid #3a2836;border-radius:10px;padding:12px 14px;margin:0 0 10px}
.pm-row{display:flex;align-items:center;gap:12px;padding:7px 0;border-bottom:1px solid #2e232d}
.pm-row:last-child{border-bottom:0}
.pm-row .pm-l{flex:1;min-width:0}
.pm-row .pm-l b{display:block;font-weight:560;color:#f1e4ec}
.pm-row .pm-l small{display:block;color:#a98ea0;font-size:12px;margin-top:1px}
.pm-meter{height:10px;border-radius:6px;background:#140f15;overflow:hidden;border:1px solid #3a2836;margin:4px 0 2px}
.pm-meter i{display:block;height:100%;background:linear-gradient(90deg,#d66ba0,#f6b7d8)}
.pm-meter.milk i{background:linear-gradient(90deg,#d9d2c3,#fffaf0)}
.pm-meter.preg i{background:linear-gradient(90deg,#9a6bd6,#cdb7f6)}
.pm-meter.over i{background:linear-gradient(90deg,#d64b6b,#ff9aa8)}
.pm-stat{display:flex;justify-content:space-between;color:#cbb3c2;font-size:12.5px}
.pm-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}
#pm-page button.pm-b{font:inherit;cursor:pointer;border-radius:8px;border:1px solid #7a4a6b;background:#33232f;color:#f6dbe9;padding:5px 12px;min-height:30px}
#pm-page button.pm-b:hover{background:#43293c}
#pm-page button.pm-b.red{background:#5c1f2e;border-color:#b5506a;font-weight:650}
#pm-page button.pm-b.sm{font-size:12px;min-height:24px;padding:2px 8px}
#pm-page select,#pm-page input[type=number],#pm-page input[type=text]{font:inherit;background:#140f15;color:#f1e4ec;border:1px solid #5a3a50;border-radius:7px;padding:4px 8px;max-width:190px}
#pm-page input[type=number]{width:90px}
.pm-sw{position:relative;width:40px;height:22px;flex-shrink:0}
.pm-sw input{opacity:0;width:0;height:0}
.pm-sw span{position:absolute;inset:0;background:#3a2836;border-radius:22px;cursor:pointer;transition:.15s}
.pm-sw span:before{content:"";position:absolute;width:16px;height:16px;left:3px;top:3px;background:#a98ea0;border-radius:50%;transition:.15s}
.pm-sw input:checked+span{background:#b34f86}
.pm-sw input:checked+span:before{transform:translateX(18px);background:#fff}
.pm-tag{display:inline-block;font-size:11px;padding:1px 7px;border-radius:10px;background:#3b2536;color:#ffd0e6;margin:0 4px 2px 0}
.pm-ok{color:#9fe0b0}.pm-warn{color:#f2c46d}.pm-bad{color:#ff8fa3}
.pm-muted{color:#a98ea0;font-size:12.5px}
.pm-sgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:10px;margin-bottom:10px}.pm-sgrid .pm-card{margin:0}
.pm-srow{align-items:flex-start}.pm-srow .pm-l{min-width:42%}.pm-srow>span{flex:0 1 auto;max-width:56%;text-align:right;overflow-wrap:anywhere}
.pm-kw code{background:#140f15;border:1px solid #3a2836;border-radius:5px;padding:0 5px;color:#ffd9a8;font-size:12.5px}
.pm-kw li{margin:4px 0}
`;
  let box = null, tab = "stats";
  const TABS = [["stats", "Stats"], ["status", "Status"], ["room", "Room"], ["consent", "Consent"], ["giving", "Giving"], ["belly", "Belly"], ["gape", "Ass & pussy stretch"], ["breasts", "Breasts"], ["breeding", "Breeding"], ["toys", "Toys"], ["wash", "Washing"], ["narration", "Narration"], ["bnb", "BnB link"]];
  // settings rows: [key, label, help, type, options]
  const ROWS = {
    consent: [
      ["on", "Playmates on", "Master switch for everything this script does.", "bool"],
      ["consentMode", "Who can use me", "Who may cum in/on you, breed you, milk you and work your toys.", "sel", [["everyone", "Everyone (not blacklisted)"], ["friends", "Friends, whitelist, owner, lovers"], ["whitelist", "Whitelist, owner, lovers"], ["owner", "Owner and lovers only"]]],
      ["allowInside", "Cum inside me", "Off: loads land on you instead.", "bool"],
      ["allowOn", "Cum on me", "Off (with inside off): nothing changes on your body.", "bool"],
      ["allowBreed", "Breeding", "Loads in your pussy can get you pregnant. Off to start.", "bool"],
      ["allowMilking", "Milking", "Allowed people can drink from you (Suck/Lick on breasts or nipples).", "bool"],
      ["allowToys", "Others can work my toys", "Allowed people (and a toy's crafter) can trigger your crafted toys.", "bool"],
      ["allowInflate", "Inflation", "Inflatable toys can pump up your belly.", "bool"],
      ["shareStats", "Share my stats", "People in the room with Playmates see your stat summary in their Room tab.", "bool"],
      ["maxLoadMl", "Biggest load I accept (mL)", "Loads other people send you are capped to this size. 1 gallon is about 3785.", "num", [10, 40000]],
      ["whitelist", "Extra whitelist", "Member numbers, comma separated (on top of the game's whitelist).", "list"],
      ["blacklist", "Blacklist", "Member numbers, comma separated. Always blocked.", "list"],
    ],
    giving: [
      ["finish", "Where I finish", "When you cum while penetrating someone. /pm out [area] overrides it once.", "sel", [["inside", "Inside"], ["outside", "Pull out (on them)"], ["random", "Random"]]],
      ["loadMl", "Load size (mL)", "Your base load. ~5 realistic, 120 porn, 1000+ hyper.", "num", [1, 20000]],
      ["pentUp", "Pent-up loads", "Loads grow the longer since your last orgasm (up to 3x, more in chastity).", "bool"],
      ["squirt", "Squirt when I cum", "If you have a pussy. Licked at the time? It goes in their face.", "bool"],
      ["squirtMl", "Squirt size (mL)", "", "num", [1, 5000]],
    ],
    belly: [
      ["growBelly", "Belly grows", "Fullness and pregnancy round out your drawn belly (needs the Companion).", "bool"],
      ["bellyCap", "Belly capacity (mL)", "How much fills you to stage 4. Stretch adds to it.", "num", [200, 40000]],
      ["drainHalfLife", "Leak-out speed (min)", "Half-life of cum in an unplugged pussy/ass. Plugs and belts hold it in.", "num", [1, 1440]],
      ["digestHalfLife", "Digest speed (min)", "Half-life of what went down your throat.", "num", [5, 2880]],
      ["stretchOn", "Stretching", "Overfilling stretches you: you hold more next time.", "bool"],
      ["stretchRate", "Stretch speed", "", "sel", [["slow", "Slow"], ["normal", "Normal"], ["fast", "Fast"]]],
      ["stretchRecover", "Stretch recovery", "Shrinks back while you're under half full.", "sel", [["none", "Never (permanent)"], ["slow", "Slow"], ["normal", "Normal"]]],
      ["stretchShow", "Show stretch", "A heavily stretched belly keeps a soft curve even when empty.", "bool"],
    ],
    breasts: [
      ["growChest", "Breasts grow", "Milk, pregnancy and stretch add cup sizes to the drawn body.", "bool"],
      ["lactation", "Lactation", "", "sel", [["off", "Off"], ["pregnancy", "From pregnancy (and toys)"], ["always", "Always"]]],
      ["milkRate", "Milk per hour (mL)", "", "num", [1, 5000]],
      ["milkCap", "Breast capacity (mL)", "Overfull breasts leak (bare) and stretch.", "num", [50, 20000]],
      ["maxMilkCups", "Cups when full", "Extra cup sizes at full capacity.", "num", [0, 8]],
      ["maxStretchCups", "Max permanent stretch (cups)", "", "num", [0, 6]],
    ],
    breeding: [
      ["fertile", "Fertile", "Needs Breeding on (Consent) and a pussy.", "bool"],
      ["contraception", "Contraception", "Loads never take.", "bool"],
      ["conceiveChance", "Chance per load (%)", "", "num", [0, 100]],
      ["pregDays", "Pregnancy length (days, real time)", "", "num", [0.05, 60]],
      ["litterMax", "Most babies at once", "", "num", [1, 6]],
    ],
    narration: [
      ["narrate", "Narration", "Room: everyone sees the lines. Only me: just you. Off: silent (status still updates).", "sel", [["room", "Room"], ["local", "Only me"], ["off", "Off"]]],
      ["ambient", "Ambient lines", "Precum/leaking (chastity aware), drips, sloshing, full breasts.", "bool"],
      ["ambientEvery", "Ambient every (min)", "", "num", [2, 120]],
      ["fuckLines", "Lines while being fucked", "Short lines about your body while someone penetrates you (cage and no cage, per hole).", "bool"],
      ["fuckEvery", "Seconds between fucking lines", "", "num", [8, 600]],
      ["plugLines", "Plug lines", "Held-in lines while plugged full, and a gush when a plug comes out.", "bool"],
    ],
    bnb: [
      ["companionFeed", "Feed the BnB Companion", "Your belly stage and cups go to the Companion's drawn body (and to everyone in the room with it).", "bool"],
      ["bridgeStack", "With BnB's Dispensary too", "Max: the bigger belly wins. Add: both stack (capped at 4).", "sel", [["max", "Bigger wins"], ["add", "Add together"]]],
    ],
  };
  ROWS.gape = [
    ["gapeOn", "Hole stretching", "Toys in your ass or pussy open it to their size, use trains it, and it recovers over time.", "bool"],
    ["gapeTrain", "Training speed", "How fast being stretched becomes your new usual size.", "sel", [["slow", "Slow"], ["normal", "Normal"], ["fast", "Fast"]]],
    ["gapeRecover", "Long-term recovery", "How fast your trained size shrinks once nothing has been in it for 6 hours.", "sel", [["none", "Never (permanent)"], ["slow", "Slow (1/4 size a day)"], ["normal", "Normal (3/4 size a day)"], ["fast", "Fast (2 sizes a day)"]]],
    ["gapeOpenSpeed", "Opening speed (sizes/hour)", "How fast a toy opens you up to its size.", "num", [0.5, 60]],
    ["gapeCloseSpeed", "Closing speed (sizes/hour)", "How fast the open hole tightens back to your trained size after a toy comes out.", "num", [0.1, 30]],
    ["gapeHurt", "Too-big toys hurt", "Oversized toys give aching lines and lower arousal instead of raising it.", "bool"],
    ["cockSize", "Cock / strap-on size (1-10)", "Size used when someone penetrates you.", "num", [1, 10]],
    ["gapeFeed", "Feed BnB's drawn ass", "Passes your trained ass size to the Companion's ass-growth slot (it may not be drawn yet).", "bool"],
  ];
  ROWS.wash = [
    ["allowWash", "Others can wash me", "Allowed people can wash or rinse you with /pm wash <you> or the Room tab.", "bool"],
    ["washInk", "Wash off body writing", "Also remove BnB's body writing (\"BREEDER\" and so on). A full wash only; a rinse never does.", "bool"],
    ["washMesses", "Wash the Companion's drawn messes", "The goo the Companion draws on you comes off too.", "bool"],
    ["washBnb", "Use BnB's own wash", "Runs the Companion's own wash on your screen only, so the drawn goo comes off right away. Off: its saved list is emptied and the goo leaves on your next reload.", "bool"],
  ];
  ROWS.body = [
    ["anatomy", "Body type", "Auto reads your game body and crafted items (\"futa\", \"real cock\"...). Pick one to decide it yourself; Both = futa (cums and squirts).", "sel", [["auto", "Auto"], ["pussy", "Pussy"], ["cock", "Cock"], ["both", "Both (futa)"]]],
    ["breasts", "Breasts", "Auto: flat-chested bodies have none (no milk card, no cup growth lines).", "sel", [["auto", "Auto"], ["yes", "Yes"], ["no", "No (flat)"]]],
  ];
  ROWS.toys = [
    ["autoEvery", "Auto toys every (min)", "How often a toy with auto / random / possessed / timer acts on its own (power makes it faster).", "num", [0.5, 120]],
  ];
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  function rowHtml([k, label, help, type, opt]) {
    let ctl = "";
    if (type === "bool") ctl = `<label class="pm-sw"><input type="checkbox" data-k="${k}" ${S[k] ? "checked" : ""}><span></span></label>`;
    else if (type === "sel") ctl = `<select data-k="${k}">${opt.map(([v, l]) => `<option value="${v}" ${S[k] === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
    else if (type === "num") ctl = `<input type="number" data-k="${k}" data-num="1" min="${opt[0]}" max="${opt[1]}" step="any" value="${esc(S[k])}">`;
    else if (type === "list") ctl = `<input type="text" data-k="${k}" data-list="1" placeholder="12345, 67890" value="${esc((S[k] || []).join(", "))}">`;
    return `<div class="pm-row"><div class="pm-l"><b>${esc(label)}</b>${help ? `<small>${esc(help)}</small>` : ""}</div>${ctl}</div>`;
  }
  const meter = (frac, cls) => `<div class="pm-meter ${cls || ""}"><i style="width:${Math.round(clamp(frac, 0, 1) * 100)}%"></i></div>`;
  function statusHtml() {
    const f = bellyFrac(), b = ST.belly, mc = milkCap();
    const toys = myToys();
    return `<div class="pm-grid">
      <div class="pm-card"><h3>Belly</h3>${meter(f, f > 1 ? "over" : "")}
        <div class="pm-stat"><span>${amountSay(liquidTotal() + airTotal())} / ${amountSay(bellyCap())}</span><span>${Math.round(f * 100)}% · stage ${ourBellyStage()}</span></div>
        <div class="pm-muted" style="margin-top:6px">Pussy ${amountSay(b.vulva.ml)} · Ass ${amountSay(b.butt.ml)} · Stomach ${amountSay(b.stomach.ml)}${airTotal() ? " · Toys " + amountSay(airTotal()) : ""}</div>
        <div class="pm-muted">Stretched +${amountSay(ST.stretch)}${plugged(P(), "vulva") || plugged(P(), "butt") ? " · <span class='pm-ok'>plugged</span>" : ""}</div></div>
      <div class="pm-card"><h3>Breasts</h3>${meter(ST.breast.milk / mc, "milk")}
        <div class="pm-stat"><span>${amountSay(ST.breast.milk)} / ${amountSay(mc)}</span><span>+${ourCups()} cups</span></div>
        <div class="pm-muted" style="margin-top:6px">${lactating() ? "<span class='pm-ok'>Lactating</span>" : "Not lactating"} · stretch +${ST.breast.stretchCups.toFixed(1)} cups</div></div>
      <div class="pm-card"><h3>Womb</h3>${ST.preg ? meter(pregProgress(), "preg") + `<div class="pm-stat"><span>By ${esc(ST.preg.sireName)}</span><span>${Math.round(pregProgress() * 100)}% · due ${new Date(ST.preg.due).toLocaleString()}</span></div>` : `<div class="pm-muted">${S.allowBreed && S.fertile && !S.contraception ? "Fertile, not pregnant" : "Not breedable (see Consent / Breeding)"}</div>`}</div>
    </div>
    <div class="pm-card"><h3>Your crafted toys</h3>${toys.length ? toys.map((t) => `<div class="pm-row"><div class="pm-l"><b>${esc(t.label)}</b><small>${esc(t.group)} · ${Object.keys(t.a).map((k) => `<span class="pm-tag">${k}</span>`).join("")}</small></div>${toyActs(t).map((a) => `<button class="pm-b sm" data-toy="${esc(t.key)}" data-act="${a}">${a}</button>`).join(" ")}</div>`).join("") : `<div class="pm-muted">None. Craft an item with the keywords in the Toys tab and wear it.</div>`}</div>
    <div class="pm-card"><h3>Stats</h3><div class="pm-muted">Everything is on the <b>Stats</b> tab. Quick view: loads in you ${ST.stats.loadsIn} (${amountSay(ST.stats.mlTaken)}) · on you ${ST.stats.loadsOn} · given ${ST.stats.loadsGiven} · squirts ${ST.stats.squirts} · bred ${ST.stats.bred} · births ${ST.stats.births} · overfills ${ST.stats.overfills} · milked ${amountSay(ST.stats.milked)}</div></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="pm-b red" data-do="safeword">Safeword: empty me</button><button class="pm-b" data-do="wash">Wash off stains</button><button class="pm-b" data-do="resetStretch">Reset stretch</button><button class="pm-b" data-do="resetStats">Reset stats</button><button class="pm-b" data-do="pullout">Pull out next time</button></div>`;
  }
  function roomHtml() {
    const list = [...peers.entries()].filter(([mn]) => charOf(mn));
    if (!list.length) return `<div class="pm-card pm-muted">Nobody else in this room is running BnB Playmates (or they haven't said hello yet).</div>`;
    return list.map(([mn, p]) => `<div class="pm-card"><div class="pm-row"><div class="pm-l"><b>${esc(nameOf(mn))} <span class="pm-muted">#${mn}</span></b><small>belly stage ${p.stage | 0} · +${p.cups | 0} cups${p.preg ? " · pregnant" : ""} · v${esc(p.ver)}</small></div>
      <button class="pm-b sm" data-out="${mn}">Pull out on them next</button> <button class="pm-b sm" data-wash="${mn}">Wash them</button></div>
      <div class="pm-muted">${(() => { const C = charOf(mn); return C ? "Body: " + esc(anaWord(anatomy(C))) : ""; })()}${p.sum ? "<br>" + esc(p.sum) : ""}</div>
      ${(p.toys || []).map((t) => `<div class="pm-row"><div class="pm-l"><b>${esc(t.label)}</b><small>${esc(t.key)}</small></div>${(t.acts || []).map((a) => `<button class="pm-b sm" data-rtoy="${mn}" data-key="${esc(t.key)}" data-act="${esc(a)}">${esc(a)}</button>`).join(" ")}</div>`).join("") || `<div class="pm-muted">No toys.</div>`}</div>`).join("");
  }
  function toysHtml() {
    return `<div class="pm-card pm-kw"><h3>Crafting toys</h3><p class="pm-muted">Craft any item (plug, dildo, vibrator, nipple clamps, gag...) and put these words in its <b>name or description</b>. Wear it (or have it put on you) and the script finds it. You get a note in chat when it does, and <code>/pm debug</code> shows how every crafted item was read.</p><p class="pm-muted">Amounts are small next to your belly capacity (2 L by default): <code>100ml</code> is a few percent, so no belly shows until it adds up. Use bigger amounts like <code>500ml</code>, or lower Belly capacity on the Belly tab. The belly and breasts are only drawn if BnB's Companion is installed.</p><ul>
      <li><code>inflatable</code> / <code>expanding</code> / <code>swells</code>: pumps your belly up (deflate too). <code>up to 3 L</code> sets the max.</li>
      <li><code>squirting</code> / <code>injects</code> / <code>floods</code> + a liquid (<code>cum</code>, <code>milk</code>, <code>slime</code>, <code>honey</code>, <code>water</code>): squirts it inside you. <code>500ml</code> sets how much each time. In the nipple/breast slot it fills your breasts.</li>
      <li><code>breeding</code> / <code>potent</code>: its cum can get you pregnant (sire: the crafter).</li>
      <li><code>vibrating</code> / <code>buzzing</code>: arousal. <code>thrusting</code> / <code>moving</code> / <code>squirming</code>: more arousal.</li>
      <li><code>milker</code> / <code>breast pump</code> / <code>suction</code>: milks you. <code>lactation</code> / <code>let-down</code>: makes you lactate while worn.</li>
      <li><code>auto</code> / <code>random</code> / <code>possessed</code> / <code>timer</code>: it acts on its own every few minutes.</li>
      <li><code>leaky</code> / <code>dripping</code> / <code>oozing</code>: it leaks its liquid on its own every few minutes (words like "stops leaking" are ignored).</li>
      <li><code>forced orgasm</code> / <code>makes you cum</code>: its climax action pushes you over the edge (never random).</li>
      <li><code>gentle</code> / <code>strong</code> / <code>brutal</code>: power.</li></ul>
      <h3>Plugs, cages and belts</h3><p class="pm-muted">Anything worn in the butt or pussy slot plugs that hole: cum stays in, you get "held in" lines, and pulling it out lets most of it gush out. Put <code>hollow</code>, <code>tunnel</code>, <code>leaky</code> or <code>draining</code> in the craft to make it NOT seal. A crafted item with <code>cock cage</code> or <code>chastity cage</code> counts as a cage, and <code>chastity belt</code> counts as a belt. Hyphens and underscores count as spaces. If a craft does nothing, type <code>/pm debug</code> to see exactly how it was read. BnB's Dispensary owns the words <code>horny</code>, <code>hungry</code> and its seed/breeding gear, so those aren't read here.</p><h3>Sizes and stretching</h3><p class="pm-muted">Whatever is worn in the butt or pussy slot has a size from 1 to 10: plugs about 3, beads and eggs about 2, dildos about 5, pump-ups grow with their inflation. Put <code>tiny</code> / <code>small</code>, <code>big</code> / <code>thick</code>, <code>huge</code> or <code>monster</code> in the craft to move it, or <code>size 8</code> to set it exactly. <code>trainer</code> / <code>stretcher</code> / <code>gaper</code> trains you twice as fast; <code>cruel</code> hurts and trains faster. See the Ass &amp; pussy stretch tab.</p>
      <h3>Strap-ons and dildos that cum</h3><p class="pm-muted">A crafted strap-on or dildo used with the game's <b>Penetrate</b> action, with <code>cum</code> / <code>ejaculating</code> / <code>squirting</code> / <code>breeding</code> in its craft and an amount (e.g. <code>750ml</code>), fills them when the wearer cums. <code>/pm toy &lt;who&gt; &lt;action&gt;</code> works others' toys (if they allow you).</p></div>`;
  }
  function bnbHtml() {
    const comp = companionHere(), disp = realDispensary(), mah = !!W.__MAH_LOADED__;
    return `<div class="pm-card"><h3>What's loaded</h3>
      <div class="pm-row"><div class="pm-l"><b>Farmhand Companion</b><small>Draws the belly, breasts and messes for you and everyone with it.</small></div>${comp ? "<span class='pm-ok'>found</span>" : "<span class='pm-warn'>not found</span>"}</div>
      <div class="pm-row"><div class="pm-l"><b>Farmhand's Dispensary</b><small>Optional. Its seed, growth and pregnancy merge with ours.</small></div>${disp ? "<span class='pm-ok'>found v" + esc(bridge.real.version || "?") + "</span>" : "<span class='pm-muted'>not installed (stand-in used)</span>"}</div>
      <div class="pm-row"><div class="pm-l"><b>Bridge</b><small>Belly stage we hand the Companion / extra cups.</small></div><span>${(W.FarmhandDispensary && W.FarmhandDispensary.seedBelly) ? W.FarmhandDispensary.seedBelly() : "-"} / +${(W.FarmhandDispensary && W.FarmhandDispensary.grow) ? (W.FarmhandDispensary.grow().cup | 0) : "-"}</span></div>
      ${mah ? `<div class="pm-row"><div class="pm-l"><b class="pm-warn">BC Master Addon is also running</b><small>Turn off its "Feed the Farmhand Companion" (Body Proportions) so the two don't fight over the drawn body.</small></div></div>` : ""}
      <p class="pm-muted">Drawn body not changing? In the Companion: Preferences → Extensions → Farmhand Companion → switch the drawn body on, and pick "belly: auto". Messes need its "Farm can mark my body" toggle.</p></div>`;
  }
  function gapeHtml() {
    const card = (h) => { const g = ST.gape[h]; return `<div class="pm-card"><h3>${holeName(h)}</h3>${meter(g.open / 10, g.open > g.trained + 0.5 ? "over" : "")}<div class="pm-stat"><span>Open now ${g.open.toFixed(1)} / 10 (${gapeLabel(g.open)})</span><span>Trained ${g.trained.toFixed(1)} (${gapeLabel(g.trained)})</span></div><div class="pm-muted" style="margin-top:6px">${plugItem(P(), h) ? "Something is in it right now." : "Empty."}</div></div>`; };
    return `<div class="pm-grid">${card("butt")}${card("vulva")}</div><div style="display:flex;gap:8px;flex-wrap:wrap;margin:0 0 10px"><button class="pm-b" data-do="gapeClose">Close up (back to trained)</button><button class="pm-b" data-do="gapeReset">Reset training</button></div><p class="pm-muted">Open is how wide you are right now; it follows whatever is in you and tightens back on its own once it is out. Trained is your usual size: use pushes it up slowly, and it only comes back down after hours with nothing in you (set the speed below). Also: <code>/pm ass</code>, <code>/pm ass close</code>, <code>/pm ass reset</code>.</p>`;
  }
  function draw() {
    if (!box) return;
    const body = tab === "stats" ? statsHtml() : tab === "status" ? statusHtml() : tab === "room" ? roomHtml() : tab === "toys" ? toysHtml() + `<div class="pm-card">${ROWS.consent.filter((r) => /Toys|Inflate/.test(r[0])).map(rowHtml).join("") + ROWS.toys.map(rowHtml).join("")}</div>`
      : (tab === "bnb" ? bnbHtml() : tab === "gape" ? gapeHtml() : tab === "wash" ? washHtml() : "") + `<div class="pm-card">${(ROWS[tab] || []).map(rowHtml).join("")}</div>`;
    const scroll = box.querySelector("#pm-body") ? box.querySelector("#pm-body").scrollTop : 0;
    box.innerHTML = `<div id="pm-head"><h2>💦 BnB Playmates</h2><span class="pm-ver">v${VERSION}</span><button class="pm-b" data-do="close">Close</button></div>
      <div id="pm-wrap"><div id="pm-nav">${TABS.map(([id, l]) => `<button data-tab="${id}" class="${tab === id ? "on" : ""}">${l}</button>`).join("")}</div><div id="pm-body">${body}</div></div>`;
    box.querySelector("#pm-body").scrollTop = scroll;
  }
  function onBoxClick(e) {
    const el = e.target.closest("button"); if (!el) return;
    if (el.dataset.tab) { tab = el.dataset.tab; draw(); return; }
    if (el.dataset.toy) { const t = myToys().find((x) => x.key === el.dataset.toy); if (t) toyAct(t, el.dataset.act, me()); draw(); return; }
    if (el.dataset.rtoy) { send("toy", { key: el.dataset.key, act: el.dataset.act }, Number(el.dataset.rtoy)); return; }
    if (el.dataset.wash) { send("wash", { mode: "wash" }, Number(el.dataset.wash)); local("Washing " + nameOf(Number(el.dataset.wash)) + "..."); return; }
    if (el.dataset.reset) { if (W.confirm && !W.confirm("Reset these stats?")) return; resetCard(el.dataset.reset); save(); draw(); return; }
    if (el.dataset.out) { nextFinish = { mode: "on", area: null }; local("Next time you finish, you'll pull out."); return; }
    switch (el.dataset.do) {
      case "close": closePage(true); break;
      case "safeword": safeword(); break;
      case "resetStretch": ST.stretch = 0; ST.breast.stretchCups = 0; save(); bridgeNudge(); draw(); break;
      case "gapeClose": gapeClose(false); bridgeNudge(); draw(); break;
      case "gapeReset": gapeClose(true); bridgeNudge(); draw(); break;
      case "wash": washBody("wash", me()); draw(); break;
      case "rinse": washBody("rinse", me()); draw(); break;
      case "resetStats": ST.stats = freshStats(); ST.partners = {}; ST.log = []; save(); draw(); break;
      case "pullout": nextFinish = { mode: "on", area: null }; local("Next time you finish, you'll pull out."); break;
    }
  }
  function onBoxChange(e) {
    const el = e.target, k = el.dataset && el.dataset.k; if (!k) return;
    if (el.type === "checkbox") S[k] = el.checked;
    else if (el.dataset.num) { const r = Object.values(ROWS).flat().find((x) => x[0] === k), o = r ? r[4] : [0, 1e9]; S[k] = clamp(Number(el.value) || 0, o[0], o[1]); }
    else if (el.dataset.list) S[k] = String(el.value).split(/[\s,;]+/).map(Number).filter((n) => n > 0).slice(0, 200);
    else S[k] = el.value;
    anaCache.clear();
    save(); bridgeNudge(); helloSoon();
    if (el.type !== "number" && el.type !== "text") draw();
  }
  function openBox() {
    if (box) { draw(); return; }
    if (!document.getElementById("pm-style")) { const s = document.createElement("style"); s.id = "pm-style"; s.textContent = CSS; document.head.appendChild(s); }
    box = document.createElement("div"); box.id = "pm-page";
    box.addEventListener("click", onBoxClick); box.addEventListener("change", onBoxChange);
    box.addEventListener("keydown", (e) => e.stopPropagation());   // typing in fields mustn't reach the game
    document.body.appendChild(box); draw();
  }
  function closePage(viaButton) {
    if (box) { box.remove(); box = null; }
    if (viaButton && W.CurrentScreen === "Preference" && typeof W.PreferenceSubscreenExtensionsClear === "function") { try { W.PreferenceSubscreenExtensionsClear(); } catch (e) { /* fine */ } }
  }
  function refreshPage() { if (box) { const a = document.activeElement; if (a && box.contains(a) && /^(SELECT|INPUT)$/.test(a.tagName)) return; draw(); } }
  function openPage() {
    try { if (typeof W.PreferenceSubscreenExtensionsOpen === "function") { W.PreferenceSubscreenExtensionsOpen(MOD); return; } } catch (e) { /* below */ }
    openBox();
  }
  function registerPage() {
    if (typeof W.PreferenceRegisterExtensionSetting !== "function") { warn("no Extensions menu in this game version; use /pm page"); return; }
    try {
      W.PreferenceRegisterExtensionSetting({ Identifier: MOD, ButtonText: "BnB Playmates",
        load: () => openBox(), run: () => {}, click: () => {}, exit: () => { closePage(false); return true; }, unload: () => closePage(false) });
    } catch (e) { warn("Extensions page:", e); }
  }

  // ── STATS PAGE (0.6.0): everything Playmates tracks, one card per body part; cards for parts you don't have are hidden ──
  const dur = (ms) => { const m = Math.round((Number(ms) || 0) / MIN); return m < 60 ? m + " min" : m < 1440 ? (m / 60).toFixed(1).replace(/\.0$/, "") + " h" : (m / 1440).toFixed(1).replace(/\.0$/, "") + " days"; };
  const ago = (t) => { const s = Math.max(0, (now() - t) / 1000); return s < 90 ? "just now" : s < 5400 ? Math.round(s / 60) + " min ago" : s < 129600 ? Math.round(s / 3600) + " h ago" : Math.round(s / 86400) + " days ago"; };
  const ballsFull = () => clamp(ST.lastClimax ? (now() - ST.lastClimax) / (12 * HOUR) : 1, 0, 1);
  const wetness = () => { const A = arousal(); return A ? clamp((Number(A.Progress) || 0) / 100, 0, 1) : 0; };
  const AREA_NAME = { face: "face", forehead: "forehead", chest: "chest", tummy: "belly", hair: "hair", thighs: "thighs", back: "back" };
  function statRow(label, value, sub) { return `<div class="pm-row pm-srow"><div class="pm-l"><b>${esc(label)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</div><span>${esc(value)}</span></div>`; }
  function statCard(title, inner, reset) { return `<div class="pm-card"><h3 style="display:flex;align-items:center">${esc(title)}${reset ? `<button class="pm-b sm" style="margin-left:auto" data-reset="${reset}">reset</button>` : ""}</h3>${inner}</div>`; }
  function holeStatsHtml(h, hs) {
    const g = ST.gape[h], s = ST.stats;
    return (g ? meter(g.open / 10, g.open > g.trained + 0.5 ? "over" : "") + statRow("Stretch now", g.open.toFixed(1) + " / 10 · " + gapeLabel(g.open)) + statRow("Trained size", g.trained.toFixed(1) + " · " + gapeLabel(g.trained), "Your usual size; use pushes it up, rest brings it back.") : "") +
      statRow("Times used", String(s.uses[hs] || 0), "Scenes: a new one starts after 3 minutes with nothing from that person.") +
      statRow("Biggest taken", s.biggest[hs] ? s.biggest[hs].toFixed(0) + " / 10" : "-") +
      (h !== "stomach" ? statRow("Holding now", amountSay(ST.belly[h].ml) + (plugged(P(), h) ? " · plugged" : "")) : statRow("Swallowed", amountSay(s.swallowed), "Everything that went down your throat."));
  }
  function statsHtml() {
    const C = P(), a = anatomy(C), s = ST.stats, cg = chastity(C), pr = pronouns(C), f = bellyFrac(), mc = milkCap();
    const cards = [];
    cards.push(statCard("Body", statRow("Body", anaWord(a), "From " + a.source + (a.source === "setting" ? "" : ". Change it below if it's wrong.")) +
      statRow("Pronouns", pr.he + "/" + pr.him) +
      statRow("Chastity", cg.cage ? "caged" + (cg.belt ? " + belt" : "") : cg.belt ? "belted" : "free") +
      statRow("Plugs in", ["butt", "vulva"].filter((h) => plugItem(C, h) && (h === "butt" || a.pussy)).map((h) => holeWord(h) + " (" + plugLabel(C, h) + ")").join(", ") || "none") +
      statRow("Arousal", arousal() ? Math.round(wetness() * 100) + "%" : "meter off") +
      statRow("Orgasms", s.orgasms + (s.ruined ? " · " + s.ruined + " ruined" : ""), ST.lastClimax ? "Last " + ago(ST.lastClimax) : "None yet") +
      statRow("Time caged / belted / plugged", dur(s.ms.cage) + " / " + dur(s.ms.belt) + " / " + dur(s.ms.plug)) +
      ROWS.body.map(rowHtml).join(""), "body"));
    cards.push(statCard("Belly", meter(f, f > 1 ? "over" : "") +
      statRow("Fullness", Math.round(f * 100) + "% · stage " + ourBellyStage() + " of 4", amountSay(liquidTotal() + airTotal()) + " of " + amountSay(bellyCap())) +
      statRow("Inside", (a.pussy ? "pussy " + amountSay(ST.belly.vulva.ml) + " · " : "") + "ass " + amountSay(ST.belly.butt.ml) + " · stomach " + amountSay(ST.belly.stomach.ml) + (airTotal() ? " · toys " + amountSay(airTotal()) : "")) +
      statRow("Stretched", "+" + amountSay(ST.stretch), "Extra room earned by overfilling.") +
      statRow("Loads taken", s.loadsIn + " · " + amountSay(s.mlTaken)) + statRow("Overfills", String(s.overfills)) +
      statRow("Sent to BnB", "belly stage " + bridgeStageOut()), "belly"));
    cards.push(statCard("Ass", holeStatsHtml("butt", "butt") + statRow("Ass size sent to BnB", ourAssStep() + " / 3", "BnB's drawn body doesn't show ass size yet."), "butt"));
    if (a.pussy) cards.push(statCard("Pussy", holeStatsHtml("vulva", "vulva") + statRow("Wetness", Math.round(wetness() * 100) + "%") + statRow("Squirts", s.squirts + (s.squirtFaces ? " · " + s.squirtFaces + " in someone's face" : "")), "vulva"));
    cards.push(statCard("Throat", holeStatsHtml("stomach", "throat"), "throat"));
    if (a.cock) cards.push(statCard("Cock", statRow("State", cg.cage ? "locked in a cage" : "free") +
      statRow("Loads given", s.loadsGiven + " · " + amountSay(s.mlGiven)) +
      statRow("People fucked / pegged / toyed", s.fucked + " / " + s.pegged + " / " + s.toyed, "Scenes you started.") +
      statRow("Load size", amountSay(Math.round((Number(S.loadMl) || 120) * pentUpX())), "Your setting × pent-up right now."), "cock"));
    else if (s.pegged || s.toyed) cards.push(statCard("Giving", statRow("People pegged / toyed", s.pegged + " / " + s.toyed), "cock"));
    if (a.cock) cards.push(statCard("Balls", meter(ballsFull(), "milk") + statRow("Full", Math.round(ballsFull() * 100) + "%", "Refill over about 12 h after you cum.") + statRow("Pent-up", "×" + pentUpX().toFixed(2)), ""));
    if (a.breasts || ST.breast.milk > 0) cards.push(statCard("Breasts", meter(ST.breast.milk / mc, "milk") +
      statRow("Milk", amountSay(ST.breast.milk) + " / " + amountSay(mc) + (lactating() ? " · lactating" : "")) +
      statRow("Cups added", "+" + ourCups() + " (stretch +" + ST.breast.stretchCups.toFixed(1) + ")") +
      statRow("Milked", amountSay(s.milked) + " · " + s.milkedTimes + " times"), "breasts"));
    if (a.pussy || s.bred || s.births) cards.push(statCard("Breeding", (ST.preg ? meter(pregProgress(), "preg") + statRow("Pregnant", "by " + ST.preg.sireName + " · " + Math.round(pregProgress() * 100) + "%", "Due " + new Date(ST.preg.due).toLocaleString() + (ST.preg.n > 1 ? " · " + ST.preg.n + " babies" : "")) : statRow("Pregnant", "no", S.allowBreed && S.fertile && !S.contraception ? "Fertile" : "Not breedable (Consent / Breeding tabs)")) +
      statRow("Times bred / births", s.bred + " / " + s.births), "breed"));
    const areas = Object.entries(s.byArea).sort((x, y) => y[1] - x[1]).map(([k, v]) => (AREA_NAME[k] || k) + " " + v).join(", ");
    cards.push(statCard("Mess & wash", statRow("Loads on you", s.loadsOn + " · " + amountSay(s.mlOn), areas || "No areas yet") +
      statRow("Drawn messes on you now", String(drawnMessCount())) + statRow("Washes", s.washes + (s.washedBy ? " · " + s.washedBy + " by someone else" : "")), "mess"));
    const pl = Object.entries(ST.partners).sort((x, y) => y[1].n - x[1].n).slice(0, 6);
    cards.push(statCard("Partners", pl.length ? pl.map(([mn, p]) => statRow(p.name + " #" + mn, p.n + "×", "Last: " + p.what + ", " + ago(p.last))).join("") : `<div class="pm-muted">Nobody yet.</div>`, "partners"));
    cards.push(statCard("History", ST.log.length ? ST.log.slice().reverse().map(([t, x]) => statRow(x, ago(t))).join("") : `<div class="pm-muted">Nothing yet. Things that happen to you show up here.</div>`, "log"));
    return `<div class="pm-muted" style="margin:0 0 10px">Counting since ${new Date(s.since || now()).toLocaleDateString()}. <code>/pm stats</code> prints a short version in chat.</div><div class="pm-sgrid">${cards.join("")}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="pm-b red" data-do="resetStats">Reset all stats</button></div>`;
  }
  function resetCard(k) {
    const s = ST.stats, f = freshStats();
    if (k === "body") { s.orgasms = 0; s.ruined = 0; s.ms = f.ms; }
    else if (k === "belly") { s.loadsIn = 0; s.mlTaken = 0; s.overfills = 0; }
    else if (k === "butt" || k === "vulva" || k === "throat") { s.uses[k] = 0; s.biggest[k] = 0; if (k === "throat") s.swallowed = 0; if (k === "vulva") { s.squirts = 0; s.squirtFaces = 0; } }
    else if (k === "cock") { s.loadsGiven = 0; s.mlGiven = 0; s.fucked = 0; s.pegged = 0; s.toyed = 0; }
    else if (k === "breasts") { s.milked = 0; s.milkedTimes = 0; }
    else if (k === "breed") { s.bred = 0; s.births = 0; }
    else if (k === "mess") { s.loadsOn = 0; s.mlOn = 0; s.byArea = {}; s.washes = 0; s.washedBy = 0; }
    else if (k === "partners") ST.partners = {};
    else if (k === "log") ST.log = [];
  }
  // one line for others (Room tab, when "Share my stats" is on) and a few for /pm stats
  function statSummary() {
    const s = ST.stats, a = anatomy(P());
    return [anaWord(a), "belly " + Math.round(bellyFrac() * 100) + "%", "ass used " + s.uses.butt + "×", a.pussy ? "pussy used " + s.uses.vulva + "×" : "", "throat " + s.uses.throat + "×",
      s.loadsIn ? s.loadsIn + " loads taken" : "", a.cock && s.loadsGiven ? s.loadsGiven + " loads given" : "", ST.preg ? "pregnant" : "", s.births ? s.births + " births" : ""].filter(Boolean).join(" · ");
  }
  function statsText() {
    const s = ST.stats, a = anatomy(P());
    return ["Body: " + anaWord(a) + " (from " + a.source + ")",
      "Belly " + Math.round(bellyFrac() * 100) + "% (stage " + ourBellyStage() + ") · loads taken " + s.loadsIn + " (" + amountSay(s.mlTaken) + ") · swallowed " + amountSay(s.swallowed) + " · overfills " + s.overfills,
      "Ass: used " + s.uses.butt + "×, biggest " + (s.biggest.butt || "-") + ", trained " + ST.gape.butt.trained.toFixed(1) + (a.pussy ? " · Pussy: used " + s.uses.vulva + "×, biggest " + (s.biggest.vulva || "-") + ", squirts " + s.squirts : "") + " · Throat: used " + s.uses.throat + "×",
      (a.cock ? "Cock: " + s.loadsGiven + " loads given (" + amountSay(s.mlGiven) + ") · " : "") + "fucked/pegged/toyed " + s.fucked + "/" + s.pegged + "/" + s.toyed + " · orgasms " + s.orgasms + (s.ruined ? " (" + s.ruined + " ruined)" : ""),
      "Breasts: " + amountSay(ST.breast.milk) + " milk, milked " + amountSay(s.milked) + " · bred " + s.bred + ", births " + s.births + " · loads on you " + s.loadsOn + " · washes " + s.washes,
      "Caged " + dur(s.ms.cage) + " · belted " + dur(s.ms.belt) + " · plugged " + dur(s.ms.plug) + " · the full list is on the Stats tab"].join("\n");
  }

  // ════════════════════════════════════════════════════════════════════════════════════════════════
  //  START
  // ════════════════════════════════════════════════════════════════════════════════════════════════
  W.BnBPlaymates = Object.freeze({
    version: VERSION, status: () => statusText(), stage: () => ourBellyStage(), cups: () => ourCups(),
    openPage: () => openPage(), safeword: () => safeword(), wash: () => washBody("wash", me()), rinse: () => washBody("rinse", me()),
  });
  bridgeInstall();   // as early as possible, so a Dispensary that loads after us lands in our setter
  let lastRoom = "";
  function start() {
    loadStore();
    installHooks();
    commands();
    registerPage();
    lastStage = fillStage(); lastPregStage = pregStage();
    if (W.__MAH_LOADED__) warn("BC Master Addon is also running: turn off its \"Feed the Farmhand Companion\" so the two bridges don't fight.");
    setInterval(() => {
      try {
        tick();
        const rn = inRoom() && W.ChatRoomData ? String(W.ChatRoomData.Name || "") : "";
        if (rn && rn !== lastRoom) { lastRoom = rn; peers.clear(); setTimeout(() => hello(true), 2000); }
        if (!rn) lastRoom = "";
        if (rn && now() - lastHello > 5 * MIN) hello(false);
        for (const [mn, p] of peers) if (now() - p.at > 15 * MIN || !charOf(mn)) peers.delete(mn);
        if (box && tab !== "consent" && tab !== "giving") refreshPage();
      } catch (e) { oops("tick", e); }
    }, 5000);
    log("v" + VERSION + " loaded. /pm for commands, Preferences → Extensions → BnB Playmates for settings.");
  }
  const t0 = now();
  const boot = setInterval(() => {
    const p = W.Player;
    if (!sdk && W.bcModSdk && typeof W.bcModSdk.registerMod === "function") {
      try { sdk = W.bcModSdk.registerMod({ name: MOD, fullName: "BnB Playmates", version: VERSION, repository: "https://github.com/Ziro2/bnb-playmates" }); } catch (e) { warn("mod SDK:", e); sdk = null; }
    }
    if (!p || typeof p.MemberNumber !== "number" || !p.ExtensionSettings) return;
    if (!sdk && now() - t0 < 15000) return;   // give BnB a moment to bring the SDK
    clearInterval(boot);
    try { start(); } catch (e) { warn("didn't start:", e); }
  }, 1000);
})();
