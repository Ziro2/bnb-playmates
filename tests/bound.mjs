// 0.34.29: a bound character is never narrated touching itself. Handcuffs / a hogtie-style pose flip the ambient
// desire lines to the "_bound" pools (straining against the restraints instead of "tugging at the cage"), and a
// solo climax with bound hands uses cum_self_bound — no "cum on your fingers". /pm bound shows what is detected.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
try {
  console.log("Restraint detection (/pm bound)");
  const { pg, errors } = await load(browser, {});
  const r = await pg.evaluate(async () => {
    const o = {};
    o.free = cmd("bound").join(" ");
    Player.Appearance.push({ Asset: { Name: "Handcuffs", Description: "Handcuffs", Group: { Name: "ItemHands" }, Effect: [] } });
    o.cuffs = cmd("bound").join(" ");
    Player.Appearance = Player.Appearance.filter((i) => i.Asset.Group.Name !== "ItemHands");
    Player.Pose = ["Hogtied"];
    o.pose = cmd("bound").join(" ");
    Player.Pose = [];
    Player.Appearance.push({ Asset: { Name: "BallGag", Description: "Ball gag", Group: { Name: "ItemMouth" }, Effect: [] } });
    o.gag = cmd("bound").join(" ");
    Player.Appearance = Player.Appearance.filter((i) => i.Asset.Group.Name !== "ItemMouth");
    o.after = cmd("bound").join(" ");
    return o;
  });
  check(/hands free/i.test(r.free) && /mouth free/i.test(r.free), "an unworn character is reported free", r.free);
  check(/hands BOUND/i.test(r.cuffs) && /Handcuffs/.test(r.cuffs), "handcuffs in the hands slot read as bound", r.cuffs);
  check(/hands BOUND/i.test(r.pose) && /Hogtied/.test(r.pose), "a hogtie pose reads as bound", r.pose);
  check(/mouth GAGGED/i.test(r.gag) && /hands free/i.test(r.gag) && /BallGag/.test(r.gag), "a gag reads as gagged without binding the hands", r.gag);
  check(/hands free/i.test(r.after) && /mouth free/i.test(r.after), "taking the items off reports free again", r.after);
  check(!errors.length, "no page errors", errors);
  await pg.close();

  console.log("Ambient desire lines with bound hands (Zed: cock, caged, cuffed, heat surges off for determinism)");
  const z = await load(browser, { player: { name: "Zed", pussy: "Penis", pron: "HeHim", flat: true }, settings: { heatSurges: false } });
  const r2 = await z.pg.evaluate(async () => {
    const random = Math.random; Math.random = () => 0;
    Player.Appearance.push({ Asset: { Name: "CockCage", Description: "Cock cage", Group: { Name: "ItemVulva" }, Effect: [] } });
    Player.Appearance.push({ Asset: { Name: "RopeCuffs", Description: "Rope cuffs", Group: { Name: "ItemHands" }, Effect: [] } });
    Player.ArousalSettings.Progress = 90;
    await wait(5600); roomText();                        // first tick: the cage is seen, the clock starts
    window.SKEW += 5 * 60000;                            // past the 4-minute ambient timer
    await wait(5600); const ambient = roomText();        // next tick: the ambient line
    Math.random = random;
    return ambient;
  });
  const t2 = (r2 || []).join(" | ");
  check(/Zed/.test(t2) && /writhe|strain|squirm|cannot|bound|ropes|helpless|unable/i.test(t2), "a caged, cuffed player gets a bound-hand ambient line", t2.slice(0, 300));
  check(!/tugs at|claws at|smooths|palms|fidgets with|taps the lock|absent-minded/i.test(t2), "and it never claims touching the cage", t2.slice(0, 300));
  check(!z.errors.length, "no page errors", z.errors);
  await z.pg.close();

  console.log("Solo climax with bound hands (Rex: cock, cuffed; balls off so the load stays wet)");
  const c = await load(browser, { player: { name: "Rex", pussy: "Penis", pron: "HeHim", flat: true }, settings: { ballsOn: false } });
  const r3 = await c.pg.evaluate(async () => {
    const o = { bound: [] };
    // The climax line fires 350 ms after ActivityOrgasmStart, so the seed covers the whole
    // window. cum_self legitimately holds finger lines (free hands may catch the load), so an
    // unseeded draw made the free-hand check a coin flip; seeded, it draws cum_self[0] every time.
    const random = Math.random; Math.random = () => 0;
    ActivityOrgasmStart(Player); await wait(450); o.free = roomText();
    Math.random = random;
    Player.Appearance.push({ Asset: { Name: "RopeCuffs", Description: "Rope cuffs", Group: { Name: "ItemHands" }, Effect: [] } });
    for (let i = 0; i < 2; i++) { ActivityOrgasmStart(Player); await wait(450); o.bound.push(...roomText()); window.SKEW += 120000; }
    return o;
  });
  const tf = (r3.free || []).join(" | "), tb = (r3.bound || []).join(" | ");
  // The bound-wording exclusion is the real control: if bound detection ever misfires on free
  // hands, the draw comes from cum_self_bound and one of these words shows up (bare "ropes"
  // would false-positive on cum_self[0]'s "thick ropes", so it stays out of the list).
  check(/Rex/.test(tf) && /cum|spurt|belly|thighs|stomach|chest/i.test(tf) && !/finger/i.test(tf) && !/pinned|restraints?|nowhere to be caught|cannot catch|hands bound|arms stay/i.test(tf), "free hands: the normal climax line, never bound wording", tf.slice(0, 300));
  check(/Rex/.test(tb) && !/finger/i.test(tb) && /restraint|ropes|pinned|bound|helpless/i.test(tb), "bound hands: the bound climax line, never cum on the fingers", tb.slice(0, 300));
  check(!c.errors.length, "no page errors", c.errors);
} finally { await browser.close(); }
console.log(failures() ? "\n✗ " + failures() + " check(s) failed" : "\n✓ all checks passed");
process.exit(failures() ? 1 : 0);