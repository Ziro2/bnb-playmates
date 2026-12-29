// 0.34.34 Padlock refusal audit: when someone asks to open a log-tier lock they can't open, the wearer's game says no
// in the room, tells the asker, and writes the refusal onto the wearer's saved settings — it shows up in the lock
// screen's History tab. Here: Bob asks to open Zoe's Sovereign Vault with no code; she placed it, so only she (or the
// code) may open it — the refusal is logged.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
try {
  console.log("Padlock refusal audit: the refusal is said, sent, and logged on log tiers");
  const A = await load(browser, { player: { mn: 1, name: "Zoe" }, st: { plocks: { "1:ItemPelvis": { by: 1 } } } });
  const zoe = (fn, a) => A.pg.evaluate(fn, a);
  await zoe(() => {
    Player.Appearance.push({ Asset: { Group: { Name: "ItemPelvis" }, Name: "ChastityBeltX", Description: "Chastity Belt" }, Property: { LockedBy: "BnbSovereignVault", LockMemberNumber: 1, Effect: ["Lock"] } });
  });
  await A.pg.waitForTimeout(3000);   // plockTick: the setup window opens for the worn Sovereign Vault
  // Bob asks to open it, with no code
  await zoe(() => ChatRoomMessage({ Type: "Hidden", Content: "BnBPMMsg", Sender: 2, Dictionary: [{ BnBPM: { v: 1, t: "plopen", g: "ItemPelvis", code: "" } }] }));
  await A.pg.waitForTimeout(400);
  const t = (await zoe(() => roomText())).join("\n");
  check(/Bob tried to open your lock and was refused/.test(t), "the wearer is told the attempt was refused", t.slice(0, 300));
  const sent = await zoe(() => SENT.filter(([x]) => x === "ChatRoomChat").map(([, d]) => JSON.stringify(d)));
  check(sent.some((s) => /"t":"plno"/.test(s) && /"why":"no"/.test(s)), "and Bob is told no", sent);
  // the refusal is on the wearer's saved settings: the lock screen's History tab shows it
  await zoe(() => {
    window.CurrentCharacter = Player;
    Player.FocusGroup = { Name: "ItemPelvis" };
    DialogExtendItem({ Asset: { Name: "BnbSovereignVault", IsLock: true } }, InventoryGet(Player, "ItemPelvis"));
  });
  await A.pg.waitForTimeout(300);
  await zoe(() => document.querySelector('#pm-lockbox [data-lb="tab"][data-t="history"]').click());
  await A.pg.waitForTimeout(200);
  const txt = await zoe(() => (document.getElementById("pm-lockbox") || { innerText: "" }).innerText);
  check(/Refused Bob's attempt \(no\)/.test(txt), "and the refusal is in the lock's History", txt.slice(0, 400));
  check(A.errors.length === 0, "no page errors", A.errors);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);