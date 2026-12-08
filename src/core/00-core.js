// Constants and tiny helpers every part uses.
const W = window;
const VERSION = "__VERSION__";   // filled in from package.json by tools/build.mjs
// two installed copies must not both run: 99-start.js checks this before starting anything
const DUPLICATE = !!W.__bnbPlaymates;
if (!DUPLICATE) W.__bnbPlaymates = VERSION;

const MOD = "BnBPlaymates", KEY = "BnBPlaymates", TAG = "BnBPMMsg", PROTO = 1;
const MIN = 60000, HOUR = 3600000, DAY = 86400000;
const log = (...a) => console.log("[Playmates]", ...a), warn = (...a) => console.warn("[Playmates]", ...a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const now = () => Date.now();

export { W, VERSION, DUPLICATE, MOD, KEY, TAG, PROTO, MIN, HOUR, DAY, log, warn, clamp, rnd, pick, now };