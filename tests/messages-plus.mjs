// Messages, upgraded (0.24): the online list keeps itself up to date (even with the phone shut) and tells you when a friend comes
// online; reply right from the pop-up or to one message (the reply carries the quote); nicknames for the people you chat with.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
const stubs = (pg) => pg.evaluate(() => {
  window.__osc = 0; window.__vib = [];
  window.AudioContext = class { constructor() { this.currentTime = 0; this.state = "running"; this.destination = {}; }
    createOscillator() { window.__osc++; return { type: "", frequency: { setValueAtTime() {} }, connect() {}, start() {}, stop() {} }; }
    createGain() { return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; } resume() {} };
  Object.defineProperty(navigator, "vibrate", { value: (p) => { window.__vib.push(p); return true; }, configurable: true });
});
try {
  console.log("Messages plus: Zoe chats with Bob (and Amy)");
  const A = await load(browser, { player: { mn: 1, name: "Zoe" } });
  await A.pg.setViewportSize({ width: 1100, height: 760 });
  await stubs(A.pg);
  await A.pg.waitForTimeout(6500);
  const zoe = (fn, a) => A.pg.evaluate(fn, a);
  const beep = (d) => zoe((x) => window.ServerSocket.emit("AccountBeep", x), d);
  const online = (list) => zoe((r) => window.ServerSocket.emit("AccountQueryResult", { Query: "OnlineFriends", Result: r }), list);
  const sentBeeps = () => zoe(() => SENT.filter(([t]) => t === "AccountBeep").map(([, d]) => d));
  const toastText = () => zoe(() => { const t = document.getElementById("pm-toast"); return t ? t.innerText.replace(/\s+/g, " ") : ""; });

  // 1. who's online updates by itself: the question is asked with the phone shut, and a friend arriving later is announced
  check(await zoe(() => SENT.some(([t, d]) => t === "AccountQuery" && d.Query === "OnlineFriends") && !document.querySelector("#pm-phone")), "the online list is asked for in the background, with the phone shut");
  await online([{ Type: "Friend", MemberNumber: 2, MemberName: "Bob", ChatRoomName: "Test" }]);
  check((await toastText()) === "", "the first answer is just the starting point (no pop-up)");
  await online([{ Type: "Friend", MemberNumber: 2, MemberName: "Bob", ChatRoomName: "Test" }, { Type: "Friend", MemberNumber: 3, MemberName: "Amy", ChatRoomName: "Test" }]);
  check(/Amy is online/.test(await toastText()), "a friend who comes online later gets a pop-up", await toastText());
  check(await zoe(() => !document.querySelector("#pm-toast .pm-tq")), "(without a Reply row, it's not a message)");
  await beep({ MemberNumber: 2, MemberName: "Bob", BeepType: "", Message: "ping" });
  check(/Bob ping/.test(await toastText()) && await zoe(() => !!document.querySelector('#pm-toast [data-act="r"]')), "a message pop-up shows Bob's message with a Reply button", await toastText());
  await online([{ Type: "Friend", MemberNumber: 2, MemberName: "Bob" }, { Type: "Friend", MemberNumber: 3, MemberName: "Amy" }, { Type: "Friend", MemberNumber: 7, MemberName: "Eve" }]);
  check(/Bob ping/.test(await toastText()), "an 'online' pop-up never covers a message pop-up");

  // 2. reply right from the pop-up
  await zoe(() => document.querySelector('#pm-toast [data-act="r"]').click());
  check(await zoe(() => !!document.querySelector("#pm-toast input.pm-ti")), "Reply opens a box inside the pop-up");
  await A.pg.fill("#pm-toast input.pm-ti", "pong"); await A.pg.press("#pm-toast input.pm-ti", "Enter");
  const b1 = await sentBeeps();
  check(b1.length === 1 && b1[0].MemberNumber === 2 && b1[0].Message.startsWith("pong"), "Enter sends it to Bob as a friend beep", b1);
  check((await toastText()) === "" && await zoe(() => { const b = document.querySelector("#pm-phone-btn .ph-bd"); return !b; }), "the pop-up goes away and Bob's message counts as read");

  // 3. reply to one message (the quote travels with the reply)
  await A.pg.click("#pm-phone-btn"); await A.pg.click('#pm-phone [data-app="messages"]'); await A.pg.click('#pm-phone [data-msg="open"][data-mn="2"]');
  check(await zoe(() => [...document.querySelectorAll("#pm-phone .mg-b.they")].some((b) => /ping/.test(b.innerText)) && [...document.querySelectorAll("#pm-phone .mg-b.me")].some((b) => /pong/.test(b.innerText))), "the chat has Bob's ping and the quick reply");
  await zoe(() => [...document.querySelectorAll("#pm-phone .mg-b.they")].find((b) => /ping/.test(b.innerText)).querySelector(".mg-rp").click());
  check(await zoe(() => { const q = document.querySelector("#pm-phone .mg-quote"); return !!q && /Replying to .ping./.test(q.innerText); }), "the reply button on a message shows who/what you're replying to");
  await A.pg.fill("#pm-msg-in", "got it"); await A.pg.press("#pm-msg-in", "Enter");
  const b2 = await sentBeeps();
  check(b2.length === 2 && b2[1].Message.startsWith("\u21AA \u201Cping\u201D got it"), "the sent message carries the quote", b2.map((x) => x.Message.slice(0, 30)));
  check(await zoe(() => { const m = [...document.querySelectorAll("#pm-phone .mg-b.me")].pop(); return !!m && /ping/.test(m.querySelector(".mg-q").innerText) && /got it/.test(m.innerText) && !document.querySelector("#pm-phone .mg-quote"); }), "it shows as a quote above your words, and the reply chip clears");
  await beep({ MemberNumber: 2, MemberName: "Bob", BeepType: "", Message: "\u21AA \u201Cgot it\u201D thanks" });
  check(await zoe(() => { const m = [...document.querySelectorAll("#pm-phone .mg-b.they")].pop(); return !!m && /got it/.test(m.querySelector(".mg-q").innerText) && /thanks/.test(m.innerText); }), "a reply that quotes you shows the same way");
  await A.pg.waitForTimeout(700);   // (sending twice in a flash is held back)
  await A.pg.fill("#pm-msg-in", "x"); await A.pg.press("#pm-msg-in", "Enter");   // a plain message after: no stale quote
  await A.pg.waitForTimeout(300);
  check((await sentBeeps()).pop().Message.startsWith("x"), "the quote doesn't stick to the next message");

  // 4. nicknames
  await zoe(() => document.querySelector('#pm-phone [data-msg="nick"]').click());
  check(await zoe(() => !!document.getElementById("pm-nick-in") && /Nickname for Bob/.test(document.getElementById("pm-nick-in").placeholder)), "Nickname opens a box");
  await A.pg.fill("#pm-nick-in", "Bobby"); await A.pg.press("#pm-nick-in", "Enter");
  check(await zoe(() => /Bobby/.test(document.querySelector("#pm-phone .ph-bar b").innerText) && !document.getElementById("pm-nick-in")), "Enter saves it and the chat's title shows it");
  await A.pg.click('#pm-phone [data-msg="back"]');
  check(await zoe(() => { const r = document.querySelector('#pm-phone [data-msg="open"][data-mn="2"]'); return /Bobby/.test(r.innerText) && r.title === "Bob"; }), "the list shows the nickname, with the game's name as the tooltip");
  await A.pg.waitForTimeout(1200);
  check(await zoe(() => /"nick":\{"2":"Bobby"\}/.test(localStorage.getItem("BnBPlaymates:msgs:1") || "")), "it's saved in this browser with the chats");
  await A.pg.click("#pm-phone .ph-pill"); await A.pg.click("#pm-phone .ph-pill");
  await beep({ MemberNumber: 2, MemberName: "Bob", BeepType: "", Message: "hello again" });
  check(/Bobby hello again/.test(await toastText()), "pop-ups use the nickname too", await toastText());
  await A.pg.click("#pm-toast .pm-tm");
  await zoe(() => document.querySelector('#pm-phone [data-msg="nick"]').click());
  await zoe(() => document.querySelector('#pm-phone [data-msg="nickclear"]').click());
  check(await zoe(() => /Bob$/.test(document.querySelector("#pm-phone .ph-bar b").innerText.trim())), "Remove puts the game's name back");

  // 5. settings
  await zoe(() => { BnBPlaymates.openPage(); document.querySelector('#pm-nav button[data-tab="consent"]').click(); });
  check(await zoe(() => !!document.querySelector('[data-k="msgOnline"]')), "the Friend online pop-up can be switched off on the Consent page");

  check(A.errors.length === 0, "no page errors", A.errors);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);
