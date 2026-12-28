// Smoke test: loads dist/bnb-playmates.user.js into a fake game in a real browser (Playwright's Chromium) and checks the
// things that broke before: act lines for fucking/pegging, inferred loads, body detection, washing, stats, old saves.
//   npm test        (builds first)
// Needs: npm install (for Playwright) and once: npx playwright install chromium
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fakeGame } from "./fake-game.mjs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const SCRIPT = readFileSync(new URL("../dist/bnb-playmates.user.js", import.meta.url), "utf8");

let failed = 0;
const check = (ok, what, extra) => { console.log((ok ? "  ✓ " : "  ✗ ") + what + (ok || extra === undefined ? "" : "\n      got: " + JSON.stringify(extra).slice(0, 300))); if (!ok) failed++; };

async function load(browser, opts) {
  const pg = await browser.newPage(), errors = [];
  pg.on("pageerror", (e) => errors.push(e.message));
  await pg.route("http://bc.test/**", (r) => r.fulfill({ contentType: "text/html", body: "<html><body></body></html>" }));
  await pg.goto("http://bc.test/");
  await pg.addScriptTag({ content: fakeGame(opts) });
  // 0.34.31: narrateNoPM ships OFF ("only my side"), but these tests drive partners with act() messages whose member
  // numbers never send a hello, so they aren't "peers" and the fallback is what narrates them. Turn it ON here
  // (opts.settings overrides), merging into any save fake-game already wrote so an old save's state (st) survives.
  await pg.evaluate((o) => { try { const k = "BnBPlaymates:" + ((o && o.player && o.player.mn) || 1); const cur = JSON.parse(localStorage.getItem(k) || "null") || {}; cur.s = Object.assign({ narrateNoPM: true }, cur.s || {}, (o && o.settings) || {}); localStorage.setItem(k, JSON.stringify(cur)); } catch (e) { /* fine */ } }, opts || {});
  await pg.addScriptTag({ content: SCRIPT });
  await pg.waitForFunction(() => window.CMD, null, { timeout: 20000 });
  await pg.evaluate(() => {
    window.wait = (ms) => new Promise((r) => setTimeout(r, ms));
    window.act = (src, tgt, name, grp, asset) => ChatRoomMessage({ Type: "Activity", Content: "ChatOther-" + grp + "-" + name, Sender: src,
      Dictionary: [{ SourceCharacter: src }, { TargetCharacter: tgt }, { ActivityName: name }, { FocusGroupName: grp }].concat(asset ? [{ Tag: "ActivityAsset", AssetName: asset, GroupName: "ItemPelvis", CraftName: "" }] : []) });
    window.roomText = () => OUT.splice(0).map((x) => { const m = /"Tag":"msg","Text":"([^"]*)"/.exec(x); return m ? "ROOM: " + m[1] : x; });
  });
  return { pg, errors };
}

