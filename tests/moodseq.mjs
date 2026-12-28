// Mood by arrival order, not by clock (0.34.32). A partner whose clock differs from yours must not be able to
// out-rank a mood you picked later: what counts is the order THIS client observed moods in, never the timestamps
// inside their messages. Covers the two old-clock failure modes (fast clock, slow clock) and the hello re-win
// regression: a repeated hello carrying the same mood must not re-stamp it over my later pick.
import { chromium, load, check, failures } from "./harness.mjs";

const HOUR = 3600000;
const browser = await chromium.launch();
try {
  console.log("Mood by arrival order: skewed partner clocks must not reorder who picked last");
  const A = await load(browser, { player: { mn: 1, name: "Zoe" } });
  const pg = A.pg;
  // inject a hidden Playmates message from someone in the room, the way the server would deliver it
  const pmMsg = (mn, data) => pg.evaluate(([mn, data]) =>
    ChatRoomMessage({ Type: "Hidden", Content: "BnBPMMsg", Sender: mn, Dictionary: [{ BnBPM: Object.assign({ v: 1 }, data) }] }), [mn, data]);
  // the Scene & Mood tab's peer list: "name … mood X (scene: Y)"
  const sceneOf = (who) => pg.evaluate((who) => {
    BnBPlaymates.openPage();
    document.querySelector('#pm-nav button[data-tab="room"]').click();
    const t = document.querySelector("#pm-body").innerText.replace(/\s+/g, " ");
    document.querySelector('[data-do="close"]').click();
    const m = new RegExp(who + " .*?scene: (\\w+)").exec(t);
    return m ? m[1] : "?";
  }, who);

  // Bob helloes with the default mood and never picks one: he must not out-rank anything of mine
  await pmMsg(2, { t: "hello", ver: "0.34.31", mood: "dirty", moodAt: 0 });
  check((await sceneOf("Bob")) === "Dirty", "a partner who never picked a mood doesn't override the default", await sceneOf("Bob"));

  // Bob picks Rough on a clock an hour FAST: his pick lands now, so the scene with him is Rough
  await pmMsg(2, { t: "mood", mood: "rough", at: Date.now() + HOUR });
  check((await sceneOf("Bob")) === "Rough", "a fast-clock partner's pick is ordered by arrival, not by his timestamp", await sceneOf("Bob"));

  // I pick Sweet after him: mine is the later observation, so mine wins
  await pg.evaluate(() => cmd("mood sweet"));
  check((await sceneOf("Bob")) === "Sweet", "my later pick wins over his earlier one", await sceneOf("Bob"));

  // Bob helloes again, still Rough, clock still fast. The OLD code re-stamped his mood on every hello, which put
  // Rough back over my Sweet. A hello must only adopt a mood that is news.
  await pmMsg(2, { t: "hello", ver: "0.34.31", mood: "rough", moodAt: Date.now() + HOUR });
  check((await sceneOf("Bob")) === "Sweet", "a repeated hello with the same mood doesn't re-win it (the old clock bug)", await sceneOf("Bob"));

  // Bob picks Dirty on a clock an hour SLOW, after my Sweet. The OLD code kept his stale timestamp, so Sweet
  // stayed on my side while his side said Dirty. Arrival order says his pick is the one I just observed: Dirty.
  await pg.waitForTimeout(1100);   // his mood messages are rate-limited to 1/s
  await pmMsg(2, { t: "mood", mood: "dirty", at: Date.now() - HOUR });
  check((await sceneOf("Bob")) === "Dirty", "a slow-clock partner's newer pick wins by arrival, not by his stale timestamp", await sceneOf("Bob"));

  // A second partner, Amy, helloes without ever picking: my Rough (stamped above) still wins over her default
  await pg.evaluate(() => cmd("mood rough"));
  await pmMsg(3, { t: "hello", ver: "0.34.31", mood: "dirty", moodAt: 0 });
  check((await sceneOf("Amy")) === "Rough", "a never-picked second partner doesn't override my stamped pick", await sceneOf("Amy"));

  check(!A.errors.length, "no page errors", A.errors);
} finally {
  await browser.close();
}
console.log(failures() ? "\n✗ " + failures() + " check(s) failed" : "\n✓ all checks passed");
process.exitCode = failures() ? 1 : 0;