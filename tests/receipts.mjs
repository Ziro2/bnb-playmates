// Messages: the pop-up and red dot go away when you open the chat, and the sender can see "Sent" / "Read".
// Zoe (#1) and Bob (#2) run Playmates. Friend beeps are carried between the two pages by hand; hidden room messages by the wire.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
const pages = {};
const deliver = async (mn, msg) => { try { await pages[mn].evaluate((m) => ChatRoomMessage(m), msg); } catch (e) { /* closing */ } };
const wireFrom = (mn) => async (d) => { const msg = Object.assign({}, d, { Sender: mn }); if (d.Target) await deliver(d.Target, msg); else for (const k of Object.keys(pages)) await deliver(Number(k), msg); };
const NAMES = { 1: "Zoe", 2: "Bob" };
try {
  console.log("Messages: notifications clear, and read receipts");
  const A = await load(browser, { player: { mn: 1, name: "Zoe" } }, wireFrom(1));
  const B = await load(browser, { player: { mn: 2, name: "Bob", pussy: "Penis", pron: "HeHim", flat: true } }, wireFrom(2));
  pages[1] = A.pg; pages[2] = B.pg;
  for (const pg of [A.pg, B.pg]) await pg.setViewportSize({ width: 1100, height: 760 });
  await A.pg.waitForTimeout(7500);
  const zoe = (fn, a) => A.pg.evaluate(fn, a), bob = (fn, a) => B.pg.evaluate(fn, a);
  const pgOf = { 1: A.pg, 2: B.pg };
  // carry beeps from one page to the other (and clear what was sent)
  const relay = async (from, to) => {
    const out = await pgOf[from].evaluate(() => { const o = SENT.filter(([t]) => t === "AccountBeep").map(([, d]) => d); SENT.length = 0; return o; });
    for (const d of out) await pgOf[to].evaluate(([d, mn, name]) => ServerSocket.emit("AccountBeep", { MemberNumber: mn, MemberName: name, BeepType: d.BeepType, Message: d.Message }), [d, from, NAMES[from]]);
    await pgOf[to].waitForTimeout(150); return out;
  };
  const online = (who, other) => pgOf[who].evaluate(([o, n]) => ServerSocket.emit("AccountQueryResult", { Query: "OnlineFriends", Result: [{ Type: "Friend", MemberNumber: o, MemberName: n, ChatRoomName: "Test" }] }), [other, NAMES[other]]);
  const openChat = async (who, other) => { await pgOf[who].click('#pm-phone [data-app="messages"]'); await online(who, other); await pgOf[who].click('#pm-phone [data-msg="open"][data-mn="' + other + '"]'); };
  const say = async (who, other, text) => { await pgOf[who].fill("#pm-msg-in", text); await pgOf[who].press("#pm-msg-in", "Enter"); return relay(who, other); };
  const toast = (pg) => pg.evaluate(() => !!document.getElementById("pm-toast"));
  const dot = (pg) => pg.evaluate(() => !!document.querySelector("#pm-phone-btn .ph-bd"));
  const state = (pg) => pg.evaluate(() => { const s = document.querySelector("#pm-phone .mg-st"); return s ? s.innerText : ""; });
  const closePhone = async (pg) => { for (let i = 0; i < 4 && (await pg.evaluate(() => !!document.getElementById("pm-phone"))); i++) await pg.click("#pm-phone .ph-pill"); };
  const phoneOpen = (pg) => pg.evaluate(() => !!document.getElementById("pm-phone"));

  // 1. a message comes in while Zoe's phone is closed: pop-up and red dot; opening Bob's chat clears both
  await B.pg.click("#pm-phone-btn"); await openChat(2, 1);
  await say(2, 1, "hello zoe");
  check(await toast(A.pg) && await dot(A.pg), "a message rings: pop-up and red dot on the phone button");
  check(/Sent/.test(await state(B.pg)), "Bob's chat says Sent under his latest message", await state(B.pg));
  await A.pg.click("#pm-phone-btn"); await A.pg.click('#pm-phone [data-app="messages"]'); await online(1, 2);
  check(await dot(A.pg), "the list still shows an unread chat before it's opened");
  await A.pg.click('#pm-phone [data-msg="open"][data-mn="2"]');
  check(!(await toast(A.pg)) && !(await dot(A.pg)), "opening Bob's chat removes the pop-up and the red dot");
  await B.pg.waitForTimeout(300);
  check(/Read/.test(await state(B.pg)), "Bob now sees Read (sent through the room)", await state(B.pg));

  // 2. the chat is left open, the phone is closed, another message arrives; reopening Messages must clear it again
  await closePhone(A.pg);
  check(!(await phoneOpen(A.pg)), "Zoe closes the phone");
  await say(2, 1, "second one");
  check(await toast(A.pg) && await dot(A.pg), "a message to a closed phone rings again");
  check(/^Sent/.test(await state(B.pg)), "and Bob's newest message is Sent, not Read", await state(B.pg));
  await A.pg.click("#pm-phone-btn"); await A.pg.click('#pm-phone [data-app="messages"]');
  check(!(await toast(A.pg)) && !(await dot(A.pg)), "reopening Messages with Bob's chat still open clears the pop-up and the red dot");
  await B.pg.waitForTimeout(300);
  check(/Read/.test(await state(B.pg)), "and Bob sees it as Read", await state(B.pg));

  // 3. Bob isn't in Zoe's room any more: the receipt goes as a beep and the game is asked to hide it
  await bob(() => { ChatRoomCharacter = ChatRoomCharacter.filter((c) => c.MemberNumber !== 1); });
  await online(1, 2);
  await say(1, 2, "ping");
  await B.pg.waitForTimeout(200);
  const rb = await relay(2, 1);
  check(rb.some((d) => d.BeepType === "BnBPMRead" && /^BnBPMRead:\d+$/.test(d.Message)), "out of the room the receipt is a friend beep", rb);
  check(/Read/.test(await state(A.pg)), "and Zoe sees her message as Read", await state(A.pg));

  // 4. the invisible tag never shows
  const shown = await bob(() => document.querySelector("#pm-phone .ph-body").innerText);
  check(/ping/.test(shown) && !/[\u2063\u200B\u200C]/.test(shown), "the message shows as plain text with no tag", JSON.stringify(shown.slice(-60)));

  // 5. read receipts off: Bob stops telling people, and sends plain messages
  await bob(() => { BnBPlaymates.openPage(); document.querySelector('#pm-nav button[data-tab="consent"]').click(); const c = document.querySelector('[data-k="msgReceipts"]'); if (c.checked) c.click(); });
  await bob(() => { document.querySelector("#pm-page [data-do='close'], #pm-close") && document.querySelector("#pm-page [data-do='close'], #pm-close").click(); });
  await say(1, 2, "pong");
  const rb2 = await relay(2, 1);
  check(!rb2.some((d) => d.BeepType === "BnBPMRead"), "with Read receipts off Bob sends none", rb2);
  const outPlain = await say(2, 1, "plain");
  check(outPlain.some((d) => d.Message === "plain"), "and his own messages go out as plain text, no tag", outPlain);
  check(A.errors.length === 0 && B.errors.length === 0, "no page errors", [A.errors, B.errors]);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);
