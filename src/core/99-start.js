import { DUPLICATE, MIN, MOD, VERSION, W, log, now, warn } from "./00-core.js";
import { ST, loadStore } from "./01-settings.js";
import { charOf, inRoom, me } from "../game/02-game-helpers.js";
import { oops } from "../interaction/03-talking.js";
import { fillStage, ourBellyStage, ourCups, pregStage } from "../physical/05-body.js";
import { setLastPregStage, setLastStage } from "../interaction/07-receiving.js";
import { tick } from "../physical/08-stretch-and-clock.js";
import { hello, lastHello, peers } from "../physical/09-room.js";
import { washBody } from "../physical/10-washing.js";
import { bridgeInstall } from "../game/11-bridge.js";
import { installHooks, sdk, setSdk } from "../game/12-hooks.js";
import { commands, safeword, statusText } from "../ui/13-commands.js";
import { box, openPage, refreshPage, registerPage, tab } from "../ui/14-page.js";
import { moodWith, setMood } from "../advanced/16-moods-actions.js";
import { finishClicks } from "../advanced/17-sore-balls-finish.js";
import { recapText, scene } from "../advanced/18-scene-achievements.js";
import { phoneSync } from "../communication/23-phone.js";
import { updateStart } from "../management/27-update.js";
import { msgSync } from "../communication/24-messages.js";
import { itemsInit, itemsSync } from "../game/29-items.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  START
// ════════════════════════════════════════════════════════════════════════════════════════════════
// The whole script runs from here: the other parts only define things. A second installed copy stops here.
let lastRoom = "", t0 = 0, boot = null;
if (DUPLICATE) console.warn("[Playmates] already running, skipping second copy");
else boot0();
function boot0() {
W.BnBPlaymates = Object.freeze({
  version: VERSION, status: () => statusText(), stage: () => ourBellyStage(), cups: () => ourCups(),
  openPage: () => openPage(), safeword: () => safeword(), mood: (m) => (m ? setMood(m) : moodWith(0)), recap: () => (scene ? recapText(scene) : ST.lastRecap && ST.lastRecap.text), wash: () => washBody("wash", me()), rinse: () => washBody("rinse", me()),
});
bridgeInstall();   // as early as possible, so a Dispensary that loads after us lands in our setter
t0 = now();
boot = setInterval(() => {
  const p = W.Player;
  if (!sdk && W.bcModSdk && typeof W.bcModSdk.registerMod === "function") {
    try { setSdk(W.bcModSdk.registerMod({ name: MOD, fullName: "BnB Playmates", version: VERSION, repository: "https://github.com/Ziro2/bnb-playmates" })); } catch (e) { warn("mod SDK:", e); setSdk(null); }
  }
  if (!p || typeof p.MemberNumber !== "number" || !p.ExtensionSettings) return;
  if (!sdk && now() - t0 < 15000) return;   // give BnB a moment to bring the SDK
  clearInterval(boot);
  try { start(); } catch (e) { warn("didn't start:", e); }
}, 1000);
}
function start() {
  loadStore();
  installHooks();
  commands();
  registerPage();
  try { itemsInit(); } catch (e) { warn("items:", e); }
  try { phoneSync(); msgSync(); } catch (e) { warn("phone:", e); }
  try { updateStart(); } catch (e) { warn("updates:", e); }
  finishClicks();
  setLastStage(fillStage()); setLastPregStage(pregStage());
  if (W.__MAH_LOADED__) warn("BC Master Addon is also running: turn off its \"Feed the Farmhand Companion\" so the two bridges don't fight.");
  setInterval(() => {
    try {
      tick();
      phoneSync();
      msgSync();
      itemsSync();
      const rn = inRoom() && W.ChatRoomData ? String(W.ChatRoomData.Name || "") : "";
      if (rn && rn !== lastRoom) { lastRoom = rn; peers.clear(); setTimeout(() => hello(true), 2000); }
      if (!rn) lastRoom = "";
      if (rn && now() - lastHello > 5 * MIN) hello(false);
      for (const [mn, p] of peers) if (now() - p.at > 15 * MIN || !charOf(mn)) peers.delete(mn);
      if (box && tab !== "consent" && tab !== "giving") refreshPage();
    } catch (e) { oops("tick", e); }
  }, 5000);
  log("v" + VERSION + " loaded. /pm for commands, Preferences → Extensions → BnB Playmates for settings.");
}
export { start };