const browser = await chromium.launch();
try {
  console.log("Fucking, pegging, loads, washing, stats (Zoe: pussy, breasts)");
  const { pg, errors } = await load(browser, {});
  const r = await pg.evaluate(async () => {
    const o = {};
    act(2, 1, "PenetrateSlow", "ItemVulva"); await wait(50); o.fucked = roomText();
    act(1, 3, "PenetrateSlow", "ItemButt", "StrapOnSmooth"); await wait(50); o.peg = roomText();
    act(1, 3, "PenetrateFast", "ItemButt", "StrapOnSmooth"); await wait(50); o.rough = roomText();
    ChatRoomMessage({ Type: "Activity", Content: "Orgasm1", Sender: 2, Dictionary: [] }); await wait(1500); o.load = roomText();
    CMD.Action("body"); o.body = roomText();
    Player.Appearance.push({ Asset: { Name: "Splatters", Description: "Splatters", Group: { Name: "FaceMarkings" }, Effect: [] } });
    CMD.Action("wash"); o.wash = roomText(); o.washed = WASHED; o.messes = localStorage.getItem("farmhand-messes@1");
    o.leaked = window.LASTGAME && window.LASTGAME.Content;
    o.splatterLeft = !!Player.Appearance.find((i) => i.Asset.Name === "Splatters");
    BnBPlaymates.openPage(); await wait(50); document.querySelector('#pm-nav button[data-tab="stats"]').click(); await wait(30);
    o.cards = [...document.querySelectorAll("#pm-body .pm-card h3")].map((h) => h.textContent.replace("reset", "").trim());
    o.statsText = document.querySelector("#pm-body").innerText;
    return o;
  });
  check(r.fucked.some((x) => /^ROOM: Bob .*(cock|buries)/.test(x)), "being fucked by someone without Playmates gives an act line", r.fucked);
  check(r.peg.some((x) => /^ROOM: Zoe .*strap-on.*Amy/.test(x)), "pegging gives a strap-on act line", r.peg);
  check(r.rough.length > 0, "a rough thrust gives a line", r.rough);
  check(r.load.some((x) => /Bob/.test(x) && /Zoe/.test(x)), "their orgasm puts a load in you", r.load);
  check(r.body.some((x) => /pussy, breasts/.test(x)), "body detection: pussy with breasts", r.body);
  check(r.washed === 1 && r.messes === "[]", "wash runs BnB's own wash and clears the drawn messes", [r.washed, r.messes]);
  check(r.leaked !== "FarmhandMsg", "the local BnB wash message never reaches the game", r.leaked);
  check(!r.splatterLeft, "game splatters come off");
  check(["Body", "Belly", "Ass", "Pussy", "Throat", "Breasts", "Partners", "History"].every((c) => r.cards.includes(c)) && !r.cards.includes("Cock"), "Stats tab shows her cards (no Cock card)", r.cards);
  check(/Bob came in your pussy/.test(r.statsText) && /You started pegging Amy/.test(r.statsText), "History records what happened");
  check(errors.length === 0, "no page errors", errors);
  await pg.close();

  console.log("Old save + flat-chested man (Zed: cock) + futa charm");
  const old = { s: { loadMl: 300 }, st: { v: 1, stats: { loadsIn: 7, mlTaken: 900, loadsGiven: 4, squirts: 2, bred: 0, births: 0, overfills: 1, milked: 0, loadsOn: 3 } } };
  const b = await load(browser, { player: { name: "Zed", pussy: "Penis", pron: "HeHim", flat: true }, save: old });
  const r2 = await b.pg.evaluate(async () => {
    const o = {}; CMD.Action("body"); o.body = roomText();
    CMD.Action("stats"); o.stats = roomText().join("\n");
    BnBPlaymates.openPage(); await wait(50); document.querySelector('#pm-nav button[data-tab="stats"]').click(); await wait(30);
    o.cards = [...document.querySelectorAll("#pm-body .pm-card h3")].map((h) => h.textContent.replace("reset", "").trim());
    Player.Appearance.push({ Asset: { Name: "Collar", Description: "Collar", Group: { Name: "ItemNeck" }, Effect: [] }, Craft: { Name: "Futa charm", Description: "" } });
    await wait(5200); CMD.Action("body"); o.futa = roomText();
    return o;
  });
  check(r2.body.some((x) => /cock, flat chest/.test(x)), "body detection: cock with a flat chest", r2.body);
  check(/loads taken 7/.test(r2.stats) && /4 loads given/.test(r2.stats) && !/NaN|undefined/.test(r2.stats), "an old save keeps its stats and gains the new ones", r2.stats);
  check(r2.cards.includes("Cock") && r2.cards.includes("Balls") && !r2.cards.includes("Pussy") && !r2.cards.includes("Breasts"), "Stats tab shows his cards (no Pussy/Breasts)", r2.cards);
  check(r2.futa.some((x) => /pussy and cock/.test(x) && /crafted item/.test(x)), "a crafted \"futa\" item makes the body both", r2.futa);
  check(b.errors.length === 0, "no page errors", b.errors);
} finally { await browser.close(); }

console.log(failed ? "\n✗ " + failed + " check(s) failed" : "\n✓ all checks passed");
process.exit(failed ? 1 : 0);
