import { KEY, W, clamp, warn } from "./00-core.js";
import { petCleanSaved } from "../advanced/25-pet.js";
import { tetrisClean } from "../advanced/26-tetris.js";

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
  updCheck: true, updTold: "", updSeen: "",   // 0.15: update notices (see 27-update.js)
  pageFonts: true,             // load Bricolage Grotesque + Hanken Grotesk from Google Fonts for the settings window
  narrate: "room",              // room | local | off
  ambient: true, ambientEvery: 8,
  fuckLines: true, fuckEvery: 40, plugLines: true, autoEvery: 3,
  narrateNoPM: false,            // 0.34.31: off = "only my side" — never narrate a partner who lacks Playmates. on = the old fallback speaks for them so the moment isn't silent.
  allowWash: true, washInk: false, washMesses: true, washBnb: true,
  gapeOn: true, gapeTrain: "normal", gapeRecover: "normal", gapeOpenSpeed: 6, gapeCloseSpeed: 1.5, gapeHurt: true, cockSize: 4, gapeFeed: true,
  // giving
  finish: "inside",             // inside | outside | random
  loadMl: 120, partnerLoadMl: 0, pentUp: true,   // partnerLoadMl: 0.34 — inferred load size for a partner WITHOUT Playmates; 0 = use my own loadMl (09-room.js onOtherClimax)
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
  bnbBreedLines: "auto",   // 0.34.27: auto = when BnB's Dispensary books a load it narrates it and Playmates stays quiet; always = narrate both (old behaviour)
  // 0.7: moods, the action table, soreness, balls, finishing
  // 0.34.32: moodSeq is the arrival-order stamp of my last mood pick (one shared counter per client — see moodStamp in 16-moods-actions.js).
  // moodAt stays as the wall-clock stamp it always was: partners on 0.34.31 and older still read it, and moodWith falls back to it for unstamped peers.
  mood: "dirty", moodAt: 0, moodSeq: 0,
    // remote control (0.11): who may work my crafted toys, and how
    remoteWho: "friends", remoteActs: ["buzz", "thrust", "inflate", "deflate", "squirt", "pump", "leak"], remoteAllow: [], remoteDeny: [], remoteToyOff: [], remoteCrafter: true, remoteMax: 10, remoteLockFrom: "owner", actLines: true, actExtended: true, actEvery: 20, reactionStyle: "adaptive",
  soreOn: true, soreRecover: "normal",
  ballsOn: true, ballsRefill: 6, finishAsk: true, sealMin: 20,
  // 0.8: scenes and achievements
  sceneIdle: 8, recap: true, recapRoom: false, achNotes: true,
  // 0.10 desire lines
  desireLines: true, desireEvery: 6, desireTouch: true, heatSurges: true,
  // 0.12 phone: the round button on the game screen (position saved as fractions of the window)
  phoneBtn: true, phoneBtnPos: null,
  newsSeen: "",   // 0.20: the newest version you have looked at in the What's new app
  gameToys: true,   // 0.22: the Game toys section of the Remote app (the game's own vibrators)
  phoneLock: true, phoneWall: true, phoneDnd: "scene",   // 0.20 phone: lock screen, mood wallpaper, do not disturb (off | scene | always)
  // 0.16 items: the cock milker (asset BnbMilker), where it's painted on the body and how big
  itemsOn: true, lockItemsOn: true, itemX: 250, itemY: 470, itemSize: 100, itemOnTop: true, itemPanel: true,
  irlOn: false, irlLov: false, irlXt: false, irlLovIp: "", irlXtId: "", irlCap: 50, irlSec: 10, irlSync: true, irlRemote: false, irlMirror: false,   // 0.21: real toys (33-irl.js)
  locksOwned: {},   // 0.29 the Locks app: padlocks you bought, { id: count } (39-locks.js)
  kpresets: [], plpresets: [],   // 0.34: saved lock-up presets (Key app, fill sel()) and padlock presets (lock screen, fill the draft). Local only — never sent to the room.
  appsInit: false, appsOn: [],   // 0.26 the Store: which apps are installed (38-store.js)
  ckOn: false, ckEvery: 60, ckGrace: 5,   // 0.25 safety check-in (35-safety.js)
  tetStake: "off", tetGoal: 1000,    // 0.19 Tetris: play for a stake (off | mood | toy) and the score to beat
  keyDesire: true, keyBegEvery: 15, keyBadge: true, keyHolder: 0, keyHolderName: "", keyLastBeg: 0, keyHold: true,   // 0.17 Key app
  petAlerts: true, petBadge: true, petSocial: true,    // 0.14 pet: chat reminders, red dot, saying hi to other pets
  // 0.13 messages: the friends messenger on the phone
  msgOn: true, msgDnd: false, msgSound: true, msgTune: "chime", msgVolume: 40, msgVibrate: true, msgToast: true, msgReceipts: true, msgOnline: true,
};
const freshStats = () => ({ loadsIn: 0, loadsOn: 0, loadsGiven: 0, mlTaken: 0, squirts: 0, bred: 0, births: 0, overfills: 0, milked: 0,
  milkedTimes: 0, milkedCum: 0, milkedCumTimes: 0, orgasms: 0, ruined: 0, mlGiven: 0, mlOn: 0, swallowed: 0, fucked: 0, pegged: 0, toyed: 0, squirtFaces: 0, washes: 0, washedBy: 0,
  fisted: 0, fingered: 0, licked: 0, spanked: 0, bellyRubs: 0, aftercareGot: 0, aftercareGiven: 0, scenes: 0, bestSceneMl: 0,
  uses: { butt: 0, vulva: 0, throat: 0 }, biggest: { butt: 0, vulva: 0, throat: 0 }, byArea: {}, ms: { cage: 0, belt: 0, plug: 0 }, since: Date.now() });
