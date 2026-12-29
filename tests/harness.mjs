// Shared test helpers: open a page with the fake game and the built script, report checks.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fakeGame } from "./fake-game.mjs";
const require = createRequire(import.meta.url);
export const { chromium } = require("playwright");
export const SCRIPT = readFileSync(new URL("../dist/bnb-playmates.user.js", import.meta.url), "utf8");

let failed = 0;
export const failures = () => failed;
export function check(ok, what, extra) {
  console.log((ok ? "  ✓ " : "  ✗ ") + what + (ok || extra === undefined ? "" : "\n      got: " + JSON.stringify(extra).slice(0, 400)));
  if (!ok) failed++;
}
// opts go to fakeGame(); wire(msg) is called for everything the page sends to the server (two-player tests relay it)
export async function load(browser, opts, wire) {
  const pg = await browser.newPage(), errors = [];
  pg.on("pageerror", (e) => errors.push(e.message));
  await pg.route("http://bc.test/**", (r) => r.fulfill({ contentType: "text/html", body: "<html><body></body></html>" }));
  await pg.goto("http://bc.test/");
  if (wire) await pg.exposeFunction("__wire", wire);
  await pg.addScriptTag({ content: fakeGame(opts) });
  if (wire) await pg.evaluate(() => { const s = window.ServerSend; window.ServerSend = (t, d) => { s(t, d); if (t === "ChatRoomChat") window.__wire(JSON.parse(JSON.stringify(d))); }; });
  // tests that aren't about the lock screen start with it off, so they land straight on the phone's home screen (opts.settings overrides)
  // narrateNoPM is ON here because tests simulate partners with act() messages — those member numbers never send a
  // hello, so they aren't "peers" running Playmates, and most tests assert their interactions still get narrated
  // (the 0.34.31 fallback, which ships OFF as "only my side"). Side-rule tests pass settings:{ narrateNoPM:false }.
  // opts.st seeds saved runtime state (ST) so a test can start from a pre-tampered / pre-existing blob (runtime ST is
  // unreachable and window.BnBPlaymates exposes no state). Absent opts.st -> the blob has only `s`, same shape as before.
  if (!(opts && opts.fresh)) await pg.evaluate((o) => { try { const blob = { s: Object.assign({ phoneLock: false, narrateNoPM: true }, (o && o.settings) || {}) }; if (o && o.st) blob.st = o.st; localStorage.setItem("BnBPlaymates:" + ((o && o.player && o.player.mn) || 1), JSON.stringify(blob)); } catch (e) { /* fine */ } }, opts || {});
  await pg.addScriptTag({ content: SCRIPT });
  await pg.waitForFunction(() => window.CMD, null, { timeout: 20000 });
  await pg.evaluate(() => {
    window.wait = (ms) => new Promise((r) => setTimeout(r, ms));
    window.act = (src, tgt, name, grp, asset) => ChatRoomMessage({ Type: "Activity", Content: "ChatOther-" + grp + "-" + name, Sender: src,
      Dictionary: [{ SourceCharacter: src }, { TargetCharacter: tgt }, { ActivityName: name }, { FocusGroupName: grp }].concat(asset ? [{ Tag: "ActivityAsset", AssetName: asset, GroupName: "ItemPelvis", CraftName: "" }] : []) });
    window.roomText = () => OUT.splice(0).map((x) => { const m = /"Tag":"msg","Text":"([^"]*)"/.exec(x); return m ? "ROOM: " + m[1] : x; });
    window.cmd = (a) => { CMD.Action(a); return roomText(); };
  });
  return { pg, errors };
}
