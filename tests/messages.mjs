// The Messages app on the phone (0.13): friends list, chat threads over friend beeps, unread dots, tune, buzz, pop-up,
// do not disturb, blocked senders, and the settings. The fake game's ServerSocket lets us deliver beeps by hand.
// Set SHOTS=/some/dir to also save screenshots.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
const shot = async (pg, name) => { if (process.env.SHOTS) await pg.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };
const stubs = (pg) => pg.evaluate(() => {
  window.__osc = 0; window.__vib = [];
  window.AudioContext = class { constructor() { this.currentTime = 0; this.state = "running"; this.destination = {}; }
    createOscillator() { window.__osc++; return { type: "", frequency: { setValueAtTime() {} }, connect() {}, start() {}, stop() {} }; }
    createGain() { return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; } resume() {} };
  Object.defineProperty(navigator, "vibrate", { value: (p) => { window.__vib.push(p); return true; }, configurable: true });
});
try {
  console.log("Messages: Zoe and Bob");
  const A = await load(browser, { player: { mn: 1, name: "Zoe" } });
  const B = await load(browser, { player: { mn: 2, name: "Bob", pussy: "Penis", pron: "HeHim", flat: true } });
  await A.pg.setViewportSize({ width: 1100, height: 760 }); await B.pg.setViewportSize({ width: 1100, height: 760 });
  await stubs(A.pg); await stubs(B.pg);
  await A.pg.waitForTimeout(6500);
  const zoe = (fn, a) => A.pg.evaluate(fn, a), bob = (fn, a) => B.pg.evaluate(fn, a);
  const beep = (pg, d) => pg.evaluate((x) => window.ServerSocket.emit("AccountBeep", x), d);
  const osc = () => zoe(() => window.__osc);

  // 1. the app and the friends list
  await A.pg.click("#pm-phone-btn");
  check(await zoe(() => !!document.querySelector('#pm-phone [data-app="messages"]')), "the home screen has a Messages app");
  await A.pg.click('#pm-phone [data-app="messages"]');
  const list = await zoe(() => document.querySelector("#pm-phone .ph-body").innerText);
  check(/Bob/.test(list) && /Amy/.test(list), "the friends from the game's friend list show up", list);
  check(await zoe(() => SENT.some(([t, d]) => t === "AccountQuery" && d.Query === "OnlineFriends")), "it asks the server who's online");
  await zoe(() => ServerSocket.emit("AccountQueryResult", { Query: "OnlineFriends", Result: [{ Type: "Friend", MemberNumber: 2, MemberName: "Bob", ChatRoomName: "Test" }] }));
  const list2 = await zoe(() => document.querySelector("#pm-phone .ph-body").innerText);
  check(/ONLINE/i.test(list2) && /in Test/.test(list2) && /OFFLINE/i.test(list2), "online friends are listed first, with their room; the rest are offline", list2);
  await shot(A.pg, "m1-list");

  // 2. send a message
  await A.pg.click('#pm-phone [data-msg="open"][data-mn="2"]');
  check(await zoe(() => /Bob/.test(document.querySelector("#pm-phone .ph-bar b").innerText) && !!document.getElementById("pm-msg-in")), "opening Bob shows the chat with a message box");
  await A.pg.fill("#pm-msg-in", "hi bob"); await A.pg.press("#pm-msg-in", "Enter");
  const sent = await zoe(() => SENT.filter(([t]) => t === "AccountBeep").map(([, d]) => d));
  check(sent.length === 1 && sent[0].MemberNumber === 2 && sent[0].BeepType === "" && sent[0].Message.replace(/\u2063[\u200B\u200C]{16}\u2063$/, "") === "hi bob", "Enter sends it as a friend beep (plus an invisible read-receipt tag)", sent);
  check(await zoe(() => [...document.querySelectorAll("#pm-phone .mg-b.me")].some((x) => /hi bob/.test(x.innerText)) && document.getElementById("pm-msg-in").value === ""), "your message shows as a bubble and the box clears");
  await A.pg.fill("#pm-msg-in", "x"); await A.pg.press("#pm-msg-in", "Enter");
  check(await zoe(() => SENT.filter(([t]) => t === "AccountBeep").length === 1), "sending twice in a flash is held back");
  await A.pg.fill("#pm-msg-in", "");

  // 2b. if the game throws while sending, the message still shows and the reason is shown
  await zoe(() => { window.__realSend = window.ServerSend; window.ServerSend = (t, d) => { window.__realSend(t, d); throw new Error("boom"); }; });
  await A.pg.waitForTimeout(700);
  await A.pg.fill("#pm-msg-in", "oops"); await A.pg.press("#pm-msg-in", "Enter");
  check(await zoe(() => SENT.some(([t, d]) => t === "AccountBeep" && d.Message.startsWith("oops"))), "the beep was handed to the game");
  check(await zoe(() => [...document.querySelectorAll("#pm-phone .mg-b.me")].some((x) => /oops/.test(x.innerText)) && /boom/.test(document.querySelector("#pm-phone .ph-body").innerText) && document.getElementById("pm-msg-in").value === ""), "an error from the game doesn't lose the message: it shows, with the reason");
  await zoe(() => { window.ServerSend = window.__realSend; });
  await A.pg.waitForTimeout(700);
  await A.pg.fill("#pm-msg-in", "fine"); await A.pg.press("#pm-msg-in", "Enter");
  check(await zoe(() => !/boom/.test(document.querySelector("#pm-phone .ph-body").innerText)), "the note goes away after the next good send");

  // 3. Bob receives it: red dot, pop-up, tune, shake
  await beep(B.pg, { MemberNumber: 1, MemberName: "Zoe", BeepType: "", Message: "hi bob" });
  check(await bob(() => { const b = document.querySelector("#pm-phone-btn .ph-bd"); return !!b && b.textContent === "1"; }), "Bob's phone button gets a red dot");
  check(await bob(() => { const t = document.getElementById("pm-toast"); return !!t && /Zoe/.test(t.innerText) && /hi bob/.test(t.innerText); }), "and a pop-up with who and what");
  check(await bob(() => window.__osc > 0 && window.__vib.length === 1 && document.getElementById("pm-phone-btn").classList.contains("ring")), "the tune plays, the phone buzzes and the button shakes");
  await shot(B.pg, "m2-toast");

  // 4. Zoe receives while looking at the chat: no ring, no dot
  const o0 = await osc();
  await beep(A.pg, { MemberNumber: 2, MemberName: "Bob", BeepType: "", Message: "hey zoe" });
  check(await zoe(() => [...document.querySelectorAll("#pm-phone .mg-b.they")].some((x) => /hey zoe/.test(x.innerText))), "a message in the chat you're looking at just appears");
  check((await osc()) === o0 && await zoe(() => !document.getElementById("pm-toast") && window.__vib.length === 0), "and doesn't ring");
  await shot(A.pg, "m3-chat");

  // 5. Zoe goes home: the next message rings and shows a red dot on the app and the button
  await A.pg.click("#pm-phone .ph-pill");
  await beep(A.pg, { MemberNumber: 2, MemberName: "Bob", BeepType: "", Message: "you there?" });
  check(await zoe(() => { const b = document.querySelector('#pm-phone [data-app="messages"] .ph-bd'); return !!b && b.textContent === "1"; }), "the Messages app shows a red dot");
  check((await osc()) > o0 && await zoe(() => window.__vib.length === 1 && /Bob/.test(document.getElementById("pm-toast").innerText)), "it rings, buzzes and pops up");
  await shot(A.pg, "m4-home-dot");
  await A.pg.click("#pm-toast");
  check(await zoe(() => /Bob/.test(document.querySelector("#pm-phone .ph-bar b").innerText) && !document.querySelector('#pm-phone .ph-bd')), "tapping the pop-up opens the chat and clears the dot");
  check(await zoe(() => /you there\?/.test(document.querySelector("#pm-phone .ph-body").innerText)), "the message is there");
  await A.pg.waitForTimeout(1200);
  check(await zoe(() => /you there\?/.test(localStorage.getItem("BnBPlaymates:msgs:1") || "")), "chats are saved in this browser");
  check(await zoe(() => !/you there\?/.test(localStorage.getItem("BnBPlaymates:1") || "")), "and kept out of the settings that sync to your account");

  // 6. do not disturb: arrives silently
  await A.pg.click("#pm-phone .ph-pill"); await A.pg.click('#pm-phone [data-app="messages"]');
  await A.pg.click('#pm-phone [data-msg="back"]').catch(() => {});
  await zoe(() => document.querySelector('[data-msg="dnd"]').click());
  check(await zoe(() => /Do not disturb: on/.test(document.querySelector("#pm-phone .ph-body").innerText)), "Do not disturb switches on");
  const o1 = await osc(), v1 = await zoe(() => window.__vib.length);
  await A.pg.click("#pm-phone .ph-pill"); await A.pg.click("#pm-phone .ph-pill");
  await beep(A.pg, { MemberNumber: 2, MemberName: "Bob", BeepType: "", Message: "shh" });
  check((await osc()) === o1 && await zoe((v) => window.__vib.length === v && !document.getElementById("pm-toast"), v1), "no tune, buzz or pop-up while it's on");
  check(await zoe(() => { const b = document.querySelector("#pm-phone-btn .ph-bd"); return !!b && b.textContent === "1"; }), "but the red dot still shows");
  await zoe(() => { document.querySelector("#pm-phone-btn").click; });
  await A.pg.click("#pm-phone-btn"); await A.pg.click('#pm-phone [data-app="messages"]');
  await zoe(() => document.querySelector('[data-msg="dnd"]').click());   // back off

  // 7. blocked people and non-message beeps are ignored
  await zoe(() => { Player.BlackList = [3]; });
  await beep(A.pg, { MemberNumber: 3, MemberName: "Amy", BeepType: "", Message: "blocked hello" });
  await beep(A.pg, { MemberNumber: 2, MemberName: "Bob", BeepType: "Leash", Message: "leash stuff" });
  check(await zoe(() => !/blocked hello|leash stuff/.test(JSON.stringify(localStorage.getItem("BnBPlaymates:msgs:1")))), "blocked people and other kinds of beep are ignored");

  // 8. tune, volume, vibrate buttons
  const o2 = await osc();
  await zoe(() => document.querySelector('[data-msg="tune"]').click());
  check((await osc()) > o2 && /Bubbles/.test(await zoe(() => document.querySelector("#pm-phone .ph-body").innerText)), "the Tune button picks the next tune and plays it");
  const o3 = await osc();
  await zoe(() => document.querySelector('[data-msg="play"]').click());
  check((await osc()) > o3, "Play plays it");
  await zoe(() => document.querySelector('[data-msg="vol"][data-d="-10"]').click());
  check(/30%/.test(await zoe(() => document.querySelector("#pm-phone .ph-body").innerText)), "Vol − lowers the volume");

  // 9. offline friend: box is disabled
  await zoe(() => ServerSocket.emit("AccountQueryResult", { Query: "OnlineFriends", Result: [] }));
  await zoe(() => document.querySelector('#pm-phone [data-msg="open"][data-mn="2"]').click());
  check(await zoe(() => document.getElementById("pm-msg-in").disabled && /offline/i.test(document.querySelector("#pm-phone .ph-body").innerText)), "an offline friend's chat says so and the box is disabled");

  // 10. delete everything takes two taps
  await A.pg.click('#pm-phone [data-msg="back"]');
  await zoe(() => document.querySelector('[data-msg="wipe"]').click());
  check(await zoe(() => /Really delete/.test(document.querySelector("#pm-phone .ph-body").innerText) && /you there/.test(localStorage.getItem("BnBPlaymates:msgs:1"))), "Delete all chats asks again first");
  await zoe(() => document.querySelector('[data-msg="wipe"]').click());
  await A.pg.waitForTimeout(1200);
  check(await zoe(() => !/you there/.test(localStorage.getItem("BnBPlaymates:msgs:1") || "")), "the second tap deletes the chats");
  await A.pg.click("#pm-phone .ph-pill"); await A.pg.click("#pm-phone .ph-pill");

  // 11. settings page
  await zoe(() => { BnBPlaymates.openPage(); document.querySelector('#pm-nav button[data-tab="consent"]').click(); });
  for (const k of ["msgOn", "msgDnd", "msgSound", "msgTune", "msgVolume", "msgVibrate", "msgToast"]) check(await zoe((x) => !!document.querySelector(`[data-k="${x}"]`), k), `settings page has ${k}`);

  check(A.errors.length === 0 && B.errors.length === 0, "no page errors", [A.errors, B.errors]);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);
