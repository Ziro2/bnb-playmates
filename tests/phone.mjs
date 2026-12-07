// The phone (0.12): the round button, the home screen, the Remote and Settings apps, the red dot, dragging, the setting.
// Zoe (#1) wears a toy; Bob (#2) asks to work it, which should put a red dot on Zoe's button and on her Remote app.
// Set SHOTS=/some/dir to also save screenshots.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
const pages = {};
const deliver = async (mn, msg) => { try { await pages[mn].evaluate((m) => ChatRoomMessage(m), msg); } catch (e) { /* closing */ } };
const wireFrom = (mn) => async (d) => { const msg = Object.assign({}, d, { Sender: mn }); if (d.Target) await deliver(d.Target, msg); else for (const k of Object.keys(pages)) await deliver(Number(k), msg); };
const shot = async (pg, name) => { if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
try {
  console.log("Phone: Zoe (wears the toy) and Bob (asks for access)");
  const A = await load(browser, { player: { mn: 1, name: "Zoe" } }, wireFrom(1));
  const B = await load(browser, { player: { mn: 2, name: "Bob", pussy: "Penis", pron: "HeHim", flat: true } }, wireFrom(2));
  pages[1] = A.pg; pages[2] = B.pg;
  await A.pg.setViewportSize({ width: 1100, height: 760 });
  await A.pg.evaluate(() => { Player.Appearance.push({ Asset: { Name: "Egg", Description: "Egg", Group: { Name: "ItemVulva" }, Effect: [] }, Craft: { Name: "Buzz egg", Description: "vibrates and can inflate, orgasm trigger", MemberNumber: 3 } }); SKEW += 5000; });
  await A.pg.waitForTimeout(7500);
  const zoe = (fn, a) => A.pg.evaluate(fn, a), bob = (fn, a) => B.pg.evaluate(fn, a);

  // 1. the button
  check(await zoe(() => !!document.querySelector("#pm-phone-btn")), "a round phone button is on the screen");
  check(await zoe(() => !document.querySelector("#pm-phone")), "the phone itself starts closed");
  const pos0 = await zoe(() => { const r = document.querySelector("#pm-phone-btn").getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width }; });
  check(pos0.x > 0 && pos0.x + pos0.w <= 1100 && pos0.y > 0 && pos0.y < 760, "the button sits inside the window", pos0);
  await shot(A.pg, "1-button");

  // 2. open it: home screen with the apps
  await A.pg.click("#pm-phone-btn");
  check(await zoe(() => !!document.querySelector("#pm-phone")), "tapping the button opens the phone");
  check(await zoe(() => document.querySelector("#pm-phone-btn").style.display === "none"), "the button hides while the phone is open");
  const home = await zoe(() => document.querySelector("#pm-phone").innerText);
  check(/Remote/.test(home) && /Settings/.test(home), "the home screen shows the Remote and Settings apps", home);
  check(/Desire/.test(home) && /Remote/.test(home), "the home card shows desire and the remote status");
  await shot(A.pg, "2-home");

  // 3. Remote app and back
  await A.pg.click('#pm-phone [data-app="remote"]');
  const rem = await zoe(() => document.querySelector("#pm-remote") && document.querySelector("#pm-remote").innerText);
  check(/Your toys/.test(rem || ""), "the Remote app opens inside the phone", rem);
  check(await zoe(() => !!document.querySelector("#pm-phone .ph-back")), "there's a Home button in the app");
  await shot(A.pg, "3-remote");
  await A.pg.click("#pm-phone .ph-back");
  check(await zoe(() => !document.querySelector("#pm-remote") && /Settings/.test(document.querySelector("#pm-phone").innerText)), "Home goes back to the home screen");
  await A.pg.click('#pm-phone [data-app="remote"]');
  await A.pg.click("#pm-phone .ph-pill");
  check(await zoe(() => !document.querySelector("#pm-remote") && !!document.querySelector("#pm-phone")), "the bar at the bottom goes home from inside an app");
  check(await zoe(() => !document.querySelector("#pm-phone .ph-x")), "there is no × button, the bottom bar does the closing");
  await A.pg.click("#pm-phone .ph-pill");
  check(await zoe(() => !document.querySelector("#pm-phone") && document.querySelector("#pm-phone-btn").style.display !== "none"), "on the home screen the bottom bar closes the phone");
  await zoe(() => CMD.Action("phone"));

  // 4. Settings app opens the whole window and puts the phone away
  await A.pg.click('#pm-phone [data-app="settings"]');
  check(await zoe(() => !document.querySelector("#pm-phone") && !!document.querySelector("#pm-page")), "the Settings app opens the full Playmates window and closes the phone");
  check(await zoe(() => document.querySelector("#pm-phone-btn").style.display !== "none"), "the button is back once the phone is put away");
  // ...and the full window has a Phone button
  await zoe(() => document.querySelector('#pm-page [data-do="phone"]').click());
  check(await zoe(() => !!document.querySelector("#pm-phone")), "the full window's Phone button opens the phone");
  await A.pg.click("#pm-phone .ph-pill");
  await zoe(() => document.querySelector('#pm-page [data-do="close"]').click());
  check(await zoe(() => !document.querySelector("#pm-phone") && !document.querySelector("#pm-page")), "the bottom bar closes the phone, Close closes the window");

  // 5. /pm phone and /pm remote
  await zoe(() => CMD.Action("phone"));
  check(await zoe(() => !!document.querySelector("#pm-phone") && !document.querySelector("#pm-remote")), "/pm phone opens the phone on the home screen");
  await zoe(() => CMD.Action("remote"));
  check(await zoe(() => !!document.querySelector("#pm-remote")), "/pm remote opens the phone on the Remote app");
  await A.pg.click("#pm-phone .ph-pill"); await A.pg.click("#pm-phone .ph-pill");

  // 6. the red dot: Bob asks for access, Zoe's button and Remote app show it
  await bob(() => { CMD.Action("remote"); });
  await B.pg.waitForTimeout(1200);
  await bob(() => { document.querySelector('#pm-remote [data-do="rcAsk"]').click(); });
  await A.pg.waitForTimeout(1500);
  check(await zoe(() => { const b = document.querySelector("#pm-phone-btn .ph-bd"); return !!b && b.textContent === "1"; }), "Bob's ask puts a red dot with 1 on the button");
  await shot(A.pg, "4-button-with-dot");
  await A.pg.click("#pm-phone-btn");
  check(await zoe(() => { const b = document.querySelector('#pm-phone [data-app="remote"] .ph-bd'); return !!b && b.textContent === "1"; }), "and on the Remote app");
  await shot(A.pg, "5-home-with-dot");
  await A.pg.click('#pm-phone [data-app="remote"]');
  check(/asks to work your toys/.test(await zoe(() => document.querySelector("#pm-remote").innerText)), "the ask is waiting in the Remote app");
  await shot(A.pg, "6-remote-ask");
  await zoe(() => document.querySelector('#pm-remote [data-do="rcAllow"][data-min="30"]').click());
  check(await zoe(() => !document.querySelector("#pm-phone .ph-bd") && !/asks to work your toys/.test(document.querySelector("#pm-remote").innerText)), "answering the ask clears the red dot");
  await A.pg.click("#pm-phone .ph-pill"); await A.pg.click("#pm-phone .ph-pill");

  // 7. drag the button, it stays where you leave it and the spot is saved
  const before = await zoe(() => { const r = document.querySelector("#pm-phone-btn").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await A.pg.mouse.move(before.x, before.y); await A.pg.mouse.down(); await A.pg.mouse.move(before.x - 200, before.y - 150, { steps: 6 }); await A.pg.mouse.up();
  const after = await zoe(() => { const r = document.querySelector("#pm-phone-btn").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, open: !!document.querySelector("#pm-phone"), saved: !!(BnBPlaymates && 1) }; });
  check(Math.abs(after.x - (before.x - 200)) < 12 && Math.abs(after.y - (before.y - 150)) < 12, "dragging moves the button", { before, after });
  check(!after.open, "dragging doesn't open the phone");
  await A.pg.waitForTimeout(5500);
  const later = await zoe(() => { const r = document.querySelector("#pm-phone-btn").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  check(Math.abs(later.x - after.x) < 3 && Math.abs(later.y - after.y) < 3, "it stays put after the next clock tick", { after, later });

  // 8. the setting (on the Consent page, next to the master switch) turns the button off and on
  await zoe(() => { BnBPlaymates.openPage(); document.querySelector('#pm-nav button[data-tab="consent"]').click(); });
  check(await zoe(() => !!document.querySelector('[data-k="phoneBtn"]')), "there's a Phone button setting next to the master switch");
  await zoe(() => { const c = document.querySelector('[data-k="phoneBtn"]'); c.checked = false; c.dispatchEvent(new Event("change", { bubbles: true })); });
  await A.pg.waitForTimeout(5500);
  check(await zoe(() => !document.querySelector("#pm-phone-btn")), "switching it off removes the button");
  await zoe(() => { const c = document.querySelector('[data-k="phoneBtn"]'); c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); });
  await A.pg.waitForTimeout(5500);
  check(await zoe(() => !!document.querySelector("#pm-phone-btn")), "switching it on brings it back");

  // 9. a narrow screen
  await A.pg.setViewportSize({ width: 380, height: 640 });
  await A.pg.waitForTimeout(5500);
  await zoe(() => { document.querySelector('#pm-page [data-do="close"]') && document.querySelector('#pm-page [data-do="close"]').click(); CMD.Action("phone"); });
  const fit = await zoe(() => { const r = document.querySelector("#pm-phone").getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; });
  check(fit.l >= 0 && fit.r <= 380 && fit.t >= 0 && fit.b <= 640, "the phone fits a small screen", fit);
  await shot(A.pg, "7-small-screen");

  check(A.errors.length === 0 && B.errors.length === 0, "no page errors", [A.errors, B.errors]);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);
