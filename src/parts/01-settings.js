import { KEY, W, warn } from "./00-core.js";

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
  pageFonts: true,             // load Bricolage Grotesque + Hanken Grotesk from Google Fonts for the settings window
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
  // 0.7: moods, the action table, soreness, balls, finishing
  mood: "dirty", moodAt: 0, actLines: true, actEvery: 20,
  soreOn: true, soreRecover: "normal",
  ballsOn: true, ballsRefill: 6, finishAsk: true, sealMin: 20,
  // 0.8: scenes and achievements
  sceneIdle: 8, recap: true, recapRoom: false, achNotes: true,
  // 0.10: desire and escalation
  desireLines: true, desireEvery: 6, desireTouch: true,
};
const freshStats = () => ({ loadsIn: 0, loadsOn: 0, loadsGiven: 0, mlTaken: 0, squirts: 0, bred: 0, births: 0, overfills: 0, milked: 0,
  milkedTimes: 0, orgasms: 0, ruined: 0, mlGiven: 0, mlOn: 0, swallowed: 0, fucked: 0, pegged: 0, toyed: 0, squirtFaces: 0, washes: 0, washedBy: 0,
  fisted: 0, fingered: 0, licked: 0, spanked: 0, bellyRubs: 0, aftercareGot: 0, aftercareGiven: 0, scenes: 0, bestSceneMl: 0,
  uses: { butt: 0, vulva: 0, throat: 0 }, biggest: { butt: 0, vulva: 0, throat: 0 }, byArea: {}, ms: { cage: 0, belt: 0, plug: 0 }, since: Date.now() });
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
  lastClimax: 0, lastTick: 0,
  sore: { butt: 0, vulva: 0, throat: 0, cheeks: 0 }, careUntil: 0,   // 0.7
  balls: 1, seal: {},                                                  // 0.7: balls level 0-1; virtual plugs { hole: { until, by } }
  ach: {}, met: [], lastRecap: null, recaps: [], moodsUsed: [], dryOnce: false,   // 0.8
  desire: { climaxes: [], chasteSince: 0 },                            // 0.10: recent orgasm times, when the current lock started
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
    // 0.7 / 0.8
    ST.sore = Object.assign(f.sore, (ST.sore && typeof ST.sore === "object") ? ST.sore : {});
    for (const k of Object.keys(ST.sore)) if (!Number.isFinite(Number(ST.sore[k]))) ST.sore[k] = 0;
    if (!Number.isFinite(Number(ST.balls))) ST.balls = 1;
    for (const k of ["seal", "ach"]) if (!ST[k] || typeof ST[k] !== "object" || Array.isArray(ST[k])) ST[k] = {};
    for (const k of ["met", "recaps", "moodsUsed"]) if (!Array.isArray(ST[k])) ST[k] = [];
    // 0.10
    ST.desire = Object.assign(f.desire, (ST.desire && typeof ST.desire === "object" && !Array.isArray(ST.desire)) ? ST.desire : {});
    if (!Array.isArray(ST.desire.climaxes)) ST.desire.climaxes = [];
    ST.desire.climaxes = ST.desire.climaxes.map(Number).filter((x) => Number.isFinite(x));
    if (!Number.isFinite(Number(ST.desire.chasteSince))) ST.desire.chasteSince = 0;
    for (const [mn, p] of Object.entries(ST.partners)) {
      ST.partners[mn] = Object.assign({ name: "", n: 0, last: 0, what: "", first: 0, holes: {}, acts: {}, mlIn: 0, mlOut: 0 }, p);
      if (!ST.met.includes(Number(mn))) ST.met.push(Number(mn));
    }
    ST.v = 3;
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

export { DEFAULTS, freshStats, freshState, S, ST, loadStore, saveT, save };
