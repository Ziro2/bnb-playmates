// 0.34.31 "only my side": by default each client narrates only its own player — a partner who isn't running
// Playmates is never spoken for by your script. Turn on "Narrate partners without Playmates" and the old fallback
// narrates them again. These pin both directions across the three narration gates (the act line, the action line,
// the load line) and confirm your OWN side is still narrated either way.
//   Bob (2) and Amy (3) never send a hello, so they aren't peers — exactly the "no Playmates" case.
//   Pats are tested BEFORE any penetration: a recent scene makes careMatters() true, which turns a pat into an
//   aftercare action (a LOCAL note) instead of the headpat act line these checks are about.
import { chromium, load, check, failures } from "./harness.mjs";

const ACT = /^ROOM: Bob .*(cock|buries)/;           // the giver's act line — a body/react line never reads "Bob … cock/buries"
const HIS = /^ROOM: Bob /;                          // a line narrated as Bob's action (react lines start with the receiver, not him)
const MINE = /^ROOM: Zoe /;
const isLoad = (x) => /Bob/.test(x) && /(cums|floods|empties)/.test(x);   // Bob's cum_in line ({n} = Bob; the pool always says cums/floods/empties)

const browser = await chromium.launch();
try {
  console.log("Only my side (setting off): the action line");
  const a = await load(browser, { settings: { narrateNoPM: false } });
  const r = await a.pg.evaluate(async () => {
    const o = {};
    act(2, 1, "Pet", "ItemHead"); await wait(60); o.pat = roomText();
    act(1, 2, "Pet", "ItemHead"); await wait(60); o.mypat = roomText();
    return o;
  });
  check(!r.pat.some((x) => HIS.test(x)), "off: a headpat from someone without Playmates gets no line for them", r.pat);
  check(r.mypat.some((x) => MINE.test(x)), "off: your own headpat is still narrated", r.mypat);
  check(!a.errors.length, "no page errors", a.errors);
  await a.pg.close();

  console.log("Only my side (setting off): the act line and the load line");
  const b = await load(browser, { settings: { narrateNoPM: false } });
  const r2 = await b.pg.evaluate(async () => {
    const o = {};
    act(2, 1, "PenetrateSlow", "ItemVulva"); await wait(60); o.fucked = roomText();
    ChatRoomMessage({ Type: "Activity", Content: "Orgasm1", Sender: 2, Dictionary: [] }); await wait(1500); o.load = roomText();
    return o;
  });
  check(!r2.fucked.some((x) => ACT.test(x)), "off: being fucked by someone without Playmates gets no act line for them", r2.fucked);
  check(r2.fucked.length > 0, "off: your own side still narrates — your body reacts", r2.fucked);
  check(!r2.load.some(isLoad), "off: their orgasm does not put a narrated load in you", r2.load);
  check(!b.errors.length, "no page errors", b.errors);
  await b.pg.close();

  console.log("Opted in (setting on): the fallback narrates a partner without Playmates again");
  const c = await load(browser, { settings: { narrateNoPM: true } });
  const r3 = await c.pg.evaluate(async () => {
    const o = {};
    act(2, 1, "Pet", "ItemHead"); await wait(60); o.pat = roomText();
    act(2, 1, "PenetrateSlow", "ItemVulva"); await wait(60); o.fucked = roomText();
    ChatRoomMessage({ Type: "Activity", Content: "Orgasm1", Sender: 2, Dictionary: [] }); await wait(1500); o.load = roomText();
    return o;
  });
  check(r3.pat.some((x) => HIS.test(x)), "on: a headpat from someone without Playmates gets a line again", r3.pat);
  check(r3.fucked.some((x) => ACT.test(x)), "on: being fucked by someone without Playmates gives an act line again", r3.fucked);
  check(r3.load.some(isLoad), "on: their orgasm puts a narrated load in you again", r3.load);
  check(!c.errors.length, "no page errors", c.errors);
} finally {
  await browser.close();
}
console.log(failures() ? "\n✗ " + failures() + " check(s) failed" : "\n✓ all checks passed");
process.exitCode = failures() ? 1 : 0;