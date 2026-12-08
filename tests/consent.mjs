// Consent: stretching, soreness and aftercare only change YOUR body when your consent settings allow the person doing it.
// Bob (#2) is on Zoe's friend list; #99 is a stranger. Both are in the room, neither runs Playmates.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
try {
  console.log("Consent: a stranger can be narrated, but only a friend changes Zoe's body");
  const { pg, errors } = await load(browser, {});
  const r = await pg.evaluate(async () => {
    ChatRoomCharacter.push({ MemberNumber: 99, Name: "Stranger", Nickname: "Stranger", Appearance: [], Pose: [], ArousalSettings: {} });
    const o = {};
    const sore = () => JSON.stringify(JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /BnBPlaymates/.test(k)) || "x") || "{}").st || {});
    CMD.Action("sore"); roomText();
    for (let i = 0; i < 4; i++) { act(99, 1, "Spank", "ItemButt"); await wait(1050); }
    act(99, 1, "MasturbateFist", "ItemButt"); await wait(40);
    act(99, 1, "PenetrateFast", "ItemButt", "Dildo1"); await wait(40);
    o.stranger = cmd("sore").join(" | ");
    for (let i = 0; i < 4; i++) { act(2, 1, "Spank", "ItemButt"); await wait(1050); }
    act(2, 1, "MasturbateFist", "ItemButt"); await wait(40);
    o.friend = cmd("sore").join(" | ");
    return o;
  });
  check(!/ass [1-9]\.\d|cheeks [1-9]/.test(r.stranger), "a stranger's spanking, fisting and toy don't make Zoe sore", r.stranger);
  check(/ass [1-9]\.\d|cheeks [1-9]/.test(r.friend), "a friend's spanking and fisting do", r.friend);
  check(errors.length === 0, "no page errors", errors);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);
