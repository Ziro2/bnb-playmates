import { VERSION, W, clamp } from "../core/00-core.js";
import { DEFAULTS, S, keySettingLocked, save } from "../core/01-settings.js";
import { local } from "../interaction/03-talking.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  BACKUP (0.25): settings out to a file and back in.
//   "setup" is safe to share: your taste settings only. Everything about who may touch you (consent, remote control, real toys, key, safety
//   check-in, block list) stays out of it, both going out and coming in, so a shared file can never change who can touch you.
//   "backup" is all your settings, for yourself. It is only taken back in whole by the same member number; for anyone else it counts as a setup.
//   Game state (stats, locks, pet) is not in either: the account already syncs that.
// ════════════════════════════════════════════════════════════════════════════════════════════════
const PRIVATE = /^(on|consentMode|whitelist|blacklist|allow[A-Z]\w*|maxLoadMl|shareStats|remote\w*|irl\w*|key(Hold|Holder|HolderName|LastBeg)|ck[A-Z]\w*|upd\w*|newsSeen|phoneBtnPos|msg\w*|itemX|itemY)$/;
const okKey = (k, full) => Object.prototype.hasOwnProperty.call(DEFAULTS, k) && DEFAULTS[k] !== null && typeof DEFAULTS[k] !== "undefined" && (full || !PRIVATE.test(k)) && !/^(updTold|updSeen|updLog)$/.test(k);
function backupMake(kind) {
  const full = kind === "backup", s = {};
  for (const k of Object.keys(DEFAULTS)) if (okKey(k, full) && !(full && /^(irlLovIp|irlXtId)$/.test(k))) s[k] = S[k];   // the toy-app ids stay out even of a backup
  return { app: "bnb-playmates", v: VERSION, kind: full ? "backup" : "setup", mn: full ? W.Player.MemberNumber : 0, at: new Date().toISOString(), s };
}
function backupApply(text) {
  let f; try { f = JSON.parse(String(text).slice(0, 400000)); } catch (e) { return { ok: false, msg: "That isn't a Playmates file." }; }
  if (!f || f.app !== "bnb-playmates" || !f.s || typeof f.s !== "object" || Array.isArray(f.s)) return { ok: false, msg: "That isn't a Playmates file." };
  const full = f.kind === "backup" && Number(f.mn) === W.Player.MemberNumber, take = {};
  let skipped = 0;
  for (const [k, v] of Object.entries(f.s)) {
    const d = DEFAULTS[k];
    if (!okKey(k, full) || /^(irlLovIp|irlXtId)$/.test(k) || keySettingLocked(k)) { skipped++; continue; }
    if (Array.isArray(d)) { if (!Array.isArray(v)) { skipped++; continue; } take[k] = v.slice(0, 200).map((x) => (typeof x === "number" ? (Number.isFinite(x) ? x : 0) : String(x).slice(0, 60))); }
    else if (typeof d === "number") { if (!Number.isFinite(Number(v))) { skipped++; continue; } take[k] = clamp(Number(v), -1e9, 1e9); }
    else if (typeof d === "boolean") { if (typeof v !== "boolean") { skipped++; continue; } take[k] = v; }
    else if (typeof d === "string") { if (typeof v !== "string") { skipped++; continue; } take[k] = v.slice(0, 60); }
    else skipped++;
  }
  Object.assign(S, take); save();
  return { ok: true, n: Object.keys(take).length, skipped, full, msg: "Took in " + Object.keys(take).length + " settings" + (skipped ? " (" + skipped + " left out)" : "") + (full ? "" : ". Consent, remote control, key and safety settings are never taken from a shared file.") };
}
function backupDownload(kind) {
  try {
    const b = backupMake(kind), blob = new Blob([JSON.stringify(b, null, 1)], { type: "application/json" }), a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "bnb-playmates-" + b.kind + ".json"; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    local("Saved " + Object.keys(b.s).length + " settings to bnb-playmates-" + b.kind + ".json.");
  } catch (e) { local("Couldn't make the file: " + (e && e.message)); }
}
function backupPick(after) {
  const i = document.createElement("input"); i.type = "file"; i.accept = ".json,application/json";
  i.onchange = async () => { const f = i.files && i.files[0]; if (!f) return; if (f.size > 400000) { local("That file is too big to be a Playmates file."); return; } const r = backupApply(await f.text()); local(r.msg); if (r.ok && after) after(); };
  i.click();
}
export { backupMake, backupApply, backupDownload, backupPick };
