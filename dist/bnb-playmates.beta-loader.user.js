// ==UserScript==
// @name         BnB Playmates Beta (auto-updating)
// @namespace    bnbplaymates-beta-loader
// @version      1.0.1
// @description  Loads the newest tested BnB Playmates beta every time you open the game. Keep this OR the stable auto-updating script, never both.
// @author       Ziro2
// @homepageURL  https://github.com/Ziro2/bnb-playmates
// @supportURL   https://github.com/Ziro2/bnb-playmates/issues
// @updateURL    https://raw.githubusercontent.com/Ziro2/bnb-playmates/beta/dist/bnb-playmates.beta-loader.user.js
// @downloadURL  https://raw.githubusercontent.com/Ziro2/bnb-playmates/beta/dist/bnb-playmates.beta-loader.user.js
// @match        *://*.bondageprojects.elementfx.com/*
// @match        *://bondageprojects.elementfx.com/*
// @match        *://*.bondage-europe.com/*
// @match        *://bondage-europe.com/*
// @match        *://*.bondageeurope.com/*
// @match        *://bondageeurope.com/*
// @match        *://*.bondage-asia.com/*
// @match        *://bondage-asia.com/*
// @match        *://*.bondageprojects.com/*
// @match        *://bondageprojects.com/*
// @grant        none
// ==/UserScript==

// Beta loader: on every game load it asks GitHub which commit the `beta` branch points at and pins the download
// to that commit, skipping GitHub's 5-minute raw cache. It never falls back to main or release.
// Safety net: downloads must look like Playmates and compile before running; only a copy that actually started is
// kept. If the pinned beta download fails, retry the beta branch before using the last working copy. Never substitute
// stable/main code into the beta loader. If the API is unreachable, try an uncached beta file before the kept copy.
(function () {
  "use strict";
  if (window.__bnbPlaymatesBetaLoader) return;
  window.__bnbPlaymatesBetaLoader = true;
  const REPO = "Ziro2/bnb-playmates", FILE = "dist/bnb-playmates.user.js", KEY = "BnBPlaymatesBetaLoader";
  const API = "https://api.github.com/repos/" + REPO + "/commits/", RAW = "https://raw.githubusercontent.com/" + REPO + "/";
  const log = (...a) => console.log("[Playmates loader]", ...a);

  function saved() { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } }
  function scriptVersion(code) { const m = code.match(/^\/\/ @version\s+([0-9]+(?:\.[0-9]+)*)/m); return m ? m[1] : "0"; }
  function compareVersion(a, b) {
    const aa = String(a || "0").split(".").map(Number), bb = String(b || "0").split(".").map(Number);
    for (let i = 0; i < Math.max(aa.length, bb.length); i++) { const d = (aa[i] || 0) - (bb[i] || 0); if (d) return d; }
    return 0;
  }
  function keep(sha, code) { try { localStorage.setItem(KEY, JSON.stringify({ sha, code, version: scriptVersion(code), at: Date.now() })); } catch (e) { log("couldn't keep a copy:", e.message); } }
  async function get(url, opt) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 10000);
    try {
      const r = await fetch(url, Object.assign({ cache: "no-store", signal: c.signal }, opt));
      if (!r.ok) { const e = new Error(r.status + " from " + url); e.status = r.status; throw e; }
      return await r.text();
    } finally { clearTimeout(t); }
  }
  // pin to the beta commit so raw GitHub caching cannot leave beta users behind
  async function newest() {
    for (const branch of ["beta"]) {
      try {
        const sha = (await get(API + branch + "?t=" + Date.now(), { headers: { Accept: "application/vnd.github.sha" } })).trim();
        if (/^[0-9a-f]{40}$/.test(sha)) return { ref: sha, label: branch + " " + sha.slice(0, 7), sha };
      } catch (e) {
        if (e.status === 404 || e.status === 422) continue;   // no such branch yet
        log("couldn't ask GitHub for the newest version:", e.message);
        return null;                                            // offline or rate-limited: don't guess, use the kept copy
      }
    }
    return null;
  }
  function looksRight(code) {
    if (!/^\s*\/\/ ==UserScript==/.test(code) || !/@name\s+BnB Playmates/.test(code) || !/@namespace\s+bnbplaymates\s/.test(code)) return "the download isn't the Playmates script";
    try { new Function(code); } catch (e) { if (e instanceof SyntaxError) return "the download is broken (" + e.message + ")"; }
    return "";
  }
  function run(code, from) {
    if (window.__bnbPlaymates) { log("another Playmates copy already started; disable the stable loader or installed script to use beta"); return false; }
    window.BnBPlaymatesLoader = Object.freeze({ from, at: Date.now() });
    window.__bnbPlaymatesRan = false;
    const src = code + "\n;window.__bnbPlaymatesRan = true;\n//# sourceURL=bnb-playmates.user.js";
    const s = document.createElement("script");
    s.textContent = src;
    (document.head || document.documentElement).appendChild(s);
    s.remove();
    if (!window.__bnbPlaymatesRan) { try { (0, eval)(src); } catch (e) { log("couldn't start Playmates:", e); } }
    const ok = !!(window.__bnbPlaymatesRan && window.BnBPlaymates);
    log(ok ? "started Playmates from " + from : "Playmates from " + from + " didn't start");
    return ok;
  }
  async function main() {
    if (window.__bnbPlaymates) { log("another Playmates copy is already running; disable it before using the beta loader"); return; }
    const old = saved(), want = await newest();
    if (want && old && old.sha === want.sha && old.code && old.version === scriptVersion(old.code)) return run(old.code, "saved copy of " + want.label);
    if (want) {
      try {
        const code = await get(RAW + want.ref + "/" + FILE);
        const bad = looksRight(code);
        if (bad) throw new Error(bad);
        if (run(code, "GitHub " + want.label)) { keep(want.sha, code); return; }
        if (window.BnBPlaymates) return;   // half-started: don't start a second copy on top
      } catch (e) { log("couldn't use the new version:", e.message); }
    }
    // Retry beta only: never let the beta installer silently load stable code.
    {
      const fallbackBranches = ["beta"];
      for (const branch of fallbackBranches) {
        try {
          const code = await get(RAW + branch + "/" + FILE + "?t=" + Date.now());
          const bad = looksRight(code);
          if (bad) throw new Error(bad);
          const version = scriptVersion(code);
          if (old && old.code && compareVersion(version, scriptVersion(old.code)) < 0) {
            log("ignoring older " + branch + " copy " + version + "; saved copy is " + scriptVersion(old.code));
            continue;
          }
          if (run(code, "GitHub " + branch + " (API fallback)")) { keep("", code); return; }
        } catch (e) { log("couldn't use " + branch + " fallback:", e.message); }
      }
    }
    if (old && old.code) return run(old.code, "saved copy" + (old.sha ? " of " + old.sha.slice(0, 7) : "") + (want ? " (GitHub download failed)" : " (GitHub unreachable)"));
    log("no copy of Playmates could be loaded; check your connection and reload");
  }
  main();
})();
