// The Pet app (0.14): adopt, hatch, feed, clean, sleep, play, grow, get sick and be cured, the red dot, pets saying hi, saying goodbye.
// Zoe (#1) and Bob (#2) each get a pet. SKEW moves the clock forward so hours pass in seconds.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
const pages = {};
const deliver = async (mn, msg) => { try { await pages[mn].evaluate((m) => ChatRoomMessage(m), msg); } catch (e) { /* closing */ } };
const wireFrom = (mn) => async (d) => { const msg = Object.assign({}, d, { Sender: mn }); if (d.Target) await deliver(d.Target, msg); else for (const k of Object.keys(pages)) await deliver(Number(k), msg); };
const txt = (a) => (a || []).join(" | ");
try {
  console.log("Pet: Zoe and Bob each look after a Tamagotchi");
  const A = await load(browser, { player: { mn: 1, name: "Zoe" } }, wireFrom(1));
  const B = await load(browser, { player: { mn: 2, name: "Bob", pussy: "Penis", pron: "HeHim", flat: true } }, wireFrom(2));
  pages[1] = A.pg; pages[2] = B.pg;
  await A.pg.setViewportSize({ width: 1100, height: 760 });
  await A.pg.waitForTimeout(7500);
  const zoe = (fn, a) => A.pg.evaluate(fn, a), bob = (fn, a) => B.pg.evaluate(fn, a);
  const meters = (fn) => fn(() => Object.fromEntries([...document.querySelectorAll("#pm-phone .pt-m")].map((m) => { const x = /^(\w+) (\d+) percent/.exec(m.getAttribute("aria-label")); return [x[1], Number(x[2])]; })));
  const screen = (fn) => fn(() => document.querySelector("#pm-phone .ph-body") ? document.querySelector("#pm-phone .ph-body").innerText : "");
  const click = (pg, sel) => pg.evaluate((s) => document.querySelector(s).click(), sel);
  const pass = async (pg, ms) => { await pg.evaluate((m) => (SKEW += m), ms); await pg.waitForTimeout(5600); };
  const say = (fn) => fn(() => (document.querySelector("#pm-phone .pt-say") || {}).innerText || "");

  // 1. the app, and adopting an egg
  await A.pg.click("#pm-phone-btn");
  check(await zoe(() => !!document.querySelector('#pm-phone [data-app="pet"]')), "the phone has a Pet app");
  await click(A.pg, '#pm-phone [data-app="pet"]');
  const adopt = await zoe(() => ({ sw: document.querySelectorAll("#pm-phone .pt-sw button").length, inp: !!document.querySelector("#pm-pet-name"), go: !!document.querySelector('#pm-phone [data-pet="adopt"]') }));
  check(adopt.sw === 6 && adopt.inp && adopt.go, "first time: pick an egg colour, name it, adopt", adopt);
  await click(A.pg, '#pm-phone .pt-sw button[data-n="2"]');
  await zoe(() => { document.getElementById("pm-pet-name").value = "Mochi"; });
  await click(A.pg, '#pm-phone [data-pet="adopt"]');
  let t = await screen(zoe);
  check(/Mochi/.test(t) && /Egg/.test(t) && !(await zoe(() => !!document.querySelector('#pm-phone [data-pet="feed"]'))), "an adopted egg has no buttons yet", t.slice(0, 120));
  check(await zoe(() => !!document.querySelector("#pm-phone .pt-svg rect")), "the egg is drawn");

  // 2. it hatches
  await pass(A.pg, 4 * 60000);
  t = await screen(zoe);
  check(/Baby/.test(t) && /Food/.test(t), "after a few minutes the egg hatches into a baby", t.slice(0, 160));
  check(/hatched/.test(txt(await zoe(() => roomText()))), "a note in chat says it hatched");
  let m = await meters(zoe); check(m.Food === 70 && m.Clean >= 85, "it starts with sensible needs", m);

  // 3. feeding makes a mess later, cleaning clears it
  await click(A.pg, '#pm-phone [data-pet="feed"]');
  m = await meters(zoe); check(m.Food >= 95, "a meal fills it up", m);
  check(/Yum/.test(await say(zoe)), "and it says so");
  await pass(A.pg, 60 * 60000);
  check((await zoe(() => document.querySelectorAll("#pm-phone .pt-mess").length)) >= 1, "an hour later there's a mess to clean up");
  await click(A.pg, '#pm-phone [data-pet="clean"]');
  check((await zoe(() => document.querySelectorAll("#pm-phone .pt-mess").length)) === 0 && (await meters(zoe)).Clean === 100, "cleaning clears it");

  // 4. lights: it sleeps and won't eat
  await click(A.pg, '#pm-phone [data-pet="lights"]');
  check(await zoe(() => !!document.querySelector("#pm-phone .pt-z")), "lights off: it sleeps");
  await click(A.pg, '#pm-phone [data-pet="feed"]');
  check(/sleeping/.test(await say(zoe)), "a sleeping pet won't be fed");
  await click(A.pg, '#pm-phone [data-pet="lights"]');
  check(!(await zoe(() => !!document.querySelector("#pm-phone .pt-z"))), "lights on: awake again");

  // 5. the game
  await click(A.pg, '#pm-phone [data-pet="play"]');
  for (let i = 0; i < 5; i++) await click(A.pg, '#pm-phone [data-pet="guess"][data-dir="l"]');
  check(/of 5/.test(await say(zoe)), "five rounds of left or right, then a result", await say(zoe));

  // 6. growing up
  await pass(A.pg, 7 * 3600000);
  t = await screen(zoe);
  check(/Child/.test(t), "after 7 hours it has grown into a child", t.slice(0, 80));
  check(/grew into a child/.test(txt(await zoe(() => roomText()))), "and chat says so");

  // 7. neglect: sad, sick, and the red dot. Medicine cures it. It can't die.
  await pass(A.pg, 9 * 3600000);
  t = await screen(zoe);
  check(/Medicine/.test(t), "left alone for 9 hours it is sick and Medicine appears", t.slice(0, 200));
  check(await zoe(() => !!document.querySelector('#pm-phone .pt-svg[aria-label*="sick"]')), "its face shows it");
  await click(A.pg, "#pm-phone .ph-pill");   // home
  check(await zoe(() => !!document.querySelector('#pm-phone [data-app="pet"] .ph-bd')), "a red dot on the Pet app says it needs you");
  await click(A.pg, "#pm-phone .ph-pill");   // close the phone
  check(await zoe(() => !!document.querySelector("#pm-phone-btn .ph-bd")), "and on the phone button");
  check(/is sick|hungry|lonely/.test(txt(await zoe(() => roomText()))), "chat has a reminder");
  await A.pg.click("#pm-phone-btn"); await click(A.pg, '#pm-phone [data-app="pet"]');
  await click(A.pg, '#pm-phone [data-pet="medicine"], #pm-phone [data-pet="med"]');
  t = await screen(zoe);
  check(!/Medicine/.test(t) && /Cuddle/.test(t), "medicine cures it, even while it sleeps", t.slice(0, 200));
  if (await zoe(() => !!document.querySelector("#pm-phone .pt-z"))) await pass(A.pg, 5 * 3600000);   // let it sleep: tired pets sleep until they're rested, then wake by themselves
  check(!(await zoe(() => !!document.querySelector("#pm-phone .pt-z"))), "a rested pet wakes up on its own");
  m = await meters(zoe); check(m.Food >= 3 && m.Joy >= 3, "needs never reach zero", m);

  // 8. two pets say hi
  await B.pg.setViewportSize({ width: 1100, height: 760 });
  await B.pg.click("#pm-phone-btn"); await click(B.pg, '#pm-phone [data-app="pet"]');
  await click(B.pg, '#pm-phone .pt-sw button[data-n="1"]');
  await bob(() => { document.getElementById("pm-pet-name").value = "Biscuit"; });
  await click(B.pg, '#pm-phone [data-pet="adopt"]');
  await pass(B.pg, 4 * 60000);
  await A.pg.waitForTimeout(6500);   // Bob's hello reaches Zoe and the phone refreshes the nearby pet list
  await zoe(() => roomText()); await bob(() => roomText());
  t = await screen(zoe);
  check(/Pets nearby/.test(t) && /Biscuit/.test(t), "Zoe sees Bob's pet nearby", t.slice(-260));
  const before = (await meters(bob)).Joy;
  await click(A.pg, '#pm-phone [data-pet="hi"]');
  await B.pg.waitForTimeout(400);
  check(/says hi/.test(txt(await bob(() => roomText()))), "Bob is told Mochi said hi", txt(await bob(() => roomText())));
  check((await meters(bob)).Joy > before, "Biscuit is happier for it", [before, await meters(bob)]);
  await click(A.pg, '#pm-phone [data-pet="hi"]');
  check(/minute/.test(await say(zoe)), "saying hi again right away has to wait", await say(zoe));

  // 9. saying goodbye needs two taps
  await click(A.pg, '#pm-phone [data-pet="release"]');
  check(/goodbye/i.test(await say(zoe)) && (await screen(zoe)).includes("Mochi"), "the first tap only asks", await say(zoe));
  await click(A.pg, '#pm-phone [data-pet="release"]');
  check(await zoe(() => !!document.querySelector("#pm-pet-name")), "the second tap lets it go and you can adopt again");
  check(A.errors.length === 0 && B.errors.length === 0, "no page errors", [A.errors, B.errors]);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);
