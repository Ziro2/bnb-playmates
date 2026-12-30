// A lock someone puts on you stays on: it's recorded at once, a removed lock or item comes back, and the Vault gets a 2-minute setup window.
import { chromium, load, check, failures } from "./harness.mjs";
const browser = await chromium.launch();
try {
  const A = await load(browser, { player: { mn: 1, name: "Zoe" } });
  await A.pg.waitForTimeout(7000);
  const z = (f, a) => A.pg.evaluate(f, a), wait = (ms) => A.pg.waitForTimeout(ms);
  await z(() => {
    window.InventoryGet = (C, g) => C.Appearance.find((i) => i.Asset.Group.Name === g) || null;
    window.InventoryLock = (C, it, name, by) => { const p = it.Property || (it.Property = {}); p.LockedBy = name; p.LockMemberNumber = by; p.Effect = ["Lock"]; };
    window.InventoryUnlock = (C, it) => { delete it.Property.LockedBy; it.Property.Effect = []; };
    window.InventoryWear = (C, asset, g) => { C.Appearance = C.Appearance.filter((i) => i.Asset.Group.Name !== g); C.Appearance.push({ Asset: { Group: { Name: g }, Name: asset }, Property: {} }); };
    Player.Appearance = [{ Asset: { Group: { Name: "ItemPenis" }, Name: "Cage" }, Property: { LockedBy: "BnbSovereignVault", LockMemberNumber: 2, Effect: ["Lock"] } }];
  });
  const locked = () => z(() => { const i = InventoryGet(Player, "ItemPenis"); return !!i && i.Asset.Name === "Cage" && i.Property.LockedBy === "BnbSovereignVault"; });
  await wait(2500);
  await z(() => { const p = Player.Appearance[0].Property; delete p.LockedBy; p.Effect = []; });
  await wait(2500);
  check(await locked(), "a lock someone else put on, never configured, comes back when stripped");
  await z(() => { Player.Appearance = []; });
  await wait(2500);
  check(await locked(), "taking the whole item off puts the item and lock back");
  // another player announces the lock, then stops listing it: their report must never take mine off
  const relay = (l) => z((l) => { window.ChatRoomCharacter = [Player, { MemberNumber: 2, Name: "Bob", Appearance: [] }]; ChatRoomMessage({ Type: "Hidden", Content: "BnBPMMsg", Sender: 2, Dictionary: [{ BnBPM: { v: 1, t: "plock", l: [], r: [{ mn: 1, l }] } }] }); }, l);
  await z(() => { window.ChatRoomCharacter = [Player, { MemberNumber: 2, Name: "Bob", Appearance: [] }]; });
  await wait(2500);
  await z(() => { const p = Player.Appearance[0].Property; delete p.LockedBy; p.Effect = []; });
  await relay([{ g: "ItemPenis", n: "BnbSovereignVault", by: 2, s: {} }]);
  await wait(1200);
  await relay([]);
  await wait(2500);
  check(await locked(), "a report that stops listing the lock doesn't remove it");
  await z(() => { window.CMD.Action("safeword"); });
  await wait(5000);
  check(!(await locked()), "the safeword still opens it and it stays open", await z(() => Player.Appearance));
  await z(() => { Player.Appearance = [{ Asset: { Group: { Name: "ItemPenis" }, Name: "Cage" }, Property: { LockedBy: "BnbSovereignVault", LockMemberNumber: 1, Effect: ["Lock"] } }]; Player.FocusGroup = { Name: "ItemPenis" }; window.CurrentCharacter = Player; });
  await wait(2500);
  await z(() => window.DialogExtendItem({ Asset: { Name: "BnbSovereignVault", IsLock: true } }, Player.Appearance[0]));
  const t = await z(() => document.getElementById("pm-lockbox").innerText);
  check(/\b1:5\d\b/.test(t) && /left to set up/.test(t), "a Vault you put on yourself counts down from 2 minutes", t);
  check(A.errors.length === 0, "no errors", A.errors);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);
