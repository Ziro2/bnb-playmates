// 0.34.34 Lock presets: the Key app's lock-up form saves/applies/deletes named presets (S.kpresets), and the padlock
// lock screen does the same for its editable fields (S.plpresets). Both are local, cleaned field-by-field, max eight.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
try {
  console.log("Lock presets: Key app lock-up presets and padlock screen presets");

  // ── the Key app's lock-up form ──
  const A = await load(browser, { player: { mn: 1, name: "Zoe" } });
  const zoe = (fn, a) => A.pg.evaluate(fn, a);
  const body = () => zoe(() => (document.querySelector("#pm-phone .ph-body") || { innerText: "" }).innerText);
  await A.pg.waitForTimeout(2000);
  await A.pg.click("#pm-phone-btn");
  await zoe(() => document.querySelector('#pm-phone [data-app="key"]').click());
  let t = await body();
  check(/Presets/.test(t) && /None saved\. Set the terms above, give them a name, and save\./.test(t), "the lock-up form offers presets, none saved yet", t.slice(0, 200));
  // fill the form in: 1 h, 30 min penalty, hideable — then save it as "Weekend"
  await zoe(() => { document.querySelector('#pm-phone [data-kl="time"][data-ms="3600000"]').click(); document.querySelector('#pm-phone [data-kl="pen"][data-m="30"]').click(); document.querySelector('#pm-phone [data-kl="hideok"]').click(); });
  await zoe(() => { document.getElementById("pm-kl-psave").value = "Weekend"; document.querySelector('#pm-phone [data-kl="psave"]').click(); });
  t = await body();
  check(/Saved the preset “Weekend”\./.test(t), "saving names it in the form", t.slice(0, 200));
  check(await zoe(() => { const b = document.querySelector('#pm-phone [data-kl="pload"][data-i="0"]'); return !!b && b.textContent === "Weekend"; }), "and it appears as a load button");
  // clear the time, then load the preset back in
  await zoe(() => document.querySelector('#pm-phone [data-kl="time"][data-ms="0"]').click());
  await zoe(() => document.querySelector('#pm-phone [data-kl="pload"][data-i="0"]').click());
  const cls = await zoe(() => ({
    time: document.querySelector('#pm-phone [data-kl="time"][data-ms="3600000"]').className,
    pen: document.querySelector('#pm-phone [data-kl="pen"][data-m="30"]').className,
    hide: document.querySelector('#pm-phone [data-kl="hideok"]').innerText,
  }));
  check(!cls.time.includes("dim") && !cls.pen.includes("dim") && /Keyholder may hide the time: on/.test(cls.hide), "loading it refills the form (1 h, 30 min, hideable)", cls);
  await zoe(() => document.querySelector('#pm-phone [data-kl="pdel"][data-i="0"]').click());
  t = await body();
  check(/None saved\. Set the terms above/.test(t), "deleting it empties the list again", t.slice(0, 200));
  check(A.errors.length === 0, "no page errors", A.errors);
  await A.pg.close();

  // ── the padlock lock screen (a Sovereign Vault Zoe placed on herself) ──
  const B = await load(browser, { player: { mn: 1, name: "Zoe" }, st: { plocks: { "1:ItemPelvis": { by: 1 } } } });
  const zoe2 = (fn, a) => B.pg.evaluate(fn, a);
  const txt = () => zoe2(() => (document.getElementById("pm-lockbox") || { innerText: "" }).innerText);
  await zoe2(() => {
    Player.Appearance.push({ Asset: { Group: { Name: "ItemPelvis" }, Name: "ChastityBeltX", Description: "Chastity Belt" }, Property: { LockedBy: "BnbSovereignVault", LockMemberNumber: 1, Effect: ["Lock"] } });
    window.CurrentCharacter = Player;
    Player.FocusGroup = { Name: "ItemPelvis" };
    DialogExtendItem({ Asset: { Name: "BnbSovereignVault", IsLock: true } }, InventoryGet(Player, "ItemPelvis"));
  });
  await B.pg.waitForTimeout(300);
  await zoe2(() => document.querySelector('#pm-lockbox [data-lb="tab"][data-t="access"]').click());
  await B.pg.waitForTimeout(200);
  let t2 = await txt();
  check(/None saved yet\. Fill in the settings, give them a name, and save them as a preset\./.test(t2), "the padlock screen offers presets, none saved yet", t2.slice(0, 200));
  // fill the draft in: friends-and-closer role, member numbers 55 and 66 — then save it as "Friends night"
  await zoe2(() => {
    const sel = document.querySelector('#pm-lockbox [data-d="roleMin"]'); sel.value = "friend"; sel.dispatchEvent(new Event("change", { bubbles: true }));
    const nums = document.querySelector('#pm-lockbox [data-d="nums"]'); nums.value = "55, 66"; nums.dispatchEvent(new Event("input", { bubbles: true }));
    document.getElementById("lb-presave").value = "Friends night";
    document.querySelector('#pm-lockbox [data-lb="plpsave"]').click();
  });
  await B.pg.waitForTimeout(200);
  t2 = await txt();
  check(/Saved the preset Friends night\./.test(t2), "saving names it in a toast", t2.slice(0, 200));
  check(await zoe2(() => { const b = document.querySelector('#pm-lockbox [data-lb="plapply"][data-i="0"]'); return !!b && b.textContent === "Friends night"; }), "and it appears as an apply button");
  // change the draft, then apply the preset back over it
  await zoe2(() => { const sel = document.querySelector('#pm-lockbox [data-d="roleMin"]'); sel.value = "owner"; sel.dispatchEvent(new Event("change", { bubbles: true })); });
  await zoe2(() => document.querySelector('#pm-lockbox [data-lb="plapply"][data-i="0"]').click());
  await B.pg.waitForTimeout(200);
  const draft = await zoe2(() => ({
    role: document.querySelector('#pm-lockbox [data-d="roleMin"]').value,
    nums: document.querySelector('#pm-lockbox [data-d="nums"]').value,
    toast: (document.querySelector("#pm-lockbox .lb-toast") || { textContent: "" }).textContent,
  }));
  check(draft.role === "friend" && draft.nums === "55, 66" && /Applied the preset Friends night/.test(draft.toast), "applying it refills the draft", draft);
  await zoe2(() => document.querySelector('#pm-lockbox [data-lb="pldel"][data-i="0"]').click());
  await B.pg.waitForTimeout(200);
  t2 = await txt();
  check(/None saved yet\./.test(t2), "deleting it empties the list again", t2.slice(0, 200));
  check(B.errors.length === 0, "no page errors", B.errors);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);