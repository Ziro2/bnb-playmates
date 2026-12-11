import { VERSION, W } from "../core/00-core.js";
import { S, ST } from "../core/01-settings.js";
import { hookState } from "../interaction/03-talking.js";
import { peers } from "../physical/09-room.js";

// /pm selftest: do the game functions the script leans on exist in this game version? Prints a report, changes nothing.
// need = the script is broken without it; nice = one feature quietly doesn't work without it.
const NEED = ["Player", "ServerSend", "InventoryGet", "InventoryWear", "InventoryRemove", "CharacterRefresh", "ChatRoomCharacterUpdate", "ChatRoomSendLocal", "ChatRoomMessage", "ChatRoomCharacter", "AssetGet", "AssetGroupGet", "LZString", "ServerPlayerExtensionSettingsSync"];
const NICE = [
  ["ServerChatRoomGetAllowItem", "Game toys (the game's item permissions)"], ["InventoryBlockedOrLimited", "Game toys (blocked and limited items)"], ["InventoryItemHasEffect", "Locks, toys"],
  ["InventoryGroupIsBlocked", "Locks, toys"], ["InventoryLock", "Key lock"], ["InventoryUnlock", "Key lock"], ["InventoryAdd", "Custom items"], ["AssetAdd", "Custom items"], ["ServerAccountBeep", "Friend beeps, update notices, check-in beeps"],
  ["ActivitySetArousal", "Arousal, orgasm"], ["ActivityOrgasmPrepare", "Orgasm"], ["ActivityOrgasmRuined", "Orgasm"], ["CommandCombine", "The /pm command"], ["PreferenceRegisterExtensionSetting", "The Extensions button in Preferences"],
  ["CraftingDescription", "Crafted toys"], ["FarmhandCompanion", "BnB link (drawing)"], ["FarmhandDispensary", "BnB link (loads)"], ["ServerSocket", "Friend beeps"],
];
const has = (n) => { try { return typeof W[n] !== "undefined" && W[n] !== null; } catch (e) { return false; } };
function selftestText() {
  const out = [], miss = [], missNice = [];
  for (const n of NEED) if (!has(n)) miss.push(n);
  for (const [n, what] of NICE) if (!has(n)) missNice.push(n + " (" + what + ")");
  out.push("Playmates " + VERSION + " self-test · game " + (W.GameVersion || "version unknown"));
  out.push(miss.length ? "✗ Missing and needed: " + miss.join(", ") : "✓ All " + NEED.length + " needed game functions are there");
  out.push(missNice.length ? "✗ Missing, one feature each: " + missNice.join("; ") : "✓ All " + NICE.length + " optional ones are there");
  out.push((hookState.room ? "✓" : "✗") + " room messages hooked · " + (hookState.orgasm ? "✓" : "✗") + " orgasm hooked · " + (hookState.sdk ? "✓ mod SDK" : "· direct patch (no mod SDK)"));
  let ok = false; try { const t = W.Player && W.Player.ExtensionSettings; ok = !!t; } catch (e) { /* none */ }
  out.push((ok ? "✓" : "✗") + " account storage reachable · save is " + Math.round(JSON.stringify({ s: S, st: ST }).length / 1024) + " KB");
  out.push("In a room: " + (W.ChatRoomData ? W.ChatRoomData.Name : "no") + " · " + peers.size + " other Playmates user" + (peers.size === 1 ? "" : "s") + " seen");
  out.push(!miss.length ? (missNice.length ? "Works, with the gaps above." : "Everything the script needs is here.") : "Playmates will misbehave on this game version. Send this report along with /pm debug.");
  return out;
}
export { selftestText };
