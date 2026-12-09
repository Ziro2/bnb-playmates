// Phone polish (0.20): the lock screen with the time and what's waiting, the wallpaper that follows your mood, and do not disturb during scenes.
// Zoe (#1) has friend Bob (#2). The lock screen is switched on here (the other tests start with it off).
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
try {
  console.log("Phone lock screen, wallpaper and do not disturb");
  const A = await load(browser, { player: { mn: 1, name: "Zoe" }, settings: { phoneLock: true } });
  await A.pg.setViewportSize({ width: 1100, height: 760 });
  await A.pg.waitForTimeout(6500);
  const zoe = (fn, a) => A.pg.evaluate(fn, a);
  const phone = () => zoe(() => (document.querySelector("#pm-phone") || { innerText: "" }).innerText);
  const beep = (text) => zoe((t) => window.ServerSocket.emit("AccountBeep", { MemberNumber: 2, MemberName: "Bob", BeepType: "", Message: t }), text);

  // 0. nothing waiting: the lock screen says so
  await A.pg.click("#pm-phone-btn");
  const l0 = await phone();
  check(/Unlock/.test(l0) && /Nothing new/.test(l0), "with nothing waiting the lock screen says Nothing new", l0);
  await zoe(() => document.querySelector("#pm-phone .ph-pill").click());

  // 1. a toast when a message comes in and nothing is going on
  await beep("hi Zoe");
  await A.pg.waitForTimeout(300);
  check(await zoe(() => !!document.getElementById("pm-toast")), "outside a scene a new message pops up a toast");
  await zoe(() => document.getElementById("pm-toast").remove());

  // 2. the lock screen: time, the message that's waiting, wallpaper
  await A.pg.click("#pm-phone-btn");
  const l1 = await phone();
  check(/\d{1,2}[:.]\d\d/.test(l1) && /Unlock/.test(l1) && /1 new message/.test(l1) && !/Nothing new/.test(l1), "the phone opens on a lock screen with the time and the waiting message", l1);
  check(await zoe(() => document.querySelector("#pm-phone").dataset.mood === "dirty"), "the wallpaper follows the mood (Dirty by default)");
  await A.pg.click('#pm-phone .ph-note[data-app="messages"]');
  check(/Messages|Bob/.test(await zoe(() => document.querySelector("#pm-phone .ph-bar").innerText)), "tapping the notification opens that app");

  // 3. unlock to the home screen; reopening locks again
  await A.pg.click("#pm-phone [data-home]");
  check(await zoe(() => !!document.querySelector("#pm-phone .ph-grid")), "from an app, Home is the home screen");
  await zoe(() => document.querySelector("#pm-phone .ph-pill").click()); // close
  await A.pg.click("#pm-phone-btn");
  const l2 = await phone();
  check(/Unlock/.test(l2) && !/Nothing new/.test(l2), "reopening the phone locks it again", l2);
  await A.pg.click("#pm-phone .ph-unlock");
  check(await zoe(() => !!document.querySelector("#pm-phone .ph-grid")), "Unlock goes to the home screen");

  // 4. mood wallpaper changes with the mood
  await zoe(() => BnBPlaymates.openPage());
  await A.pg.click('#pm-head [data-mood="sweet"]');
  await zoe(() => { const c = document.querySelector("#pm-page [data-do=close]"); if (c) c.click(); const pg = document.getElementById("pm-page"); if (pg) pg.remove(); }); await A.pg.waitForTimeout(5800);
  check(await zoe(() => document.querySelector("#pm-phone") && document.querySelector("#pm-phone").dataset.mood === "sweet"), "choosing the Sweet mood changes the wallpaper");

  // 5. do not disturb follows a scene
  await zoe(() => { act(2, 1, "Spank", "ItemButt"); });
  await A.pg.waitForTimeout(300);
  await beep("are you there?");
  await A.pg.waitForTimeout(300);
  check(await zoe(() => !document.getElementById("pm-toast")), "during a scene a new message makes no toast (do not disturb)");
  await zoe(() => document.querySelector("#pm-phone .ph-pill").click()); await A.pg.click("#pm-phone-btn");
  const l3 = await phone();
  check(/Do not disturb/.test(l3) && /new message/.test(l3), "the lock screen says Do not disturb, and the message is still waiting", l3);
  check(!A.errors.length, "no page errors", A.errors);
} finally {
  await browser.close();
}
console.log(failures() ? "\n✗ " + failures() + " check(s) failed" : "\n✓ all checks passed");
process.exitCode = failures() ? 1 : 0;
