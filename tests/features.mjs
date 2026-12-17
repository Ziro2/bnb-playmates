// v0.7 / v0.8 features with one Playmates player and partners who don't run it:
// the action table, moods, belly reactions, climax variants, soreness + aftercare, balls, the finish buttons + plugging,
// scenes and recaps, achievements and partner cards.
import { chromium, load, check, failures } from "./harness.mjs";

const MIN = 60000;
const browser = await chromium.launch();
try {
  console.log("Touching, moods, belly, soreness, scenes (Zoe: pussy; Bob and Amy have no Playmates)");
  const { pg, errors } = await load(browser, {});
  const r = await pg.evaluate(async (MIN) => {
    const o = {};
    act(2, 1, "MasturbateHand", "ItemVulva"); await wait(30); o.finger = roomText();
    ActivityOrgasmStart(Player); await wait(450); o.climax = roomText();
    act(2, 1, "MasturbateFist", "ItemButt"); await wait(30); o.fist = roomText();
    for (let i = 0; i < 4; i++) { act(2, 1, "Spank", "ItemButt"); await wait(1050); }
    o.spank = roomText();
    o.moodSet = cmd("mood sweet");
    act(2, 1, "MasturbateTongue", "ItemVulva"); await wait(30); o.lick = roomText();
    o.sore1 = cmd("sore");
    // three inferred loads from Bob fill the belly to stage 1, then he pokes it
    for (let i = 0; i < 3; i++) { act(2, 1, "PenetrateSlow", "ItemVulva"); ChatRoomMessage({ Type: "Activity", Content: "Orgasm1", Sender: 2, Dictionary: [] }); await wait(1650); }
    o.loads = roomText();
    act(2, 1, "Poke", "ItemPelvis"); await wait(30); o.poke = roomText();
    act(2, 1, "Pet", "ItemHead"); await wait(30); o.care = roomText();
    act(2, 1, "Tickle", "ItemTorso"); await wait(30); o.tickle = roomText();
    act(2, 1, "MassageFeet", "ItemFeet"); await wait(30); o.footplay = roomText();
    act(2, 1, "Step", "ItemButt"); await wait(30); o.step = roomText();
    o.sore2 = cmd("sore");
    o.recapNow = cmd("recap");
    // ten minutes later the scene is over and a recap appears
    window.SKEW += 10 * MIN; await wait(5600); o.recap = roomText();
    BnBPlaymates.openPage(); await wait(30);
    document.querySelector('#pm-nav button[data-tab="stats"]').click(); await wait(30);
    o.stats = document.querySelector("#pm-body").innerText;
    document.querySelector('#pm-nav button[data-tab="partners"]').click(); await wait(30);
    o.partners = document.querySelector("#pm-body").innerText;
    return o;
  }, MIN);
  const txt = (a) => (a || []).join(" | ");
  check(/Bob/.test(txt(r.finger)) && /finger|clit/i.test(txt(r.finger)), "fingering from someone without Playmates gets a line", r.finger);
  check(/Bob's fingers|around Bob's fingers|Bob's fingers curl/i.test(txt(r.climax)), "cumming while fingered gives the fingers climax line", r.climax);
  check(/fist/i.test(txt(r.fist)), "fisting gets a line", r.fist);
  check(/spank|smack|swat|crack/i.test(txt(r.spank)), "spanking gets a line", r.spank);
  check(/Mood: Sweet/.test(txt(r.moodSet)), "/pm mood sweet sets the mood", r.moodSet);
  check(/gently|slowly|adoring|humming|savouring/i.test(txt(r.lick)), "in the Sweet mood, licking uses a sweet line", r.lick);
  check(/ass [1-9]\.\d|ass cheeks [1-9]/.test(txt(r.sore1)), "fisting and spanking make you sore", r.sore1);
  check(/belly|tummy/i.test(txt(r.poke)) && /full|stuffed|slosh|gurgl/i.test(txt(r.poke)), "poking a full belly gives a belly reaction", r.poke);
  check(/Bob/.test(txt(r.care)) && /arms|hair|cuddles|forehead|blanket|chest|kisses/i.test(txt(r.care)), "petting after a scene counts as aftercare and gets a line", r.care);
  check(/tickl|squirm|giggl/i.test(txt(r.tickle)), "tickling gets a contextual action response", r.tickle);
  check(/foot|massage|toes/i.test(txt(r.footplay)), "foot massage gets a contextual action response", r.footplay);
  check(/foot|step|press/i.test(txt(r.step)), "stepping gets a contextual action response", r.step);
  const quiet = await load(browser, { settings: { actExtended: false } });
  const quietOut = await quiet.pg.evaluate(async () => { act(2, 1, "Tickle", "ItemTorso"); await wait(30); return roomText(); });
  check(!/tickl|squirm|giggl/i.test(txt(quietOut)), "extra action responses can be switched off", quietOut);
  await quiet.pg.close();
  check(/healing 3× faster/.test(txt(r.sore2)), "aftercare makes soreness heal faster", r.sore2);
  check(/So far: Scene with Bob/.test(txt(r.recapNow)), "/pm recap shows the scene so far", r.recapNow);
  const all = JSON.stringify(r);
  check(/Achievement unlocked: Creampied/.test(all) && /Achievement unlocked: Hand in Glove/.test(all), "achievements unlock (Creampied, Hand in Glove)", (all.match(/Achievement[^"]*/g) || []));
  check(/📝 Scene with Bob \(\d+ min\):.*took 3 loads inside/.test(txt(r.recap)), "a recap appears when the scene ends", r.recap);
  check(/Soreness/i.test(r.stats) && /Achievements · \d+ \/ \d+/i.test(r.stats) && /Scenes/i.test(r.stats) && /Fisted \/ fingered\s*1 \/ 1/.test(r.stats) && /Soreness[\s\S]*Touching/i.test(r.stats), "Stats tab has Soreness, Touching, Scenes and Achievements", r.stats.slice(0, 600));
  check(/Bob/.test(r.partners) && /Favourite holes[\s\S]{0,60}pussy ×/.test(r.partners) && /Can use you[\s\S]{0,120}yes/.test(r.partners), "Partners tab has a card for Bob (favourite hole, consent)", r.partners.slice(0, 500));
  check(!errors.length, "no page errors", errors);
  if (process.env.DUMP) console.log(r.stats);

  console.log("Finishing, plugging and balls (Zed: cock, fucking Amy who has no Playmates)");
  const z = await load(browser, { player: { name: "Zed", pussy: "Penis", pron: "HeHim", flat: true } });
  const r2 = await z.pg.evaluate(async () => {
    const o = {};
    Player.ArousalSettings.Progress = 90;
    act(1, 3, "PenetrateSlow", "ItemVulva"); await wait(30); o.prompt = roomText();
    o.buttons = document.querySelectorAll("#chat [data-pm-finish]").length;
    return o;
  });
  await z.pg.click('#chat [data-pm-finish="plug"]');
  const r3 = await z.pg.evaluate(async () => {
    const o = { picked: roomText() };
    ActivityOrgasmStart(Player); await wait(450); o.cum = roomText();
    act(1, 3, "PenetrateSlow", "ItemVulva"); await wait(30); roomText();
    ActivityOrgasmStart(Player); await wait(450); o.cum2 = roomText();
    BnBPlaymates.openPage(); await wait(30);
    o.overview = document.querySelector("#pm-body").innerText;
    document.querySelector('#pm-nav button[data-tab="giving"]').click(); await wait(30);
    o.stats = document.querySelector("#pm-body").innerText;
    return o;
  });
  const t2 = (a) => (a || []).join(" | ");
  check(/You're close, inside Amy/.test(t2(r2.prompt)) && r2.buttons === 5, "being close inside someone shows the finish buttons", r2);
  check(/Staying in and plugging them after/.test(t2(r3.picked)), "clicking a button picks it", r3.picked);
  check(/Amy/.test(t2(r3.cum)) && /plug/i.test(t2(r3.cum)), "cumming inside + plug narrates the plug", r3.cum);
  check(/drained balls|dry, aching/.test(t2(r3.cum2)), "cumming again right away is a dry, drained load", r3.cum2);
  check(/Balls/i.test(r3.stats) && /\nFull\n+\d+%/.test(r3.stats) && /Full again in/.test(r3.stats) && /Next load/.test(r3.stats), "Giving and toys page shows how full the balls are and when they refill", r3.stats.slice(0, 400));
  check(/Next load\n\d+ mL, full in/.test(r3.overview) && /You're empty, not sore, and nothing is plugged\./.test(r3.overview), "Overview: headline sentence and next load", r3.overview.slice(0, 400));
  if (process.env.DUMP) console.log(r3.stats);
  check(!z.errors.length, "no page errors", z.errors);
} finally {
  await browser.close();
}
console.log(failures() ? "\n✗ " + failures() + " check(s) failed" : "\n✓ all checks passed");
process.exitCode = failures() ? 1 : 0;
