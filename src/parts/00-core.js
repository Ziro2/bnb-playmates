  const W = window;
  if (W.__bnbPlaymates) { console.warn("[Playmates] already running, skipping second copy"); return; }
  const VERSION = "__VERSION__";   // filled in from package.json by tools/build.mjs
  W.__bnbPlaymates = VERSION;

  const MOD = "BnBPlaymates", KEY = "BnBPlaymates", TAG = "BnBPMMsg", PROTO = 1;
  const MIN = 60000, HOUR = 3600000, DAY = 86400000;
  const log = (...a) => console.log("[Playmates]", ...a), warn = (...a) => console.warn("[Playmates]", ...a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const now = () => Date.now();

