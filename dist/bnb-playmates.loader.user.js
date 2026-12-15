// ==UserScript==
// @name         BnB Playmates (auto-updating)
// @namespace    bnbplaymates-loader
// @version      1.2.0
// @description  Loads the newest BnB Playmates from GitHub every time you open the game, so you never have to reinstall it. Remove the regular "BnB Playmates" script when you install this one.
// @author       Ziro2
// @homepageURL  https://github.com/Ziro2/bnb-playmates
// @supportURL   https://github.com/Ziro2/bnb-playmates/issues
// @updateURL    https://raw.githubusercontent.com/Ziro2/bnb-playmates/main/dist/bnb-playmates.loader.user.js
// @downloadURL  https://raw.githubusercontent.com/Ziro2/bnb-playmates/main/dist/bnb-playmates.loader.user.js
// @match        *://*.bondageprojects.elementfx.com/*
// @match        *://bondageprojects.elementfx.com/*
// @match        *://*.bondage-europe.com/*
// @match        *://bondage-europe.com/*
// @match        *://*.bondageprojects.com/*
// @match        *://bondageprojects.com/*

// How it works (1.2): on every game load it asks GitHub which commit the `release` branch points at (one tiny request),
// then runs dist/bnb-playmates.user.js from exactly that commit. `release` only moves after GitHub Actions has built and
// tested a push to main (.github/workflows/ci.yml), so a broken push never reaches players. Pinning to the commit also
// skips GitHub's 5-minute raw cache.
// Safety net: a download must look like Playmates and compile before it runs, and only a copy that actually started is
// kept. If a new copy fails to start, the last copy that worked runs instead. If GitHub can't be reached (or it says
// "too many requests", which can happen on a shared IP), it tries the uncached release/main file before the kept copy.
// Until the first `release` branch exists it reads main, so installing it early still works.
(function () {
  "use strict";
  if (window.__bnbPlaymatesLoader) return;
  window.__bnbPlaymatesLoader = true;
  const REPO = "Ziro2/bnb-playmates", FILE = "dist/bnb-playmates.user.js", KEY = "BnBPlaymatesLoader";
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
  // the newest tested commit: release, or main while no release branch exists yet
  async function newest() {
    for (const branch of ["release", "main"]) {
      try {
        const sha = (await get(API + branch, { headers: { Accept: "application/vnd.github.sha" } })).trim();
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
    // The API can be rate-limited for everyone sharing an IP. In that case, fetch the branch file
    // directly with a cache buster before falling back to a potentially stale local copy.
    {
      for (const branch of ["release", "main"]) {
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

