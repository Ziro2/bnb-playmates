// Two Playmates players in one room: Zoe (page A, #1) and Bob (page B, #2). Everything a page sends to the "server" is
// relayed to the other page the way Bondage Club does it: room messages go to everyone (the sender too), a message with
// a Target only to that player. Checks the network messages: hello, mood, load (+ plug), wash, and that no line is
// narrated twice.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
const pages = {};
const deliver = async (mn, msg) => { try { await pages[mn].evaluate((m) => ChatRoomMessage(m), msg); } catch (e) { /* page closing */ } };
const wireFrom = (mn) => async (d) => {
  const msg = Object.assign({}, d, { Sender: mn });
  if (d.Target) await deliver(d.Target, msg);
  else for (const k of Object.keys(pages)) await deliver(Number(k), msg);
};
// an activity happens in the room: everyone gets it
const everyone = async (fn, ...args) => { for (const k of Object.keys(pages)) await pages[k].evaluate(fn, args); };
const room = async (mn) => pages[mn].evaluate(() => roomText());
const txt = (a) => (a || []).join(" | ");
try {
  console.log("Two players: Zoe (pussy) and Bob (cock), both running Playmates");
  const A = await load(browser, { player: { mn: 1, name: "Zoe" } }, wireFrom(1));
  const B = await load(browser, { player: { mn: 2, name: "Bob", pussy: "Penis", pron: "HeHim", flat: true } }, wireFrom(2));
  pages[1] = A.pg; pages[2] = B.pg;
  // hellos go out a couple of seconds after the room is seen
  await A.pg.waitForTimeout(7500);
  await room(1); await room(2);
  const sees = await A.pg.evaluate(() => { BnBPlaymates.openPage(); document.querySelector('#pm-nav button[data-tab="room"]').click(); const t = document.querySelector("#pm-body").innerText; document.querySelector('[data-do="close"]').click(); return t; });
  check(/Bob/.test(sees) && /v\d/.test(sees), "hello: Zoe's Room tab lists Bob as a Playmates player", sees.slice(0, 200));

  // Bob fucks Zoe: Bob's script says the act, Zoe's says her body line, nobody says the same thing twice
  await everyone(() => act(2, 1, "PenetrateSlow", "ItemVulva"));
  await A.pg.waitForTimeout(100);
  const a1 = await room(1), b1 = await room(2);
  check(/Bob/.test(txt(b1)) && /cock|pushes|sinks|slides|buries/i.test(txt(b1)), "the giver's script narrates the act", b1);
  check(!/lines up|presses the head|grabs .* hips and slides|rubs his cock/i.test(txt(a1)), "the receiver's script doesn't narrate the act again", a1);
  // Stepping is one event, and only the giver's Playmates client narrates it.
  await everyone(() => act(2, 1, "Step", "ItemButt"));
  await A.pg.waitForTimeout(100);
  const stepReceiver = await room(1), stepGiver = await room(2);
  check(/step|press/i.test(txt(stepGiver)), "the giver's script narrates the added step reaction", stepGiver);
  check(!/steps on|steps against/i.test(txt(stepReceiver)), "the receiver does not duplicate the added response", stepReceiver);


  // Bob picks the Rough mood: Zoe's script hears it
  await B.pg.evaluate(() => cmd("mood rough"));
  await A.pg.waitForTimeout(150);
  const a2 = await room(1);
  check(/Bob set the mood: Rough/.test(txt(a2)), "mood: Zoe is told Bob set the Rough mood", a2);
  const zm = await A.pg.evaluate(() => { BnBPlaymates.openPage(); document.querySelector('#pm-nav button[data-tab="room"]').click(); const t = document.querySelector("#pm-body").innerText; document.querySelector('[data-do="close"]').click(); return t; });
  check(/scene: Rough/.test(zm), "mood: the scene between them is now Rough on Zoe's side too", zm.slice(0, 300));

  // Bob cums inside and plugs her: his load message carries the exact amount and the plug
  await B.pg.evaluate(() => cmd("plug"));
  await B.pg.evaluate(() => ActivityOrgasmStart(Player));
  await everyone(() => ChatRoomMessage({ Type: "Activity", Content: "Orgasm1", Sender: 2, Dictionary: [] }));
  await A.pg.waitForTimeout(900);
  const a3 = await room(1), st3 = await A.pg.evaluate(() => BnBPlaymates.status()), dbg3 = await A.pg.evaluate(() => cmd("debug"));
  check(/pussy 120 mL/.test(st3), "load: Zoe holds exactly Bob's 120 mL", st3);
  check(/plug/i.test(txt(a3)), "load + plug: Zoe's script narrates being plugged", a3);
  check(/pussy plugged: true/.test(txt(dbg3)), "load + plug: Zoe's pussy is sealed", dbg3);
  // she must not get a second, inferred load once his message arrived
  await A.pg.waitForTimeout(4500);
  const st4 = await A.pg.evaluate(() => BnBPlaymates.status());
  check(/pussy 120 mL/.test(st4), "no double load from the orgasm activity", st4);

  // he cums again right away: drained balls, a much smaller load
  await everyone(() => act(2, 1, "PenetrateSlow", "ItemVulva"));
  await B.pg.evaluate(() => ActivityOrgasmStart(Player));
  await A.pg.waitForTimeout(900);
  const st5 = await A.pg.evaluate(() => BnBPlaymates.status());
  const ml5 = Number((/pussy (\d+) mL/.exec(st5) || [])[1]) - 120;
  check(ml5 > 10 && ml5 < 60, "balls: his second load is small (" + ml5 + " mL)", st5);

  // aftercare from Bob: Bob narrates (giver), Zoe's script heals her
  await everyone(() => act(2, 1, "Pet", "ItemHead"));
  await A.pg.waitForTimeout(100);
  const a6 = await room(1), b6 = await room(2), sore = await A.pg.evaluate(() => cmd("sore"));
  check(/Zoe/.test(txt(b6)) && /arms|hair|cuddles|forehead|close|sore spots|gentle|tight/i.test(txt(b6)), "aftercare: Bob's script narrates it", b6);
  check(!/ROOM:.*(arms|cuddles|forehead)/.test(txt(a6)), "aftercare: Zoe's script doesn't narrate it again", a6);
  check(/healing 3× faster/.test(txt(sore)), "aftercare: Zoe heals faster", sore);

  // Bob washes Zoe
  await B.pg.evaluate(() => cmd("wash zoe"));
  await A.pg.waitForTimeout(300);
  const a7 = await room(1);
  check(/Bob/.test(txt(a7)) && /wash|scrub|rinse|clean/i.test(txt(a7)), "wash: Bob washes Zoe through her script", a7);

  // both scripts keep a scene with each other
  const ra = await A.pg.evaluate(() => cmd("recap")), rb = await B.pg.evaluate(() => cmd("recap"));
  check(/Scene with Bob/.test(txt(ra)) && /Scene with Zoe/.test(txt(rb)), "scene: both players have a scene going with the other", [ra, rb]);
  check(!A.errors.length && !B.errors.length, "no page errors", [A.errors, B.errors]);
} finally {
  await browser.close();
}
console.log(failures() ? "\n✗ " + failures() + " check(s) failed" : "\n✓ all checks passed");
process.exitCode = failures() ? 1 : 0;
