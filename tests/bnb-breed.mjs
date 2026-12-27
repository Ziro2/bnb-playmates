// 0.34.27: when BnB's Dispensary books a load (breed-anywhere), it narrates its own line. Playmates snapshots
// its public seed ledger and checks a few seconds later: if the count moved, the line is skipped (body/stats still
// update). If BnB didn't book it, the line is said as before. "Always narrate" keeps the old behaviour.
// The fake game gets a fake frozen FarmhandDispensary (player.dispensary) with window.__SEED as the ledger.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
const loadMsg = (ml) => ({ Type: "Hidden", Content: "BnBPMMsg", Sender: 2,
  Dictionary: [{ BnBPM: { v: 1, t: "load", hole: "vulva", ml, mode: "in", kind: "cum" } }] });
const rooms = (a) => (a || []).filter((x) => x.startsWith("ROOM:")).join(" | ");
const CUM = /cums|floods|empties/i;
try {
  console.log("BnB breed lines: yielding to the Dispensary's load narration, and not yielding when it didn't book");

  // ── page 1: default "auto" ──
  const { pg, errors } = await load(browser, { player: { mn: 1, name: "Zoe", dispensary: true } });

  // 1. BnB books the load (ledger moves right after the message, like its 2.5s wait): Playmates stays quiet
  await pg.evaluate((m) => ChatRoomMessage(m), loadMsg(120));
  await pg.evaluate(() => { window.__SEED.loads = 1; window.__SEED.ml = 120; });
  await pg.waitForTimeout(4600);
  const r1 = rooms(await pg.evaluate(() => roomText()));
  const st1 = await pg.evaluate(() => BnBPlaymates.status());
  check(!CUM.test(r1), "yield: no Playmates load line when BnB's Dispensary booked it", r1.slice(0, 300));
  check(/pussy 120 mL/.test(st1), "yield: the body still takes the load (120 mL)", st1);

  // 2. BnB does NOT book the next load (breed-anywhere off, or partner off the ladder): the line is said
  await pg.waitForTimeout(600);
  await pg.evaluate((m) => ChatRoomMessage(m), loadMsg(100));
  await pg.waitForTimeout(4600);
  const r2 = rooms(await pg.evaluate(() => roomText()));
  const st2 = await pg.evaluate(() => BnBPlaymates.status());
  check(CUM.test(r2), "no yield: the load line is said when BnB's ledger didn't move", r2.slice(0, 300));
  check(/pussy 220 mL/.test(st2), "no yield: the body takes both loads (220 mL)", st2);
  check(errors.length === 0, "no page errors (auto)", errors);
  await pg.close();

  // ── page 2: "always" — narrate even when BnB booked it ──
  const B = await load(browser, { player: { mn: 1, name: "Zoe", dispensary: true }, settings: { bnbBreedLines: "always" } });
  await B.pg.evaluate((m) => ChatRoomMessage(m), loadMsg(120));
  await B.pg.evaluate(() => { window.__SEED.loads = 1; window.__SEED.ml = 120; });
  await B.pg.waitForTimeout(4600);
  const r3 = rooms(await B.pg.evaluate(() => roomText()));
  const st3 = await B.pg.evaluate(() => BnBPlaymates.status());
  check(CUM.test(r3), "always: the load line is said even though BnB booked it", r3.slice(0, 300));
  check(/pussy 120 mL/.test(st3), "always: the body takes the load once", st3);
  check(B.errors.length === 0, "no page errors (always)", B.errors);
} finally { await browser.close(); }
console.log(failures() ? "\n✗ " + failures() + " check(s) failed" : "\n✓ all checks passed");
process.exitCode = failures() ? 1 : 0;