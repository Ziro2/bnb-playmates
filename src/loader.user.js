// ==UserScript==
// @name         BnB Playmates (auto-updating)
// @namespace    bnbplaymates-loader
// @version      1.0.0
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
// @match        *://*.bondage-asia.com/*
// @match        *://bondage-asia.com/*
// @match        *://*.bondageeurope.com/*
// @match        *://bondageeurope.com/*
// @grant        none
// @run-at       document-end
// ==/UserScript==

// How it works: on every game load it asks GitHub for the newest commit on main (one tiny request), then runs
// dist/bnb-playmates.user.js from exactly that commit. Pinning to the commit skips GitHub's 5-minute raw cache, so a push
// shows up on the next reload. The last copy is kept in localStorage: it's reused while nothing changed (no 450 KB
// download every time) and it's the fallback when GitHub can't be reached.
(function () {
  "use strict";
  if (window.__bnbPlaymatesLoader) return;
  window.__bnbPlaymatesLoader = true;
  const REPO = "Ziro2/bnb-playmates", FILE = "dist/bnb-playmates.user.js", KEY = "BnBPlaymatesLoader";
  const log = (...a) => console.log("[Playmates loader]", ...a);

  function saved() { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; } }
  function keep(sha, code) { try { localStorage.setItem(KEY, JSON.stringify({ sha, code, at: Date.now() })); } catch (e) { log("couldn't keep a copy:", e.message); } }
  async function get(url, opt) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), 10000);
    try {
      const r = await fetch(url, Object.assign({ cache: "no-store", signal: c.signal }, opt));
      if (!r.ok) throw new Error(r.status + " from " + url);
      return await r.text();
    } finally { clearTimeout(t); }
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
    log("started Playmates from " + from);
  }
  async function main() {
    const old = saved();
    let sha = "";
    try {
      sha = (await get("https://api.github.com/repos/" + REPO + "/commits/main", { headers: { Accept: "application/vnd.github.sha" } })).trim();
      if (!/^[0-9a-f]{40}$/.test(sha)) sha = "";
    } catch (e) { log("couldn't ask GitHub for the newest version:", e.message); }
    if (sha && old && old.sha === sha && old.code) return run(old.code, "saved copy of " + sha.slice(0, 7));
    try {
      const url = "https://raw.githubusercontent.com/" + REPO + "/" + (sha || "main") + "/" + FILE + (sha ? "" : "?t=" + Date.now());
      const code = await get(url);
      if (!/@name\s+BnB Playmates/.test(code)) throw new Error("the download isn't the Playmates script");
      keep(sha, code);
      return run(code, "GitHub " + (sha ? sha.slice(0, 7) : "main"));
    } catch (e) { log("download failed:", e.message); }
    if (old && old.code) return run(old.code, "saved copy (offline)");
    log("no copy of Playmates could be loaded; check your connection and reload");
  }
  main();
})();
