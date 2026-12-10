// Game toys in the Remote app (0.22): the game's own vibrators on you and on people in the room, using the game's item permissions.
// Zoe (#1, you) and Bob (#2) each wear a vibrating egg in the fake game.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
try {
  console.log("Game toys: Zoe drives Bob's egg and her own");
  const A = await load(browser, { player: { mn: 1, name: "Zoe" } });
  await A.pg.setViewportSize({ width: 1100, height: 760 });
  await A.pg.waitForTimeout(6500);
  const zoe = (fn, a) => A.pg.evaluate(fn, a);
  const text = () => zoe(() => document.querySelector("#pm-phone .ph-body").innerText);
  const upd = () => zoe(() => SENT.filter(([t]) => t === "ChatRoomCharacterItemUpdate").map(([, d]) => d));
  const egg = (name) => ({ Asset: { Name: "VibratingEgg", Description: "Vibrating egg", Group: { Name: "ItemVulva" }, AllowEffect: ["Egged", "Vibrating", "UseRemote"] }, Property: { Mode: "Off", Intensity: -1, Effect: [], TypeRecord: { vibrating: 0 } } });
  await zoe((e) => { const add = (C) => C.Appearance.push(JSON.parse(e)); add(ChatRoomCharacter.find((c) => c.MemberNumber === 2)); add(Player); }, JSON.stringify(egg()));

  await A.pg.click("#pm-phone-btn"); await A.pg.click('#pm-phone [data-app="remote"]');
  const t0 = await text();
  check(/Game toys/.test(t0) && /Bob \(1\)/.test(t0) && /You \(1\)/.test(t0), "the Remote app lists Bob and you under Game toys", t0);

  // Bob's egg: High
  await A.pg.click('#pm-phone [data-gt="who"][data-mn="2"]');
  check(/Vibrating egg · Off/.test(await text()), "Bob's egg is listed with its mode");
  await A.pg.click('#pm-phone [data-gt="item"]');
  await zoe(() => { SENT.length = 0; });
  await A.pg.click('#pm-phone [data-gt="set"][data-lvl="3"]');
  let u = await upd(), act = await zoe(() => SENT.filter(([t, d]) => t === "ChatRoomChat" && d.Type === "Action").map(([, d]) => d.Content));
  check(u.length === 1 && u[0].Target === 2 && u[0].Group === "ItemVulva" && u[0].Name === "VibratingEgg" && u[0].Property.Mode === "High" && u[0].Property.Intensity === 2 && u[0].Property.TypeRecord.vibrating === 3 && u[0].Property.Effect.includes("Vibrating"), "High sends the item update for Bob (mode, intensity, vibrating index, effect)", u);
  check(act.length === 1 && act[0] === "VibeModeActionIncreaseTo2", "and announces it in chat the game's way", act);

  // advanced modes
  await zoe(() => { SENT.length = 0; });
  await A.pg.click('#pm-phone [data-gt="mode"][data-mode="Edge"]'); u = await upd();
  check(u.length === 1 && u[0].Property.Mode === "Edge" && u[0].Property.Intensity === 0 && u[0].Property.TypeRecord.vibrating === 9 && u[0].Property.Effect.includes("Vibrating"), "Edge: mode Edge, intensity 0, vibrating index 9, still vibrating", u);
  await zoe(() => { SENT.length = 0; });
  await A.pg.click('#pm-phone [data-gt="mode"][data-mode="Deny"]'); u = await upd();
  check(u.length === 1 && u[0].Property.Mode === "Deny" && u[0].Property.TypeRecord.vibrating === 8 && !u[0].Property.Effect.includes("Vibrating"), "Deny: mode Deny, index 8, no vibrating effect", u);
  await zoe(() => { SENT.length = 0; });
  await A.pg.click('#pm-phone [data-gt="set"][data-lvl="0"]'); u = await upd();
  check(u.length === 1 && u[0].Property.Mode === "Off" && u[0].Property.Intensity === -1 && !u[0].Property.Effect.includes("Vibrating"), "Off puts it back to off", u);

  // the game's permissions are respected
  await zoe(() => { window.InventoryBlockedOrLimited = () => true; SENT.length = 0; });
  await A.pg.click('#pm-phone [data-gt="set"][data-lvl="2"]');
  check((await upd()).length === 0 && /blocked or limited/.test(await text()), "a blocked or limited item isn't touched, and it says why", await text());
  await zoe(() => { delete window.InventoryBlockedOrLimited; window.ServerChatRoomGetAllowItem = () => false; SENT.length = 0; });
  await A.pg.click('#pm-phone [data-gt="back"]'); await A.pg.click('#pm-phone [data-gt="back"]');
  await A.pg.click('#pm-phone [data-gt="who"][data-mn="2"]');
  check(/can't \(their item permissions/.test(await text()), "if the game's item permissions say no, Bob's toys can't be picked", await text());
  await zoe(() => { delete window.ServerChatRoomGetAllowItem; });

  // your own egg
  await A.pg.click('#pm-phone [data-gt="back"]');
  await A.pg.click('#pm-phone [data-gt="who"][data-mn="1"]'); await A.pg.click('#pm-phone [data-gt="item"]');
  await zoe(() => { SENT.length = 0; });
  await A.pg.click('#pm-phone [data-gt="set"][data-lvl="1"]'); u = await upd();
  check(u.length === 1 && u[0].Target === 1 && u[0].Property.Mode === "Low" && u[0].Property.Intensity === 0, "it also drives your own egg", u);
  check(!A.errors.length, "no page errors", A.errors);
} finally {
  await browser.close();
}
console.log(failures() ? "\n✗ " + failures() + " check(s) failed" : "\n✓ all checks passed");
process.exitCode = failures() ? 1 : 0;
