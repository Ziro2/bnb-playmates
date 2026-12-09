// The milking machine (0.15): a crafted "cock milker" milks cum from your balls into its jar. Milk, Empty jar, the jar
// filling up and stopping when full, going dry when the balls are empty, the art on the Toys page, and breast pumps staying
// breast pumps. Bob has a cock; Zoe doesn't. Set SHOTS=/some/dir to also save screenshots.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
const shot = async (pg, name) => { if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const wear = (pg, items) => pg.evaluate((its) => {
  Player.Appearance = Player.Appearance.filter((x) => !x.Craft);
  for (const [group, name, desc] of its) Player.Appearance.push({ Asset: { Name: name.replace(/\W/g, ""), Description: name, Group: { Name: group }, Effect: [] }, Craft: { Name: name, Description: desc, MemberNumber: 3 } });
}, items);
try {
  console.log("Milker: Bob (has a cock) and Zoe (doesn't)");
  const B = await load(browser, { player: { mn: 2, name: "Bob", pussy: "Penis", pron: "HeHim", flat: true } });
  const Z = await load(browser, { player: { mn: 1, name: "Zoe" } });
  await B.pg.setViewportSize({ width: 1100, height: 800 });
  const bob = (fn, a) => B.pg.evaluate(fn, a), zoe = (fn, a) => Z.pg.evaluate(fn, a);
  const toysTab = (pg) => pg.evaluate(() => { BnBPlaymates.openPage(); document.querySelector('#pm-nav button[data-tab="toys"]').click(); });
  const press = (pg, group, act) => pg.evaluate(([g, a]) => { const b = document.querySelector(`[data-toy="${g}"][data-act="${a}"]`); if (b) b.click(); return !!b; }, [group, act]);
  const art = (pg) => pg.evaluate(() => { const a = document.querySelector(".pm-art"); return a ? a.innerText.replace(/\s+/g, " ") : ""; });
  const said = (pg, re) => pg.evaluate((src) => SENT.some(([t, d]) => t === "ChatRoomChat" && new RegExp(src, "i").test(JSON.stringify(d))), re.source);
  const saved = async (pg, mn) => { await pg.waitForTimeout(1900); return pg.evaluate((k) => localStorage.getItem(k) || "", "BnBPlaymates:" + mn); };

  // 1. a cock milker is found, with Milk and Empty jar (and no breast Pump)
  await wear(B.pg, [["ItemVulva", "Cock milker", "milks you, strong, jar 500ml"]]);
  await B.pg.waitForTimeout(7500);
  await toysTab(B.pg);
  check(await bob(() => !!document.querySelector('[data-toy="ItemVulva"][data-act="milk"]') && !!document.querySelector('[data-toy="ItemVulva"][data-act="empty"]')), "a crafted cock milker gets Milk and Empty jar buttons");
  check(await bob(() => !document.querySelector('[data-toy="ItemVulva"][data-act="pump"]')), "and isn't treated as a breast pump");
  check(await bob(() => !!document.querySelector(".pm-art svg")), "its art shows on the Toys page");
  check(/Jar: 0 mL of 500 mL/.test(await art(B.pg)), "the jar starts empty and holds the size from the craft", await art(B.pg));
  await shot(B.pg, "k1-empty");

  // 2. milking fills the jar, drains the balls, shows in the art, says something, and counts in the stats
  check(await press(B.pg, "ItemVulva", "milk"), "the Milk button is there");
  const a1 = await art(B.pg), m1 = /Jar: (\d+) mL/.exec(a1);
  check(m1 && Number(m1[1]) >= 50, "one go milks a good amount into the jar", a1);
  check(await said(B.pg, /jar|milk|machine|pull|rhythm/), "it says so in chat");
  await shot(B.pg, "k2-some");
  const s1 = await saved(B.pg, 2), js = JSON.parse(s1 || "{}").st || {};
  check(js.jars && js.jars.ItemVulva > 0 && js.stats.milkedCumTimes === 1 && js.stats.milkedCum === js.jars.ItemVulva, "the jar and the stats are saved", js.jars);
  check(js.balls < 0.9, "and your balls are emptier", js.balls);

  await bob(() => { document.querySelector('#pm-nav button[data-tab="stats"]').click(); });
  check(await bob(() => /Milked by a machine/.test(document.querySelector("#pm-body").innerText)), "the stats page counts what the machine milked");
  await bob(() => { document.querySelector('#pm-nav button[data-tab="toys"]').click(); });

  // 3. keep milking: it fills further and finally runs dry
  for (let i = 0; i < 12; i++) { await press(B.pg, "ItemVulva", "milk"); }
  const a2 = await art(B.pg), full = Number((/Jar: (\d+) mL/.exec(a2) || [])[1]);
  check(full > Number(m1[1]) && full <= 500, "more milking fills it further, never past the jar size", a2);
  check(await said(B.pg, /nothing left|wringing|pulling at nothing/), "empty balls say there's nothing left to take");
  await press(B.pg, "ItemVulva", "milk");
  check(Number((/Jar: (\d+) mL/.exec(await art(B.pg)) || [])[1]) === full, "and a dry go adds nothing to the jar");

  // 4. emptying the jar
  check(await press(B.pg, "ItemVulva", "empty") && /Jar: 0 mL/.test(await art(B.pg)), "Empty jar pours it out");
  check(await said(B.pg, /unscrews|pours out/), "and says so");
  check(!(await press(B.pg, "ItemVulva", "empty")) || /Jar: 0 mL/.test(await art(B.pg)), "emptying an empty jar changes nothing");

  // 5. a small jar fills up and stops (a fresh player, so the balls are full and the jar is the limit)
  const T = await load(browser, { player: { mn: 4, name: "Tom", pussy: "Penis", pron: "HeHim", flat: true } });
  await T.pg.setViewportSize({ width: 1100, height: 800 });
  await wear(T.pg, [["ItemVulva", "Tiny milker", "cock milker, jar 100ml"]]);
  await T.pg.waitForTimeout(7500);
  await toysTab(T.pg);
  await press(T.pg, "ItemVulva", "milk"); await press(T.pg, "ItemVulva", "milk");
  check(/Jar: 100 mL of 100 mL/.test(await art(T.pg)), "a small jar fills right up to its size", await art(T.pg));
  check(await said(T.pg, /full to the brim|clicks off/), "and says the jar is full");
  await press(T.pg, "ItemVulva", "milk");
  check(/Jar: 100 mL of 100 mL/.test(await art(T.pg)), "a full jar stops the machine");
  await shot(T.pg, "k3-small-jar");
  check(T.errors.length === 0, "no page errors for Tom", T.errors);

  // 6. a plain milking machine worn down there by someone with a cock milks the cock; a breast pump stays a breast pump
  await wear(B.pg, [["ItemVulva", "Milking machine", "automatic, strong"], ["ItemNipples", "Breast pump", "milker for breasts, suction"]]);
  await B.pg.waitForTimeout(3600);
  await toysTab(B.pg);
  check(await bob(() => !!document.querySelector('[data-toy="ItemVulva"][data-act="milk"]') && !document.querySelector('[data-toy="ItemVulva"][data-act="pump"]')), "a plain milking machine down there milks the cock");
  check(await bob(() => !!document.querySelector('[data-toy="ItemNipples"][data-act="pump"]') && !document.querySelector('[data-toy="ItemNipples"][data-act="milk"]')), "a breast pump on the nipples is still a breast pump");

  // 7. someone without a cock: it has nothing to milk
  await wear(Z.pg, [["ItemVulva", "Cock milker", "milks you, jar 500ml"]]);
  await Z.pg.waitForTimeout(7500);
  await toysTab(Z.pg);
  await press(Z.pg, "ItemVulva", "milk");
  check(!/Jar: [1-9]/.test(await art(Z.pg)), "with no cock there is nothing to milk");

  check(B.errors.length === 0 && Z.errors.length === 0, "no page errors", [B.errors, Z.errors]);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);
