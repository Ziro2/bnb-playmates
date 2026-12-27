// v0.10: desire levels, ambient escalation in chastity, reactions to touch, and plain headpat / kiss / hug lines.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
try {
  console.log("Headpats, kisses, hugs and the Desire level (Zoe: pussy; Bob and Amy have no Playmates)");
  const { pg, errors } = await load(browser, {});
  const r = await pg.evaluate(async () => {
    const o = {};
    act(2, 1, "Pet", "ItemHead"); await wait(30); o.pat = roomText();
    act(2, 1, "Kiss", "ItemMouth"); await wait(30); o.kiss = roomText();
    act(2, 1, "Hug", "ItemArms"); await wait(30); o.hug = roomText();
    Player.ArousalSettings.Progress = 0;
    BnBPlaymates.openPage(); await wait(30);
    o.calm = document.querySelector("#pm-body").innerText;
    Player.ArousalSettings.Progress = 90; document.querySelector('#pm-nav button[data-tab="overview"]').click(); await wait(30);
    o.needy = document.querySelector("#pm-body").innerText;
    document.querySelector('#pm-nav button[data-tab="narration"]').click(); await wait(30);
    o.rows = document.querySelector("#pm-body").innerText;
    return o;
  });
  const txt = (a) => (a || []).join(" | ");
  const varied = await pg.evaluate(async () => {
    const random = Math.random; Math.random = () => 0;
    // 40 s clears the headpat cooldown for any roll (cd 25 s × rnd(0.8, 1.3) = up to 32.5 s from the first pat
    // above, whose roll used the real Math.random); 30 s lost that race ~1 run in 5
    window.SKEW += 40000;
    act(2, 1, "Pet", "ItemHead"); await wait(30); const first = roomText().join(" ");
    window.SKEW += 40000;
    act(2, 1, "Pet", "ItemHead"); await wait(30); const second = roomText().join(" ");
    Math.random = random; return [first, second];
  });
  check(/Bob/.test(txt(r.pat)) && /pat|head|hair/i.test(txt(r.pat)) && !/did so well|forehead/i.test(txt(r.pat)), "a headpat outside a scene gets a headpat line, not aftercare", r.pat);
  check(/Bob/.test(txt(r.kiss)) && /kiss/i.test(txt(r.kiss)), "a kiss gets a kiss line", r.kiss);
  check(/Bob/.test(txt(r.hug)) && /hug|cuddl|arms/i.test(txt(r.hug)), "a hug gets a hug line", r.hug);
  check(varied[0] && varied[1] && varied[0] !== varied[1], "the same action from the same pair does not repeat its previous line", varied);
  check(/Desire\s*\n?\s*Calm/.test(r.calm) || /Desire[\s\S]{0,20}Calm/.test(r.calm), "Overview shows Desire: Calm at rest", r.calm.slice(0, 300));
  check(/Desire[\s\S]{0,20}Needy/.test(r.needy), "Overview shows Desire: Needy at 90% arousal", r.needy.slice(0, 300));
  check(/Desire lines/.test(r.rows) && /Reactions to touch/.test(r.rows), "Narration page has the desire settings", r.rows.slice(0, 200));
  check(!errors.length, "no page errors", errors);
  await pg.close();

  console.log("Chastity escalation and reactions (Zed: cock, caged)");
  const z = await load(browser, { player: { name: "Zed", pussy: "Penis", pron: "HeHim", flat: true } });
  const r2 = await z.pg.evaluate(async () => {
    const o = {};
    Player.Appearance.push({ Asset: { Name: "CockCage", Description: "Cock cage", Group: { Name: "ItemVulva" }, Effect: [] } });
    Player.ArousalSettings.Progress = 60;
    await wait(5600); roomText();                       // a tick sees the cage and starts the clock
    o.early = BnBPlaymates.status ? 1 : 0;
    window.SKEW += 30 * 3600000;                         // 30 hours locked
    await wait(5600); o.ambient = roomText();            // the next tick: an ambient line (lock_3 / want_cage_4)
    BnBPlaymates.openPage(); await wait(30);
    o.over = document.querySelector("#pm-body").innerText;
    roomText(); o.react = [];
    for (let i = 0; i < 4 && !o.react.length; i++) {
      act(2, 1, "Pet", "ItemHead"); await wait(4200);
      o.react = roomText().filter((x) => /ROOM: .*Zed/.test(x) && !/^ROOM: Bob/.test(x) && !/did so well/.test(x));
      window.SKEW += 60000;
    }
    return o;
  });
  const t2 = (a) => (a || []).join(" | ");
  check(/Zed/.test(t2(r2.ambient)) && /cage|lock|key|chastity|steel/i.test(t2(r2.ambient)), "30 hours in a cage: an ambient chastity line appears", r2.ambient);
  check(/Desire[\s\S]{0,20}Frantic/.test(r2.over), "30 hours caged with arousal up: Desire is Frantic", r2.over.slice(0, 400));
  check(r2.react.length > 0, "a frantic caged player reacts to a headpat", r2.react);
  check(!z.errors.length, "no page errors", z.errors);
} finally {
  await browser.close();
}
console.log(failures() ? "\n✗ " + failures() + " check(s) failed" : "\n✓ all checks passed");
process.exitCode = failures() ? 1 : 0;