const freshRemote = () => ({ lock: null, pending: null, holds: {}, grants: {}, asks: {}, pauseUntil: 0 });
const freshState = () => ({
  v: 3,
  belly: { vulva: { ml: 0, by: {}, kind: {} }, butt: { ml: 0, by: {}, kind: {} }, stomach: { ml: 0, by: {}, kind: {} }, air: {} },
  stretch: 0,                  // extra belly capacity in mL, earned by overfilling
  gape: { butt: { open: 1, trained: 1, at: 0, wide: false }, vulva: { open: 1, trained: 1, at: 0, wide: false } },
  breast: { milk: 0, stretchCups: 0, lactUntil: 0 },
  preg: null,                  // { sire, sireName, at, due, n }
  stats: freshStats(),
  partners: {},                // mn → { name, n, last, what }
  log: [],                     // last 25 events: [time, text]
  pet: null,                   // 0.14: the phone pet (see 25-pet.js)
  plcodes: {},   // 0.33: the codes I set on locks I placed, "wearer:group" -> code (only on my side; the wearer only ever gets a salted hash)
  plocks: {},   // 0.32: settings of the Playmates padlocks on me / placed by me (41-lock-items.js)
  plseal: {},   // 0.34: tamper seal of my padlock settings, "wearer:group" -> { snap }; lets plockTick notice wiped settings while a lock is still worn (41-lock-items.js)
  klock: null, kholds: {}, kreqs: {},   // 0.18: the key lock (see 31-chastity.js)
  kseal: null,   // 0.34: tamper seal of the key lock { id, core }; klockTick restores the core if saved data is edited to weaken the lock (31-chastity.js)
  news: [],                    // 0.20: the last few changelog entries the update checker saw [{ v, head, items }] (see 32-news.js)
  key: null,                   // 0.17: the Key app timer { start, end, begs, lastBeg, notified } (see 30-key.js)
  tetris: { best: 0, lines: 0, games: 0 },   // 0.15: Tetris on the phone (see 26-tetris.js)
  arcade: { tttWins: 0, tttDraws: 0, snakeBest: 0, memoryBest: 0, codeBest: 0, promptRolls: 0, games: 0, dailyCode: "" }, // 0.34.24 phone arcade records
  remote: freshRemote(),       // 0.11: lock, grants, asks (see 22-remote.js)
  lastClimax: 0, lastTick: 0,
  sore: { butt: 0, vulva: 0, throat: 0, cheeks: 0 }, careUntil: 0,   // 0.7
  balls: 1, seal: {},                                                  // 0.7: balls level 0-1; virtual plugs { hole: { until, by } }
  ach: {}, met: [], lastRecap: null, recaps: [], moodsUsed: [], dryOnce: false,   // 0.8
});
// the Key app's saved timer (see communication/30-key.js), checked on load. Lives here so loading settings never pulls in the phone.
function keyClean(k) {
  if (!k || typeof k !== "object") return null;
  const start = Number(k.start), end = Number(k.end);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  return { start, end: Math.min(end, start + 30 * 86400000), begs: clamp(Math.round(Number(k.begs) || 0), 0, 9999), lastBeg: Number(k.lastBeg) || 0, notified: !!k.notified, lock: !!k.lock, open: !!k.open };
}
const kClip = (x, n) => String(x == null ? "" : x).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, n);
// 0.26: what the keyholder decides while you're locked: may you play with your own toys (toys), may you change the key, remote and
// real-toy settings (set). Locks from before 0.26 keep toys allowed (that wasn't part of what was agreed); settings are locked either way.
const kRules = (r) => (r && typeof r === "object" ? { toys: !!r.toys, set: !!r.set } : { toys: true, set: false });
const kChoice = (c) => (c && typeof c === "object" && /^Item[A-Za-z]{1,30}$/.test(String(c.group)) && /^[A-Za-z0-9_]{1,60}$/.test(String(c.asset)) ? { group: String(c.group), asset: String(c.asset) } : null);
const kAnat = (a) => (a && typeof a === "object" ? { c: !!a.c, p: !!a.p } : null);
// the keyholder's rules, read by the places that would break them (settings, own toys)
const keyBlocks = (what) => { const L = ST.klock; return !!(L && L.rules && !L.rules[what]); };
const KEY_SETTINGS = /^(key|remote|irl|gameToys)/;
const keySettingLocked = (k) => KEY_SETTINGS.test(String(k)) && keyBlocks("set");
// 0.30 Playmate Locks: the five lock tiers. Padlocks bought before 0.30 turn into the nearest tier; the free "classic" one is the plain lock ("").
const TIER_IDS = ["role", "cipher", "chrono", "sole", "vault"], TIER_LEGACY = { trial: "role", mystery: "chrono", code: "cipher", longhaul: "vault" };
const kTier = (id) => { const t = TIER_LEGACY[String(id || "")] || String(id || ""); return TIER_IDS.includes(t) ? t : ""; };
const kPen = (v) => ([10, 30, 60].includes(Number(v)) ? Number(v) : 0);
const kLog = (l, n) => (Array.isArray(l) ? l : []).filter((e) => e && Number.isFinite(Number(e.t))).slice(-n).map((e) => ({ t: Number(e.t), s: kClip(e.s, 80) }));
const kDeps = (d) => (Array.isArray(d) ? d : []).slice(0, 3).filter((x) => x && Number.isInteger(Number(x.mn)) && Number(x.mn) > 0).map((x) => ({ mn: Number(x.mn), name: kClip(x.name, 40) }));
const kCmds = (c) => { const out = {}; if (c && typeof c === "object" && !Array.isArray(c)) for (const [mn, op] of Object.entries(c).slice(0, 4)) if (Number.isInteger(Number(mn)) && Number(mn) > 0 && Number.isSafeInteger(Number(op)) && Number(op) > 0) out[mn] = Number(op); return out; };
const kCode = (c) => (c && typeof c === "object" && /^[a-z0-9]{1,16}$/.test(String(c.salt)) && /^[a-z0-9]{1,16}$/.test(String(c.h)) ? { salt: String(c.salt), h: String(c.h) } : null);
// 0.18 key lock: mine (klock), the people whose key I hold (kholds) and requests waiting for me (kreqs). 0.23 adds penalties, a hideable timer, a code, more keyholders and a log.
function klockClean(k) {
  if (!k || typeof k !== "object") return null;
  const holder = Number(k.holder), start = Number(k.start), end = Number(k.end) || 0;
  if (!Number.isInteger(holder) || holder <= 0 || !Number.isFinite(start) || !["belt", "cage"].includes(k.gear)) return null;
  return { id: Number(k.id) || 0, gear: k.gear, group: String(k.group || "").slice(0, 40), asset: String(k.asset || "").slice(0, 60), holder, holderName: String(k.holderName || "").slice(0, 40), start, end: end > 0 ? Math.min(end, Date.now() + 40 * 86400000) : 0, cmds: kCmds(k.cmds),
    rules: kRules(k.rules), choice: kChoice(k.choice), lockId: kTier(k.lockId),
    deps: kDeps(k.deps), pen: kPen(k.pen), penAdded: Math.min(Math.max(0, Number(k.penAdded) || 0), 86400000), hideOk: !!k.hideOk, hide: !!k.hide && !!k.hideOk, pin: kCode(k.pin), pinBad: Math.min(3, Math.max(0, Number(k.pinBad) || 0)), pinLock: Number(k.pinLock) || 0, log: kLog(k.log, 30), out: !!k.out, tamper: Math.max(0, Number(k.tamper) || 0) };
}
// 0.34: the key lock's tamper seal { id, core }. core is the snapshot klockTick puts back when saved data is edited to
// weaken the lock. Validated field-by-field like klockClean validates a lock; anything off-shape is dropped (null) so
// klockTick silently re-adopts it instead of trusting a corrupt seal.
function ksealClean(k) {
  if (!k || typeof k !== "object" || Array.isArray(k)) return null;
  const id = Number(k.id); if (!Number.isFinite(id) || id <= 0) return null;
  const c = k.core; if (!c || typeof c !== "object" || Array.isArray(c)) return null;
  const holder = Number(c.holder); if (!Number.isInteger(holder) || holder <= 0 || !["belt", "cage"].includes(c.gear) || !Number.isFinite(Number(c.start))) return null;
  const end = Number(c.end) || 0;
  return { id, core: { id: Number(c.id) || id, holder, holderName: String(c.holderName || "").slice(0, 40), gear: c.gear, group: String(c.group || "").slice(0, 40), asset: String(c.asset || "").slice(0, 60), choice: kChoice(c.choice), start: Number(c.start), end: end > 0 ? Math.min(end, Date.now() + 40 * 86400000) : 0, pen: kPen(c.pen), hideOk: !!c.hideOk, pin: kCode(c.pin), lockId: kTier(c.lockId), rules: kRules(c.rules), deps: kDeps(c.deps) } };
}
// 0.34: the padlock settings' tamper seal, "wearer:group" -> { snap }. It's only a marker that settings existed for this
// lock, so plockTick can tell "wiped while still worn" from "never had any"; the real restore source is PLS. Kept as a
// plain object map, entries validated lightly (key shape + a plain object).
function plsealClean(p) {
  const out = {}; if (!p || typeof p !== "object" || Array.isArray(p)) return out;
  for (const [k, v] of Object.entries(p).slice(0, 40)) { if (!/^\d+:Item[A-Za-z]{2,40}$/.test(String(k)) || !v || typeof v !== "object" || Array.isArray(v)) continue; out[k] = v; }
  return out;
}
// 0.34 lock presets (roadmap 8): saved lock-up forms, local only. kpresets mirror the Key app's lock-up form (sel()):
// gear, time, penalty, hideable, code, tier. plpresets mirror the padlock screen's draft. Both are cleaned field-by-field
// (name clipped, off-shape entries dropped, values snapped to the same rules the forms use) — the game modules own the
// real ROLEKEYS/PENS/HRS, mirrored here so this core file never imports them back (that would be a cycle).
function kpresetsClean(list) {
  const out = [];
  if (!Array.isArray(list)) return out;
  for (const x of list.slice(0, 8)) {
    if (!x || typeof x !== "object" || Array.isArray(x)) continue;
    const name = kClip(x.name, 40); if (!name) continue;
    out.push({ name, gear: x.gear === "cage" ? "cage" : "belt", ms: Math.min(Math.max(0, Number(x.ms) || 0), 40 * 86400000), pen: kPen(x.pen), hideOk: !!x.hideOk, pin: !!x.pin, tier: kTier(x.tier) });
  }
  return out;
}
const PL_ROLEKEYS = ["", "anyone", "friend", "whitelist", "family", "lover", "owner"], PL_PENS = [0, 5, 15, 30, 60], PL_HRS = [0, 1, 2, 4, 8, 12, 24, 48, 168];
function plpresetsClean(list) {
  const out = [];
  if (!Array.isArray(list)) return out;
  for (const x of list.slice(0, 8)) {
    if (!x || typeof x !== "object" || Array.isArray(x)) continue;
    const name = kClip(x.name, 40); if (!name) continue;
    const nums = (Array.isArray(x.nums) ? x.nums : []).map(Number).filter((n) => Number.isInteger(n) && n > 0 && n < 1e9).filter((n, i, a) => a.indexOf(n) === i).slice(0, 10);
    out.push({ name, note: String(x.note || "").slice(0, 140), roleMin: PL_ROLEKEYS.includes(x.roleMin) ? x.roleMin : "", nums, ctype: x.ctype === "pw" ? "pw" : "pin",
      pen: PL_PENS.includes(Number(x.pen)) ? Number(x.pen) : 0, hrs: PL_HRS.includes(Number(x.hrs)) ? Number(x.hrs) : 0, hide: !!x.hide, guard: !!x.guard,
      tamperPenalty: PL_PENS.includes(Number(x.tamperPenalty)) ? Number(x.tamperPenalty) : 0, tamperAlert: x.tamperAlert !== false });
  }
  return out;
}
function kholdsClean(h) {
  const out = {}; if (!h || typeof h !== "object" || Array.isArray(h)) return out;
  for (const [mn, v] of Object.entries(h).slice(0, 30)) { if (!v || typeof v !== "object" || !Number(mn)) continue; out[mn] = { id: Number(v.id) || 0, name: String(v.name || "").slice(0, 40), gear: v.gear === "cage" ? "cage" : "belt", start: Number(v.start) || Date.now(), end: Number(v.end) || 0, seen: Number(v.seen) || 0, opSeq: Math.max(0, Math.floor(Number(v.opSeq) || 0)), pend: v.pend && ["kOpen", "kAdd", "kSub"].includes(v.pend.t) ? { t: v.pend.t, ms: Number(v.pend.ms) || 0, op: Math.max(0, Math.floor(Number(v.pend.op) || 0)) } : null, pendAt: Number(v.pendAt) || 0, ok: v.ok !== false,
    role: v.role === "dep" ? "dep" : "holder", pen: kPen(v.pen), hideOk: !!v.hideOk, hide: !!v.hide, pin: /^\d{6}$/.test(String(v.pin)) ? String(v.pin) : "", pinSalt: /^[a-z0-9]{1,16}$/.test(String(v.pinSalt)) ? String(v.pinSalt) : "", pinHash: /^[a-z0-9]{1,16}$/.test(String(v.pinHash)) ? String(v.pinHash) : "", pinOn: !!v.pinOn, log: kLog(v.log, 20), deps: kDeps(v.deps), tier: kTier(v.tier), anat: kAnat(v.anat), asset: /^[A-Za-z0-9_]{1,60}$/.test(String(v.asset)) ? String(v.asset) : "", rules: v.rules ? kRules(v.rules) : null, silentNoted: !!v.silentNoted }; }
  return out;
}
function kreqsClean(r) {
  const out = {}; if (!r || typeof r !== "object" || Array.isArray(r)) return out;
  for (const [mn, v] of Object.entries(r).slice(0, 5)) { if (v && typeof v === "object" && Number(mn) && Date.now() - Number(v.at) < 15 * 60000) out[mn] = { id: Number(v.id) || 0, name: String(v.name || "").slice(0, 40), gear: v.gear === "cage" ? "cage" : "belt", ms: Number(v.ms) || 0, pen: kPen(v.pen), hideOk: !!v.hideOk, pin: !!v.pin, role: v.role === "dep" ? "dep" : "holder", at: Number(v.at) }; }
  return out;
}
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
    if (!S.appsInit) { S.appsOn = ["messages", "remote", "key", "pet", "tetris", "lovense", "xtoys", "news"]; S.appsInit = true; }   // everyone who played before the Store keeps all their apps
    { const o = {}; if (S.locksOwned && typeof S.locksOwned === "object") for (const k of Object.keys(S.locksOwned).slice(0, 20)) { const t = kTier(k), n = Math.floor(Number(S.locksOwned[k])); if (t && n > 0) o[t] = Math.min(99, (o[t] || 0) + n); } S.locksOwned = o; }
    S.appsOn = (Array.isArray(S.appsOn) ? S.appsOn : []).filter((x) => typeof x === "string").slice(0, 20).map((x) => x.slice(0, 20));
    S.kpresets = kpresetsClean(S.kpresets); S.plpresets = plpresetsClean(S.plpresets);   // 0.34 presets: arrays of validated drafts, local only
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
    ST.pet = ST.pet && typeof ST.pet === "object" ? petCleanSaved(ST.pet) : null;
    ST.tetris = tetrisClean(ST.tetris);
    ST.key = keyClean(ST.key);
    ST.news = (Array.isArray(ST.news) ? ST.news : []).filter((n) => n && typeof n.v === "string").slice(0, 5).map((n) => ({ v: n.v.slice(0, 12), head: String(n.head || "").slice(0, 220), items: (Array.isArray(n.items) ? n.items : []).slice(0, 8).map((x) => String(x).slice(0, 180)) })); ST.klock = klockClean(ST.klock); ST.kholds = kholdsClean(ST.kholds); ST.kreqs = kreqsClean(ST.kreqs); ST.kseal = ksealClean(ST.kseal); ST.plseal = plsealClean(ST.plseal);
    ST.remote = Object.assign(freshRemote(), ST.remote && typeof ST.remote === "object" ? ST.remote : {});
    for (const k of ["holds", "grants", "asks"]) if (!ST.remote[k] || typeof ST.remote[k] !== "object" || Array.isArray(ST.remote[k])) ST.remote[k] = {};
    // 0.7 / 0.8
    ST.sore = Object.assign(f.sore, (ST.sore && typeof ST.sore === "object") ? ST.sore : {});
    for (const k of Object.keys(ST.sore)) if (!Number.isFinite(Number(ST.sore[k]))) ST.sore[k] = 0;
    if (!Number.isFinite(Number(ST.balls))) ST.balls = 1;
    for (const k of ["seal", "ach"]) if (!ST[k] || typeof ST[k] !== "object" || Array.isArray(ST[k])) ST[k] = {};
    for (const k of ["met", "recaps", "moodsUsed"]) if (!Array.isArray(ST[k])) ST[k] = [];
    for (const [mn, p] of Object.entries(ST.partners)) {
      ST.partners[mn] = Object.assign({ name: "", n: 0, last: 0, what: "", first: 0, holes: {}, acts: {}, mlIn: 0, mlOut: 0 }, p);
      if (!ST.met.includes(Number(mn))) ST.met.push(Number(mn));
    }
    ST.v = 3;
  } else { S.appsOn = ["messages"]; S.appsInit = true; }   // a new player starts with Messages and the Store
}
let saveT = null;
function save() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    const blob = JSON.stringify({ s: S, st: ST });
    try { localStorage.setItem(KEY + ":" + W.Player.MemberNumber, blob); } catch (e) { /* fine */ }
    try {
      if (W.Player && W.Player.ExtensionSettings && W.LZString && typeof W.ServerPlayerExtensionSettingsSync === "function") {
        let enc = W.LZString.compressToBase64(blob);
        if (enc.length > 100000) {   // keep the account's shared extension storage small: drop the least important history first
          try { const t = JSON.parse(blob); t.st.log = []; t.st.recaps = []; const ks = Object.keys(t.st.partners || {}).sort((x, y) => t.st.partners[y].last - t.st.partners[x].last); for (const k of ks.slice(15)) delete t.st.partners[k]; enc = W.LZString.compressToBase64(JSON.stringify(t)); warn("saved data was large (" + enc.length + " chars after trimming history)"); } catch (e) { /* keep what we have */ }
        }
        W.Player.ExtensionSettings[KEY] = enc;
        W.ServerPlayerExtensionSettingsSync(KEY);
      }
    } catch (e) { warn("save:", e); }
  }, 1500);
}

export { TIER_IDS, kTier, keyBlocks, keySettingLocked, DEFAULTS, freshStats, freshRemote, freshState, S, ST, loadStore, saveT, save };

