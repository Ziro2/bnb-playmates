import { W, warn } from "../core/00-core.js";
import { me } from "./02-game-helpers.js";
import { hookState, oops, readMsg } from "../interaction/03-talking.js";
import { onActivity, onMsg, onMyClimax, onOtherClimax } from "../physical/09-room.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  HOOKS (through the mod SDK BnB already loaded, so we join instead of double-patching)
// ════════════════════════════════════════════════════════════════════════════════════════════════
let sdk = null;
function hook(fn, prio, cb) {
  if (sdk) { try { return sdk.hookFunction(fn, prio, cb); } catch (e) { warn("hook " + fn + ":", e); return null; } }
  const orig = W[fn]; if (typeof orig !== "function") return null;
  W[fn] = function (...args) { return cb(args, (a) => orig.apply(this, a)); };
  return true;
}
function installHooks() {
  hookState.room = !!hook("ChatRoomMessage", 5, (args, next) => {
    try {
      const data = args[0];
      if (data && data.Type === "Activity") {
        if (/^Orgasm\d$/.test(String(data.Content || "")) && typeof data.Sender === "number" && data.Sender !== me()) onOtherClimax(data.Sender);
        else onActivity(data);
      } else if (data && data.Type === "Hidden") { const m = readMsg(data); if (m) onMsg(m); }
    } catch (e) { oops("room", e); }
    return next(args);
  });
  hookState.orgasm = !!hook("ActivityOrgasmStart", 3, (args, next) => {
    try { const C = args[0]; if (C && typeof C.IsPlayer === "function" && C.IsPlayer()) setTimeout(onMyClimax, 350); } catch (e) { /* fine */ }
    return next(args);
  });
}

export function setSdk(v) { sdk = v; }

export { sdk, hook, installHooks };
