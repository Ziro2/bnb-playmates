// The Store (0.26+): apps are installed per player. A new player has Messages, the Store and Settings; the rest is installed from the Store.
// Players who played before the Store keep everything. Removing an app only hides it.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
const ALL = ["messages", "remote", "key", "pet", "tetris", "lovense", "xtoys", "news"];
try {
  console.log("The Store: a new player");
  const A = await load(browser, { player: { mn: 1, name: "Zoe" }, fresh: true });
  await A.pg.setViewportSize({ width: 1100, height: 760 });
  await A.pg.waitForTimeout(6500);
  const zoe = (fn, a) => A.pg.evaluate(fn, a);
  const click = (sel) => zoe((s) => { const e = document.querySelector("#pm-phone " + s); if (!e) throw new Error("no " + s); e.click(); }, sel);
  const apps = () => zoe(() => [...document.querySelectorAll("#pm-phone .ph-grid [data-app]")].map((b) => b.dataset.app));
  const saved = async () => { await A.pg.waitForTimeout(2300); return zoe(() => JSON.parse(localStorage.getItem("BnBPlaymates:1")).s); };
  const body = () => zoe(() => (document.querySelector("#pm-phone .ph-body") || { innerText: "" }).innerText);

  await A.pg.click("#pm-phone-btn");
  await click("[data-unlock]");
  let a = await apps();
  check(a.includes("messages") && a.includes("store") && a.includes("settings") && !a.some((x) => ["remote", "key", "pet", "tetris", "lovense", "xtoys", "news"].includes(x)), "a new player's home has Messages, Store and Settings only", a);

  await click('[data-app="store"]');
  let t = await body();
  check(/get/i.test(t) && /Remote/.test(t) && /Tetris/.test(t) && /installed/i.test(t), "the Store lists what you can get and what you have", t.slice(0, 200));
  check(await zoe(() => !document.querySelector('#pm-phone [data-st="del"][data-id="store"], #pm-phone [data-st="del"][data-id="settings"]')), "the Store and Settings can't be removed");

  // installing takes a moment
  await click('[data-st="get"][data-id="tetris"]');
  check(/Installing/.test(await body()), "installing shows Installing…");
  await A.pg.waitForTimeout(2000);
  t = await body();
  check(/Tetris is installed/.test(t) && await zoe(() => !!document.querySelector('#pm-phone [data-st="del"][data-id="tetris"]')), "then it's installed, with Open and Remove");
  await click(".ph-back");
  check((await apps()).includes("tetris"), "and it's on the home screen");
  check((await saved()).appsOn.includes("tetris"), "and kept in the saved settings");

  // opening an app you don't have goes to the Store
  await zoe(() => CMD.Action("remote")); await A.pg.waitForTimeout(500);
  if (!(await zoe(() => !!document.querySelector("#pm-phone")))) await A.pg.click("#pm-phone-btn");
  t = await body();
  check(/Install Remote to open it/.test(t), "/pm remote without the Remote app sends you to the Store", t.slice(0, 200));
  await click('[data-st="get"][data-id="remote"]'); await A.pg.waitForTimeout(2000);
  await click('[data-app="remote"]');
  check(await zoe(() => !!document.querySelector("#pm-remote")), "and once installed it opens");

  // removing only hides
  await click(".ph-back"); await click('[data-app="store"]');
  await click('[data-st="del"][data-id="tetris"]');
  check(/Tetris is removed/.test(await body()), "Remove says it's removed and that settings are kept");
  await click(".ph-back");
  check(!(await apps()).includes("tetris"), "and it leaves the home screen");
  check(!(await saved()).appsOn.includes("tetris"), "and the saved list");

  console.log("The Store: a player from before it existed, and a real toy app");
  const B = await load(browser, { player: { mn: 2, name: "Bob" }, settings: { irlOn: true, irlLov: true } });
  await B.pg.setViewportSize({ width: 1100, height: 760 });
  await B.pg.waitForTimeout(6500);
  const bob = (fn, a) => B.pg.evaluate(fn, a);
  await B.pg.click("#pm-phone-btn");
  const ba = await bob(() => [...document.querySelectorAll("#pm-phone .ph-grid [data-app]")].map((b) => b.dataset.app));
  check(ALL.every((x) => ba.includes(x)), "a player with saved settings from before keeps every app", ba);
  await bob(() => { document.querySelector('#pm-phone [data-app="store"]').click(); });
  await bob(() => { document.querySelector('#pm-phone [data-st="del"][data-id="lovense"]').click(); });
  await B.pg.waitForTimeout(2400);
  const bs = await bob(() => JSON.parse(localStorage.getItem("BnBPlaymates:2")).s);
  check(!bs.appsOn.includes("lovense") && bs.irlLov === false, "removing Lovense also stops it driving a real toy", [bs.appsOn, bs.irlLov]);
  check(A.errors.length === 0 && B.errors.length === 0, "no page errors", [A.errors, B.errors]);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);
