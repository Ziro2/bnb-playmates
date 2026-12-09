import { VERSION } from "../core/00-core.js";
import { S, ST, save } from "../core/01-settings.js";
import { esc } from "../ui/14-page.js";
import { cmp, updateCheck, updateStatus } from "../management/27-update.js";
import { drawPhone } from "./23-phone.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  THE WHAT'S NEW APP (0.20): the last few changelog entries the update checker has seen, to reread whenever you like.
//  27-update.js saves them in ST.news each time it reaches GitHub (so they're here offline too, and developer notes never appear).
//  A red dot shows when there's a version you haven't looked at; opening the app clears it.
// ════════════════════════════════════════════════════════════════════════════════════════════════
let info = "";
const latest = () => (ST.news[0] ? ST.news[0].v : "");
const newsTitle = () => "What's new";
const newsBadge = () => (latest() && cmp(latest(), S.newsSeen || "0.0.0") > 0 ? 1 : 0);
function newsBody() {
  if (latest() && S.newsSeen !== latest()) { S.newsSeen = latest(); save(); }
  const cards = ST.news.map((n) => {
    const tag = n.v === VERSION ? "you have this" : cmp(n.v, VERSION) > 0 ? "newer than yours" : "";
    return `<div class="rc-s"><h4>${esc(n.v)}${tag ? ` <span class="nw-tag">${esc(tag)}</span>` : ""}</h4>${n.head ? `<div class="nw-head">${esc(n.head)}</div>` : ""}${n.items.length ? `<ul class="nw-list">${n.items.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}</div>`;
  }).join("");
  return `<style>#pm-phone .nw-tag{font-size:11px;color:#e8c86a;font-weight:500}#pm-phone .nw-head{color:var(--muted);font-size:13px;margin-bottom:4px}#pm-phone .nw-list{margin:4px 0 0;padding-left:18px;color:var(--muted);font-size:13px}#pm-phone .nw-list li{margin:3px 0}</style>
    ${cards || `<div class="rc-s"><div class="nw-head">Nothing saved yet. Tap Check for updates (it needs to reach GitHub).</div></div>`}
    <div class="rc-s"><button data-nw="check">Check for updates</button><div class="nw-head" role="status">${esc(info || updateStatus())}</div></div>`;
}
function newsClick(d) {
  if (d.nw === "check") { info = "Checking…"; drawPhone(); updateCheck(true).then(() => { info = ""; drawPhone(); }); return; }
  drawPhone();
}
export { newsBadge, newsBody, newsClick, newsTitle };
