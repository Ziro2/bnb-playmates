// Real toys (0.19) and the live Remote app. Zoe (#1) wears a toy; Bob (#2) works it from the Remote app.
// Covers: the Remote app updating by itself when Zoe changes her settings, the Lovense and XToys apps (what is sent, the level and
// time caps, bad input refused), in-game toys moving the real toy only as allowed, other players' acts only with the extra switch,
// and the safeword stopping everything. The toy apps are stubbed: fetch() records what would have been sent.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
const pages = {};
const deliver = async (mn, msg) => { try { await pages[mn].evaluate((m) => ChatRoomMessage(m), msg); } catch (e) { /* closing */ } };
const wireFrom = (mn) => async (d) => { const msg = Object.assign({}, d, { Sender: mn }); if (d.Target) await deliver(d.Target, msg); else for (const k of Object.keys(pages)) await deliver(Number(k), msg); };
try {
  console.log("Real toys: Zoe (wears the toy, has a real toy) and Bob (remote)");
  const A = await load(browser, { player: { mn: 1, name: "Zoe" } }, wireFrom(1));
  const B = await load(browser, { player: { mn: 2, name: "Bob", pussy: "Penis", pron: "HeHim", flat: true } }, wireFrom(2));
  pages[1] = A.pg; pages[2] = B.pg;
  await A.pg.setViewportSize({ width: 1100, height: 760 });
  await A.pg.evaluate(() => { window.__f = []; window.fetch = async (u, i) => { __f.push({ u: String(u), m: (i && i.method) || "GET", b: (i && i.body) || "" }); return { ok: true, status: 200, text: async () => "{}" }; }; });
  await A.pg.evaluate(() => { Player.Appearance.push({ Asset: { Name: "Egg", Description: "Egg", Group: { Name: "ItemVulva" }, Effect: [] }, Craft: { Name: "Buzz egg", Description: "vibrates and can inflate, orgasm trigger", MemberNumber: 3 } }); SKEW += 5000; });
  await A.pg.waitForTimeout(7500);
  const zoe = (fn, a) => A.pg.evaluate(fn, a), bob = (fn, a) => B.pg.evaluate(fn, a);
  const sent = () => zoe(() => __f.filter((x) => /lovense\.club|xtoys\.app/.test(x.u)));
  const clear = () => zoe(() => { __f.length = 0; });
  const zoeApp = async (id) => { if (!(await zoe(() => !!document.querySelector("#pm-phone")))) { await zoe(() => { const p = document.querySelector("#pm-page"); if (p) p.remove(); }); await A.pg.click("#pm-phone-btn"); } return zoe((id) => {
    const q = (s) => document.querySelector("#pm-phone " + s);
    if (q("[data-unlock]")) q("[data-unlock]").click();
    if (q(".ph-back[data-home]")) q(".ph-back[data-home]").click();
    const b = q('[data-app="' + id + '"]'); if (!b) throw new Error("no app " + id + ": " + (document.querySelector("#pm-phone") ? document.querySelector("#pm-phone").innerText.slice(0, 120) : "phone closed")); b.click(); }, id); };
  const zoeClose = () => zoe(() => { const b = document.querySelector("#pm-phone .ph-back[data-home]"); if (b) b.click(); document.querySelector("#pm-phone .ph-pill[data-close]").click(); });
  const zoeClick = (sel) => zoe((s) => { document.querySelector("#pm-phone " + s).click(); }, sel);
  const bobUse = async (act) => { await B.pg.waitForTimeout(1100); return bob((act) => { const b = document.querySelector('#pm-remote [data-do="rcUse"][data-act="' + act + '"]'); if (!b) return "no button"; b.click(); return "ok"; }, act); };

  // 1. the Remote app keeps itself up to date
  await bob(() => { CMD.Action("remote"); });
  await B.pg.waitForTimeout(2500);
  check(await bob(() => /Buzz egg/.test(document.querySelector("#pm-remote").innerText)), "Bob's Remote app lists Zoe's toy");
  check(await bob(() => !!document.querySelector('#pm-remote [data-do="rcUse"][data-act="buzz"]')), "Bob sees the Vibrate button");
  await zoe(() => { BnBPlaymates.openPage(); document.querySelector('#pm-nav button[data-tab="remote"]').click(); document.querySelector('[data-do="rcAct"][data-act="buzz"]').click(); });
  await B.pg.waitForTimeout(5000);
  check(await bob(() => !document.querySelector('#pm-remote [data-do="rcUse"][data-act="buzz"]')), "when Zoe switches Vibrate off, Bob's open Remote app drops the button without reopening it");
  await zoe(() => { document.querySelector('[data-do="rcAct"][data-act="buzz"]').click(); });
  await B.pg.waitForTimeout(5000);
  check(await bob(() => !!document.querySelector('#pm-remote [data-do="rcUse"][data-act="buzz"]')), "and it comes back when she switches it on again");
  await zoe(() => { document.querySelector("#pm-page-close, #pm-close, [data-close-page]") && document.querySelector("#pm-page-close, #pm-close, [data-close-page]").click(); });

  // 2. the apps exist and nothing is sent until it is switched on
  await zoeApp("lovense");
  check(await zoe(() => /Lovense/.test(document.querySelector("#pm-phone .ph-body").innerText) && !!document.querySelector('#pm-phone [data-irl="go"]')), "the Lovense app opens with the Try it buttons");
  await zoeClick('[data-irl="go"][data-n="50"]');
  check((await sent()).length === 0, "Try it sends nothing while Real toys is off");
  check(await zoe(() => /Switch on/.test(document.querySelector("#pm-phone .ph-body").innerText)), "and says what to switch on");

  // 3. Lovense: on this computer, the level cap, the time, stop
  await zoeClick('[data-irl="tog"][data-k="irlOn"]'); await zoeClick('[data-irl="tog"][data-k="irlLov"]');
  await zoeClick('[data-irl="go"][data-n="100"]');
  await A.pg.waitForTimeout(150);
  let f = await sent();
  check(f.length === 1 && /^https:\/\/127-0-0-1\.lovense\.club:30010\/command$/.test(f[0].u) && f[0].m === "POST", "Lovense: a POST to the local Game Mode address", JSON.stringify(f));
  let body = f[0] && JSON.parse(f[0].b);
  check(body && body.command === "Function" && body.action === "Vibrate:10" && body.timeSec === 3 && body.apiVer === 1, "100% is held to the 50% cap (Vibrate:10, 3 s)", f[0] && f[0].b);
  await clear(); await zoeClick('[data-irl="stop"]'); await A.pg.waitForTimeout(150);
  f = await sent(); body = f[0] && JSON.parse(f[0].b);
  check(f.length === 1 && body.action === "Stop", "Stop sends Stop", JSON.stringify(f));
  await zoeClick('[data-irl="cap"][data-n="100"]'); await clear(); await zoeClick('[data-irl="go"][data-n="100"]'); await A.pg.waitForTimeout(150);
  f = await sent(); body = f[0] && JSON.parse(f[0].b);
  check(body && body.action === "Vibrate:20", "with the cap at 100% it goes to the top (Vibrate:20)", f[0] && f[0].b);
  await zoeClick('[data-irl="cap"][data-n="50"]');

  // 4. Lovense on a phone: the IP becomes the address; nonsense is refused
  await zoe(() => { document.querySelector("#pm-irl-in").value = "192.168.1.20"; }); await zoeClick('[data-irl="save"]');
  await clear(); await zoeClick('[data-irl="go"][data-n="25"]'); await A.pg.waitForTimeout(150);
  f = await sent();
  check(f.length === 1 && f[0].u === "https://192-168-1-20.lovense.club:30010/command", "a phone's IP gives its own address", JSON.stringify(f));
  await zoe(() => { document.querySelector("#pm-irl-in").value = "evil.example.com/x"; }); await zoeClick('[data-irl="save"]');
  check(await zoe(() => /doesn't look like an IP/.test(document.querySelector("#pm-phone .ph-body").innerText)), "a made-up address is refused");
  await clear(); await zoeClick('[data-irl="go"][data-n="25"]'); await A.pg.waitForTimeout(150);
  f = await sent();
  check(f.length === 1 && /192-168-1-20\.lovense\.club/.test(f[0].u), "and the saved address stays", JSON.stringify(f));

  // 5. XToys
  await zoeClick('[data-irl="tog"][data-k="irlLov"]');
  await zoeApp2();
  async function zoeApp2() { await zoeClick("[data-home]"); await zoeApp("xtoys"); }
  await zoeClick('[data-irl="tog"][data-k="irlXt"]');
  await zoe(() => { document.querySelector("#pm-irl-in").value = "bad id!"; }); await zoeClick('[data-irl="save"]');
  check(await zoe(() => /webhook id is/.test(document.querySelector("#pm-phone .ph-body").innerText)), "a bad webhook id is refused");
  await zoe(() => { document.querySelector("#pm-irl-in").value = "abc123XYZ"; }); await zoeClick('[data-irl="save"]');
  await clear(); await zoeClick('[data-irl="go"][data-n="100"]'); await A.pg.waitForTimeout(150);
  f = await sent();
  check(f.length === 1 && f[0].m === "GET" && /^https:\/\/webhook\.xtoys\.app\/abc123XYZ\?action=bnbplaymates&level=50&seconds=3$/.test(f[0].u), "XToys: a GET to the webhook with the capped level", JSON.stringify(f));

  // 6. in-game toys move the real toy (Lovense on again, XToys off)
  await zoeClick('[data-irl="tog"][data-k="irlXt"]'); await zoeClick("[data-home]"); await zoeApp("lovense"); await zoeClick('[data-irl="tog"][data-k="irlLov"]');
  await zoeClose();
  await clear();
  await zoe(() => { CMD.Action("toy Zoe buzz"); });
  await A.pg.waitForTimeout(200);
  f = await sent();
  check(f.length === 1 && /Vibrate:/.test(f[0].b), "Zoe's own in-game buzz moves her real toy", JSON.stringify(f));
  // Bob works it: nothing unless Zoe allows other players too
  await clear(); await bobUse("buzz"); await A.pg.waitForTimeout(500);
  check((await sent()).length === 0, "Bob's remote buzz does NOT move her real toy by default");
  await zoeApp("lovense"); await zoeClick('[data-irl="tog"][data-k="irlRemote"]'); await zoeClose();
  await clear(); await bobUse("buzz"); await A.pg.waitForTimeout(500);
  f = await sent();
  check(f.length === 1 && /Vibrate:/.test(f[0].b), "with the extra switch on, Bob's remote buzz moves it", JSON.stringify(f));

  // 7. the safeword stops it and blocks more
  await clear();
  await zoe(() => { CMD.Action("safeword"); }); await A.pg.waitForTimeout(300);
  f = await sent();
  check(f.some((x) => /"Stop"/.test(x.b)), "the safeword sends Stop", JSON.stringify(f));
  await clear(); await zoe(() => { CMD.Action("toy Zoe buzz"); }); await A.pg.waitForTimeout(200);
  check((await sent()).length === 0, "and after it nothing is sent while remote control is paused");
  check(A.errors.length === 0 && B.errors.length === 0, "no page errors", [A.errors, B.errors]);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);
