// 0.34.34 Partner load size and plugged-hole wording: an inferred load (the partner doesn't run Playmates, so there's
// no "load" message to wait for) uses S.partnerLoadMl when it's set, and a load into an already-plugged hole gets the
// cum_in_plug lines — the plug holds the load in, and every line still says cums/floods/empties. A hole counts as
// plugged when a solid plug item is worn, or when a partner sealed it (the virtual seal kept in the save data).
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
const climax = async (pg) => {
  await pg.evaluate(() => act(2, 1, "Penetrate", "ItemVulva"));
  await pg.waitForTimeout(300);
  await pg.evaluate(() => ChatRoomMessage({ Type: "Activity", Content: "Orgasm0", Sender: 2 }));
  await pg.waitForTimeout(2500);   // the inference waits 1200ms for a partner message that never comes
};
try {
  console.log("Partner load: inferred size from partnerLoadMl, and the plugged-hole wording");

  // ── 1. the size comes from partnerLoadMl and lands in the stats ──
  const A = await load(browser, { player: { mn: 1, name: "Zoe" }, settings: { partnerLoadMl: 250 } });
  await A.pg.waitForTimeout(2000);
  await climax(A.pg);
  let t = await A.pg.evaluate(() => roomText());
  check(t.some((x) => /Bob/.test(x) && /cums|floods|empties/.test(x)), "the inferred load is narrated", t);
  let st = (await A.pg.evaluate(() => cmd("stats"))).join("\n");
  check(/loads taken 1 \(250 mL\)/.test(st), "partnerLoadMl sets the size, and the stats show it", st.slice(0, 200));
  check(A.errors.length === 0, "no page errors", A.errors);
  await A.pg.close();

  // ── 2. a load into a hole with a solid plug item worn speaks the cum_in_plug lines ──
  const B = await load(browser, { player: { mn: 1, name: "Zoe" }, settings: { partnerLoadMl: 250 } });
  await B.pg.evaluate(() => {
    Player.Appearance.push({ Asset: { Group: { Name: "ItemVulva" }, Name: "VibraPlug", Description: "Silicone plug" } });
  });
  await B.pg.waitForTimeout(2000);
  await climax(B.pg);
  t = await B.pg.evaluate(() => roomText());
  check(t.some((x) => /Bob/.test(x) && /plug|blocked|sealed/.test(x) && /cums|floods|empties/.test(x)), "the plugged hole gets the cum_in_plug wording", t);
  st = (await B.pg.evaluate(() => cmd("stats"))).join("\n");
  check(/loads taken 1 \(250 mL\)/.test(st), "and the load still lands", st.slice(0, 200));
  check(B.errors.length === 0, "no page errors", B.errors);

  // ── 3. same wording when a partner sealed the hole — the virtual plug lives in the save data, no item worn ──
  const C = await load(browser, { player: { mn: 1, name: "Zoe" }, settings: { partnerLoadMl: 250 }, st: { seal: { vulva: { until: Date.now() + 3600000, by: "Bob" } } } });
  await C.pg.waitForTimeout(2000);
  await climax(C.pg);
  t = await C.pg.evaluate(() => roomText());
  check(t.some((x) => /Bob/.test(x) && /plug|blocked|sealed/.test(x) && /cums|floods|empties/.test(x)), "the sealed hole gets the same wording", t);
  st = (await C.pg.evaluate(() => cmd("stats"))).join("\n");
  check(/loads taken 1 \(250 mL\)/.test(st), "and the load still lands", st.slice(0, 200));
  check(C.errors.length === 0, "no page errors", C.errors);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);