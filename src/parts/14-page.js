import { MOD, VERSION, W, clamp, warn } from "./00-core.js";
import { S, ST, freshStats, save } from "./01-settings.js";
import { P, amountSay, anaCache, anaWord, anatomy, charOf, me, nameOf, plugItem, plugged } from "./02-game-helpers.js";
import { local, send } from "./03-talking.js";
import { airTotal, bellyCap, bellyFrac, lactating, liquidTotal, milkCap, ourBellyStage, ourCups, pregProgress } from "./05-body.js";
import { myToys, toyAct, toyActs } from "./06-toys.js";
import { gapeClose, gapeLabel, holeName } from "./08-stretch-and-clock.js";
import { helloSoon, peers, setNextFinish } from "./09-room.js";
import { washBody, washHtml } from "./10-washing.js";
import { bridge, bridgeNudge, companionHere, realDispensary } from "./11-bridge.js";
import { safeword } from "./13-commands.js";
import { resetCard, statsHtml } from "./15-stats-page.js";
import { MOOD_NAME, moodWith, setMood } from "./16-moods-actions.js";
import { partnerButton, partnersHtml } from "./19-partners-page.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  THE PAGE (Preferences → Extensions → BnB Playmates)
// ════════════════════════════════════════════════════════════════════════════════════════════════
const CSS = `
#pm-page{position:fixed;left:50%;top:3%;transform:translateX(-50%);width:min(920px,96vw);max-height:94vh;overflow:auto;z-index:2147483000;
 background:#1d1620;color:#f1e4ec;border:1px solid #6b3f5e;border-radius:14px;font:14px/1.45 system-ui,sans-serif;box-shadow:0 10px 40px #000b;box-sizing:border-box}
@media (max-width:700px){#pm-page{left:0;top:0;transform:none;width:100vw;max-height:100vh;height:100vh;border-radius:0}}
#pm-page *{box-sizing:border-box}
#pm-head{display:flex;align-items:center;gap:10px;padding:14px 18px;border-bottom:1px solid #3a2836;position:sticky;top:0;background:#1d1620;z-index:2}
#pm-head h2{margin:0;flex:1;font-size:18px;color:#f6b7d8;font-weight:650;letter-spacing:.2px}
#pm-head .pm-ver{color:#a98ea0;font-size:12px}
#pm-wrap{display:flex;gap:0;min-height:420px}
#pm-nav{width:170px;flex-shrink:0;padding:10px;border-right:1px solid #3a2836;display:flex;flex-direction:column;gap:2px}
#pm-nav button{all:unset;cursor:pointer;padding:8px 12px;border-radius:8px;color:#d9c3d1;font-weight:550}
#pm-nav button:hover{background:#2a1f29}
#pm-nav button.on{background:#3b2536;color:#ffd0e6}
#pm-body{flex:1;min-width:0;padding:14px 18px 22px}
@media (max-width:700px){#pm-wrap{flex-direction:column}#pm-nav{width:auto;flex-direction:row;flex-wrap:wrap;border-right:0;border-bottom:1px solid #3a2836}}
#pm-page h3{margin:14px 0 8px;font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:#c993b4}
#pm-page h3:first-child{margin-top:0}
.pm-card{background:#251c25;border:1px solid #3a2836;border-radius:10px;padding:12px 14px;margin:0 0 10px}
.pm-row{display:flex;align-items:center;gap:12px;padding:7px 0;border-bottom:1px solid #2e232d}
.pm-row:last-child{border-bottom:0}
.pm-row .pm-l{flex:1;min-width:0}
.pm-row .pm-l b{display:block;font-weight:560;color:#f1e4ec}
.pm-row .pm-l small{display:block;color:#a98ea0;font-size:12px;margin-top:1px}
.pm-meter{height:10px;border-radius:6px;background:#140f15;overflow:hidden;border:1px solid #3a2836;margin:4px 0 2px}
.pm-meter i{display:block;height:100%;background:linear-gradient(90deg,#d66ba0,#f6b7d8)}
.pm-meter.milk i{background:linear-gradient(90deg,#d9d2c3,#fffaf0)}
.pm-meter.preg i{background:linear-gradient(90deg,#9a6bd6,#cdb7f6)}
.pm-meter.over i{background:linear-gradient(90deg,#d64b6b,#ff9aa8)}
.pm-stat{display:flex;justify-content:space-between;color:#cbb3c2;font-size:12.5px}
.pm-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}
#pm-page button.pm-b{font:inherit;cursor:pointer;border-radius:8px;border:1px solid #7a4a6b;background:#33232f;color:#f6dbe9;padding:5px 12px;min-height:30px}
#pm-page button.pm-b:hover{background:#43293c}
#pm-page button.pm-b.red{background:#5c1f2e;border-color:#b5506a;font-weight:650}
#pm-page button.pm-b.sm{font-size:12px;min-height:24px;padding:2px 8px}
#pm-page select,#pm-page input[type=number],#pm-page input[type=text]{font:inherit;background:#140f15;color:#f1e4ec;border:1px solid #5a3a50;border-radius:7px;padding:4px 8px;max-width:190px}
#pm-page input[type=number]{width:90px}
.pm-sw{position:relative;width:40px;height:22px;flex-shrink:0}
.pm-sw input{opacity:0;width:0;height:0}
.pm-sw span{position:absolute;inset:0;background:#3a2836;border-radius:22px;cursor:pointer;transition:.15s}
.pm-sw span:before{content:"";position:absolute;width:16px;height:16px;left:3px;top:3px;background:#a98ea0;border-radius:50%;transition:.15s}
.pm-sw input:checked+span{background:#b34f86}
.pm-sw input:checked+span:before{transform:translateX(18px);background:#fff}
.pm-tag{display:inline-block;font-size:11px;padding:1px 7px;border-radius:10px;background:#3b2536;color:#ffd0e6;margin:0 4px 2px 0}
.pm-ok{color:#9fe0b0}.pm-warn{color:#f2c46d}.pm-bad{color:#ff8fa3}
.pm-muted{color:#a98ea0;font-size:12.5px}
.pm-sgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:10px;margin-bottom:10px}.pm-sgrid .pm-card{margin:0}
.pm-srow{align-items:flex-start}.pm-srow .pm-l{min-width:42%}.pm-srow>span{flex:0 1 auto;max-width:56%;text-align:right;overflow-wrap:anywhere}
.pm-kw code{background:#140f15;border:1px solid #3a2836;border-radius:5px;padding:0 5px;color:#ffd9a8;font-size:12.5px}
.pm-kw li{margin:4px 0}
`;
let box = null, tab = "stats";
const TABS = [["stats", "Stats"], ["partners", "Partners"], ["status", "Status"], ["room", "Room"], ["consent", "Consent"], ["giving", "Giving"], ["belly", "Belly"], ["gape", "Ass & pussy stretch"], ["breasts", "Breasts"], ["breeding", "Breeding"], ["toys", "Toys"], ["wash", "Washing"], ["narration", "Narration"], ["bnb", "BnB link"]];
// settings rows: [key, label, help, type, options]
const ROWS = {
  consent: [
    ["on", "Playmates on", "Master switch for everything this script does.", "bool"],
    ["consentMode", "Who can use me", "Who may cum in/on you, breed you, milk you and work your toys.", "sel", [["everyone", "Everyone (not blacklisted)"], ["friends", "Friends, whitelist, owner, lovers"], ["whitelist", "Whitelist, owner, lovers"], ["owner", "Owner and lovers only"]]],
    ["allowInside", "Cum inside me", "Off: loads land on you instead.", "bool"],
    ["allowOn", "Cum on me", "Off (with inside off): nothing changes on your body.", "bool"],
    ["allowBreed", "Breeding", "Loads in your pussy can get you pregnant. Off to start.", "bool"],
    ["allowMilking", "Milking", "Allowed people can drink from you (Suck/Lick on breasts or nipples).", "bool"],
    ["allowToys", "Others can work my toys", "Allowed people (and a toy's crafter) can trigger your crafted toys.", "bool"],
    ["allowInflate", "Inflation", "Inflatable toys can pump up your belly.", "bool"],
    ["shareStats", "Share my stats", "People in the room with Playmates see your stat summary in their Room tab.", "bool"],
    ["maxLoadMl", "Biggest load I accept (mL)", "Loads other people send you are capped to this size. 1 gallon is about 3785.", "num", [10, 40000]],
    ["whitelist", "Extra whitelist", "Member numbers, comma separated (on top of the game's whitelist).", "list"],
    ["blacklist", "Blacklist", "Member numbers, comma separated. Always blocked.", "list"],
  ],
  giving: [
    ["finish", "Where I finish", "When you cum while penetrating someone. /pm out [area] overrides it once.", "sel", [["inside", "Inside"], ["outside", "Pull out (on them)"], ["random", "Random"]]],
    ["loadMl", "Load size (mL)", "Your base load. ~5 realistic, 120 porn, 1000+ hyper.", "num", [1, 20000]],
    ["pentUp", "Pent-up loads", "Loads grow the longer since your last orgasm (up to 3x, more in chastity).", "bool"],
    ["squirt", "Squirt when I cum", "If you have a pussy. Licked at the time? It goes in their face.", "bool"],
    ["squirtMl", "Squirt size (mL)", "", "num", [1, 5000]],
    ["finishAsk", "Ask where to finish", "When you're close while inside someone, chat shows buttons: inside, inside + plug them, or pull out onto their face, chest or belly.", "bool"],
    ["sealMin", "Plug stays in (min)", "How long a plug you put in someone after cumming holds it all in (their setting decides theirs).", "num", [1, 1440]],
    ["ballsOn", "Balls that refill", "Cumming empties your balls; loads are smaller until they refill. Shown on the Stats tab.", "bool"],
    ["ballsRefill", "Balls refill in (hours)", "From empty to full.", "num", [0.25, 72]],
  ],
  belly: [
    ["growBelly", "Belly grows", "Fullness and pregnancy round out your drawn belly (needs the Companion).", "bool"],
    ["bellyCap", "Belly capacity (mL)", "How much fills you to stage 4. Stretch adds to it.", "num", [200, 40000]],
    ["drainHalfLife", "Leak-out speed (min)", "Half-life of cum in an unplugged pussy/ass. Plugs and belts hold it in.", "num", [1, 1440]],
    ["digestHalfLife", "Digest speed (min)", "Half-life of what went down your throat.", "num", [5, 2880]],
    ["stretchOn", "Stretching", "Overfilling stretches you: you hold more next time.", "bool"],
    ["stretchRate", "Stretch speed", "", "sel", [["slow", "Slow"], ["normal", "Normal"], ["fast", "Fast"]]],
    ["stretchRecover", "Stretch recovery", "Shrinks back while you're under half full.", "sel", [["none", "Never (permanent)"], ["slow", "Slow"], ["normal", "Normal"]]],
    ["stretchShow", "Show stretch", "A heavily stretched belly keeps a soft curve even when empty.", "bool"],
  ],
  breasts: [
    ["growChest", "Breasts grow", "Milk, pregnancy and stretch add cup sizes to the drawn body.", "bool"],
    ["lactation", "Lactation", "", "sel", [["off", "Off"], ["pregnancy", "From pregnancy (and toys)"], ["always", "Always"]]],
    ["milkRate", "Milk per hour (mL)", "", "num", [1, 5000]],
    ["milkCap", "Breast capacity (mL)", "Overfull breasts leak (bare) and stretch.", "num", [50, 20000]],
    ["maxMilkCups", "Cups when full", "Extra cup sizes at full capacity.", "num", [0, 8]],
    ["maxStretchCups", "Max permanent stretch (cups)", "", "num", [0, 6]],
  ],
  breeding: [
    ["fertile", "Fertile", "Needs Breeding on (Consent) and a pussy.", "bool"],
    ["contraception", "Contraception", "Loads never take.", "bool"],
    ["conceiveChance", "Chance per load (%)", "", "num", [0, 100]],
    ["pregDays", "Pregnancy length (days, real time)", "", "num", [0.05, 60]],
    ["litterMax", "Most babies at once", "", "num", [1, 6]],
  ],
  narration: [
    ["narrate", "Narration", "Room: everyone sees the lines. Only me: just you. Off: silent (status still updates).", "sel", [["room", "Room"], ["local", "Only me"], ["off", "Off"]]],
    ["ambient", "Ambient lines", "Precum/leaking (chastity aware), drips, sloshing, full breasts.", "bool"],
    ["ambientEvery", "Ambient every (min)", "", "num", [2, 120]],
    ["fuckLines", "Lines while being fucked", "Short lines about your body while someone penetrates you (cage and no cage, per hole).", "bool"],
    ["fuckEvery", "Seconds between fucking lines", "", "num", [8, 600]],
    ["plugLines", "Plug lines", "Held-in lines while plugged full, and a gush when a plug comes out.", "bool"],
    ["mood", "Mood", "Sweet, Dirty or Rough lines. A scene uses whichever of you picked last, so changing it changes the narration for both of you. /pm mood sweet|dirty|rough.", "sel", [["sweet", "Sweet"], ["dirty", "Dirty"], ["rough", "Rough"]]],
    ["actLines", "Lines for touching", "Fingering, fisting, oral, breasts, spanking, belly rubs and aftercare get lines too.", "bool"],
    ["actEvery", "Seconds between touching lines", "Per person and action.", "num", [5, 600]],
    ["recap", "Scene recap", "When a scene ends you get a short summary: who did what, how much, how stretched. /pm recap.", "bool"],
    ["recapRoom", "Recap to the room", "Also narrate the recap to the room.", "bool"],
    ["sceneIdle", "A scene ends after (min)", "Minutes with nothing happening.", "num", [2, 120]],
    ["achNotes", "Achievement notes", "A note in chat when you unlock one. They're all on the Stats tab either way.", "bool"],
  ],
  bnb: [
    ["companionFeed", "Feed the BnB Companion", "Your belly stage and cups go to the Companion's drawn body (and to everyone in the room with it).", "bool"],
    ["bridgeStack", "With BnB's Dispensary too", "Max: the bigger belly wins. Add: both stack (capped at 4).", "sel", [["max", "Bigger wins"], ["add", "Add together"]]],
  ],
};
ROWS.gape = [
  ["gapeOn", "Hole stretching", "Toys in your ass or pussy open it to their size, use trains it, and it recovers over time.", "bool"],
  ["gapeTrain", "Training speed", "How fast being stretched becomes your new usual size.", "sel", [["slow", "Slow"], ["normal", "Normal"], ["fast", "Fast"]]],
  ["gapeRecover", "Long-term recovery", "How fast your trained size shrinks once nothing has been in it for 6 hours.", "sel", [["none", "Never (permanent)"], ["slow", "Slow (1/4 size a day)"], ["normal", "Normal (3/4 size a day)"], ["fast", "Fast (2 sizes a day)"]]],
  ["gapeOpenSpeed", "Opening speed (sizes/hour)", "How fast a toy opens you up to its size.", "num", [0.5, 60]],
  ["gapeCloseSpeed", "Closing speed (sizes/hour)", "How fast the open hole tightens back to your trained size after a toy comes out.", "num", [0.1, 30]],
  ["gapeHurt", "Too-big toys hurt", "Oversized toys give aching lines and lower arousal instead of raising it.", "bool"],
  ["cockSize", "Cock / strap-on size (1-10)", "Size used when someone penetrates you.", "num", [1, 10]],
  ["soreOn", "Soreness", "Rough use, fisting, big toys and spanking make you sore for a while: different lines, less pleasure (unless the mood is Rough).", "bool"],
  ["soreRecover", "Soreness heals", "Aftercare from someone (petting, hugs, kisses after a scene) heals it three times faster for half an hour.", "sel", [["slow", "Slowly"], ["normal", "Normally"], ["fast", "Quickly"]]],
  ["gapeFeed", "Feed BnB's drawn ass", "Passes your trained ass size to the Companion's ass-growth slot (it may not be drawn yet).", "bool"],
];
ROWS.wash = [
  ["allowWash", "Others can wash me", "Allowed people can wash or rinse you with /pm wash <you> or the Room tab.", "bool"],
  ["washInk", "Wash off body writing", "Also remove BnB's body writing (\"BREEDER\" and so on). A full wash only; a rinse never does.", "bool"],
  ["washMesses", "Wash the Companion's drawn messes", "The goo the Companion draws on you comes off too.", "bool"],
  ["washBnb", "Use BnB's own wash", "Runs the Companion's own wash on your screen only, so the drawn goo comes off right away. Off: its saved list is emptied and the goo leaves on your next reload.", "bool"],
];
ROWS.body = [
  ["anatomy", "Body type", "Auto reads your game body and crafted items (\"futa\", \"real cock\"...). Pick one to decide it yourself; Both = futa (cums and squirts).", "sel", [["auto", "Auto"], ["pussy", "Pussy"], ["cock", "Cock"], ["both", "Both (futa)"]]],
  ["breasts", "Breasts", "Auto: flat-chested bodies have none (no milk card, no cup growth lines).", "sel", [["auto", "Auto"], ["yes", "Yes"], ["no", "No (flat)"]]],
];
ROWS.toys = [
  ["autoEvery", "Auto toys every (min)", "How often a toy with auto / random / possessed / timer acts on its own (power makes it faster).", "num", [0.5, 120]],
];
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
function rowHtml([k, label, help, type, opt]) {
  let ctl = "";
  if (type === "bool") ctl = `<label class="pm-sw"><input type="checkbox" data-k="${k}" ${S[k] ? "checked" : ""}><span></span></label>`;
  else if (type === "sel") ctl = `<select data-k="${k}">${opt.map(([v, l]) => `<option value="${v}" ${S[k] === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
  else if (type === "num") ctl = `<input type="number" data-k="${k}" data-num="1" min="${opt[0]}" max="${opt[1]}" step="any" value="${esc(S[k])}">`;
  else if (type === "list") ctl = `<input type="text" data-k="${k}" data-list="1" placeholder="12345, 67890" value="${esc((S[k] || []).join(", "))}">`;
  return `<div class="pm-row"><div class="pm-l"><b>${esc(label)}</b>${help ? `<small>${esc(help)}</small>` : ""}</div>${ctl}</div>`;
}
const meter = (frac, cls) => `<div class="pm-meter ${cls || ""}"><i style="width:${Math.round(clamp(frac, 0, 1) * 100)}%"></i></div>`;
function statusHtml() {
  const f = bellyFrac(), b = ST.belly, mc = milkCap();
  const toys = myToys();
  return `<div class="pm-grid">
    <div class="pm-card"><h3>Belly</h3>${meter(f, f > 1 ? "over" : "")}
      <div class="pm-stat"><span>${amountSay(liquidTotal() + airTotal())} / ${amountSay(bellyCap())}</span><span>${Math.round(f * 100)}% · stage ${ourBellyStage()}</span></div>
      <div class="pm-muted" style="margin-top:6px">Pussy ${amountSay(b.vulva.ml)} · Ass ${amountSay(b.butt.ml)} · Stomach ${amountSay(b.stomach.ml)}${airTotal() ? " · Toys " + amountSay(airTotal()) : ""}</div>
      <div class="pm-muted">Stretched +${amountSay(ST.stretch)}${plugged(P(), "vulva") || plugged(P(), "butt") ? " · <span class='pm-ok'>plugged</span>" : ""}</div></div>
    <div class="pm-card"><h3>Breasts</h3>${meter(ST.breast.milk / mc, "milk")}
      <div class="pm-stat"><span>${amountSay(ST.breast.milk)} / ${amountSay(mc)}</span><span>+${ourCups()} cups</span></div>
      <div class="pm-muted" style="margin-top:6px">${lactating() ? "<span class='pm-ok'>Lactating</span>" : "Not lactating"} · stretch +${ST.breast.stretchCups.toFixed(1)} cups</div></div>
    <div class="pm-card"><h3>Womb</h3>${ST.preg ? meter(pregProgress(), "preg") + `<div class="pm-stat"><span>By ${esc(ST.preg.sireName)}</span><span>${Math.round(pregProgress() * 100)}% · due ${new Date(ST.preg.due).toLocaleString()}</span></div>` : `<div class="pm-muted">${S.allowBreed && S.fertile && !S.contraception ? "Fertile, not pregnant" : "Not breedable (see Consent / Breeding)"}</div>`}</div>
  </div>
  <div class="pm-card"><h3>Your crafted toys</h3>${toys.length ? toys.map((t) => `<div class="pm-row"><div class="pm-l"><b>${esc(t.label)}</b><small>${esc(t.group)} · ${Object.keys(t.a).map((k) => `<span class="pm-tag">${k}</span>`).join("")}</small></div>${toyActs(t).map((a) => `<button class="pm-b sm" data-toy="${esc(t.key)}" data-act="${a}">${a}</button>`).join(" ")}</div>`).join("") : `<div class="pm-muted">None. Craft an item with the keywords in the Toys tab and wear it.</div>`}</div>
  <div class="pm-card"><h3>Stats</h3><div class="pm-muted">Everything is on the <b>Stats</b> tab. Quick view: loads in you ${ST.stats.loadsIn} (${amountSay(ST.stats.mlTaken)}) · on you ${ST.stats.loadsOn} · given ${ST.stats.loadsGiven} · squirts ${ST.stats.squirts} · bred ${ST.stats.bred} · births ${ST.stats.births} · overfills ${ST.stats.overfills} · milked ${amountSay(ST.stats.milked)}</div></div>
  <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="pm-b red" data-do="safeword">Safeword: empty me</button><button class="pm-b" data-do="wash">Wash off stains</button><button class="pm-b" data-do="resetStretch">Reset stretch</button><button class="pm-b" data-do="resetStats">Reset stats</button><button class="pm-b" data-do="pullout">Pull out next time</button></div>`;
}
function roomHtml() {
  const list = [...peers.entries()].filter(([mn]) => charOf(mn));
  if (!list.length) return `<div class="pm-card pm-muted">Nobody else in this room is running BnB Playmates (or they haven't said hello yet).</div>`;
  return list.map(([mn, p]) => `<div class="pm-card"><div class="pm-row"><div class="pm-l"><b>${esc(nameOf(mn))} <span class="pm-muted">#${mn}</span></b><small>belly stage ${p.stage | 0} · +${p.cups | 0} cups${p.preg ? " · pregnant" : ""} · mood ${esc(MOOD_NAME[p.mood] || "Dirty")} (scene: ${esc(MOOD_NAME[moodWith(mn)])}) · v${esc(p.ver)}</small></div>
    <button class="pm-b sm" data-out="${mn}">Pull out on them next</button> <button class="pm-b sm" data-wash="${mn}">Wash them</button></div>
    <div class="pm-muted">${(() => { const C = charOf(mn); return C ? "Body: " + esc(anaWord(anatomy(C))) : ""; })()}${p.sum ? "<br>" + esc(p.sum) : ""}</div>
    ${(p.toys || []).map((t) => `<div class="pm-row"><div class="pm-l"><b>${esc(t.label)}</b><small>${esc(t.key)}</small></div>${(t.acts || []).map((a) => `<button class="pm-b sm" data-rtoy="${mn}" data-key="${esc(t.key)}" data-act="${esc(a)}">${esc(a)}</button>`).join(" ")}</div>`).join("") || `<div class="pm-muted">No toys.</div>`}</div>`).join("");
}
function toysHtml() {
  return `<div class="pm-card pm-kw"><h3>Crafting toys</h3><p class="pm-muted">Craft any item (plug, dildo, vibrator, nipple clamps, gag...) and put these words in its <b>name or description</b>. Wear it (or have it put on you) and the script finds it. You get a note in chat when it does, and <code>/pm debug</code> shows how every crafted item was read.</p><p class="pm-muted">Amounts are small next to your belly capacity (2 L by default): <code>100ml</code> is a few percent, so no belly shows until it adds up. Use bigger amounts like <code>500ml</code>, or lower Belly capacity on the Belly tab. The belly and breasts are only drawn if BnB's Companion is installed.</p><ul>
    <li><code>inflatable</code> / <code>expanding</code> / <code>swells</code>: pumps your belly up (deflate too). <code>up to 3 L</code> sets the max.</li>
    <li><code>squirting</code> / <code>injects</code> / <code>floods</code> + a liquid (<code>cum</code>, <code>milk</code>, <code>slime</code>, <code>honey</code>, <code>water</code>): squirts it inside you. <code>500ml</code> sets how much each time. In the nipple/breast slot it fills your breasts.</li>
    <li><code>breeding</code> / <code>potent</code>: its cum can get you pregnant (sire: the crafter).</li>
    <li><code>vibrating</code> / <code>buzzing</code>: arousal. <code>thrusting</code> / <code>moving</code> / <code>squirming</code>: more arousal.</li>
    <li><code>milker</code> / <code>breast pump</code> / <code>suction</code>: milks you. <code>lactation</code> / <code>let-down</code>: makes you lactate while worn.</li>
    <li><code>auto</code> / <code>random</code> / <code>possessed</code> / <code>timer</code>: it acts on its own every few minutes.</li>
    <li><code>leaky</code> / <code>dripping</code> / <code>oozing</code>: it leaks its liquid on its own every few minutes (words like "stops leaking" are ignored).</li>
    <li><code>forced orgasm</code> / <code>makes you cum</code>: its climax action pushes you over the edge (never random).</li>
    <li><code>gentle</code> / <code>strong</code> / <code>brutal</code>: power.</li></ul>
    <h3>Plugs, cages and belts</h3><p class="pm-muted">Anything worn in the butt or pussy slot plugs that hole: cum stays in, you get "held in" lines, and pulling it out lets most of it gush out. Put <code>hollow</code>, <code>tunnel</code>, <code>leaky</code> or <code>draining</code> in the craft to make it NOT seal. A crafted item with <code>cock cage</code> or <code>chastity cage</code> counts as a cage, and <code>chastity belt</code> counts as a belt. Hyphens and underscores count as spaces. If a craft does nothing, type <code>/pm debug</code> to see exactly how it was read. BnB's Dispensary owns the words <code>horny</code>, <code>hungry</code> and its seed/breeding gear, so those aren't read here.</p><h3>Sizes and stretching</h3><p class="pm-muted">Whatever is worn in the butt or pussy slot has a size from 1 to 10: plugs about 3, beads and eggs about 2, dildos about 5, pump-ups grow with their inflation. Put <code>tiny</code> / <code>small</code>, <code>big</code> / <code>thick</code>, <code>huge</code> or <code>monster</code> in the craft to move it, or <code>size 8</code> to set it exactly. <code>trainer</code> / <code>stretcher</code> / <code>gaper</code> trains you twice as fast; <code>cruel</code> hurts and trains faster. See the Ass &amp; pussy stretch tab.</p>
    <h3>Strap-ons and dildos that cum</h3><p class="pm-muted">A crafted strap-on or dildo used with the game's <b>Penetrate</b> action, with <code>cum</code> / <code>ejaculating</code> / <code>squirting</code> / <code>breeding</code> in its craft and an amount (e.g. <code>750ml</code>), fills them when the wearer cums. <code>/pm toy &lt;who&gt; &lt;action&gt;</code> works others' toys (if they allow you).</p></div>`;
}
function bnbHtml() {
  const comp = companionHere(), disp = realDispensary(), mah = !!W.__MAH_LOADED__;
  return `<div class="pm-card"><h3>What's loaded</h3>
    <div class="pm-row"><div class="pm-l"><b>Farmhand Companion</b><small>Draws the belly, breasts and messes for you and everyone with it.</small></div>${comp ? "<span class='pm-ok'>found</span>" : "<span class='pm-warn'>not found</span>"}</div>
    <div class="pm-row"><div class="pm-l"><b>Farmhand's Dispensary</b><small>Optional. Its seed, growth and pregnancy merge with ours.</small></div>${disp ? "<span class='pm-ok'>found v" + esc(bridge.real.version || "?") + "</span>" : "<span class='pm-muted'>not installed (stand-in used)</span>"}</div>
    <div class="pm-row"><div class="pm-l"><b>Bridge</b><small>Belly stage we hand the Companion / extra cups.</small></div><span>${(W.FarmhandDispensary && W.FarmhandDispensary.seedBelly) ? W.FarmhandDispensary.seedBelly() : "-"} / +${(W.FarmhandDispensary && W.FarmhandDispensary.grow) ? (W.FarmhandDispensary.grow().cup | 0) : "-"}</span></div>
    ${mah ? `<div class="pm-row"><div class="pm-l"><b class="pm-warn">BC Master Addon is also running</b><small>Turn off its "Feed the Farmhand Companion" (Body Proportions) so the two don't fight over the drawn body.</small></div></div>` : ""}
    <p class="pm-muted">Drawn body not changing? In the Companion: Preferences → Extensions → Farmhand Companion → switch the drawn body on, and pick "belly: auto". Messes need its "Farm can mark my body" toggle.</p></div>`;
}
function gapeHtml() {
  const card = (h) => { const g = ST.gape[h]; return `<div class="pm-card"><h3>${holeName(h)}</h3>${meter(g.open / 10, g.open > g.trained + 0.5 ? "over" : "")}<div class="pm-stat"><span>Open now ${g.open.toFixed(1)} / 10 (${gapeLabel(g.open)})</span><span>Trained ${g.trained.toFixed(1)} (${gapeLabel(g.trained)})</span></div><div class="pm-muted" style="margin-top:6px">${plugItem(P(), h) ? "Something is in it right now." : "Empty."}</div></div>`; };
  return `<div class="pm-grid">${card("butt")}${card("vulva")}</div><div style="display:flex;gap:8px;flex-wrap:wrap;margin:0 0 10px"><button class="pm-b" data-do="gapeClose">Close up (back to trained)</button><button class="pm-b" data-do="gapeReset">Reset training</button></div><p class="pm-muted">Open is how wide you are right now; it follows whatever is in you and tightens back on its own once it is out. Trained is your usual size: use pushes it up slowly, and it only comes back down after hours with nothing in you (set the speed below). Also: <code>/pm ass</code>, <code>/pm ass close</code>, <code>/pm ass reset</code>.</p>`;
}
function draw() {
  if (!box) return;
  const body = tab === "stats" ? statsHtml() : tab === "partners" ? partnersHtml() : tab === "status" ? statusHtml() : tab === "room" ? roomHtml() : tab === "toys" ? toysHtml() + `<div class="pm-card">${ROWS.consent.filter((r) => /Toys|Inflate/.test(r[0])).map(rowHtml).join("") + ROWS.toys.map(rowHtml).join("")}</div>`
    : (tab === "bnb" ? bnbHtml() : tab === "gape" ? gapeHtml() : tab === "wash" ? washHtml() : "") + `<div class="pm-card">${(ROWS[tab] || []).map(rowHtml).join("")}</div>`;
  const scroll = box.querySelector("#pm-body") ? box.querySelector("#pm-body").scrollTop : 0;
  box.innerHTML = `<div id="pm-head"><h2>💦 BnB Playmates</h2><span class="pm-ver">v${VERSION}</span><button class="pm-b" data-do="close">Close</button></div>
    <div id="pm-wrap"><div id="pm-nav">${TABS.map(([id, l]) => `<button data-tab="${id}" class="${tab === id ? "on" : ""}">${l}</button>`).join("")}</div><div id="pm-body">${body}</div></div>`;
  box.querySelector("#pm-body").scrollTop = scroll;
}
function onBoxClick(e) {
  const el = e.target.closest("button"); if (!el) return;
  if (el.dataset.tab) { tab = el.dataset.tab; draw(); return; }
  if (el.dataset.toy) { const t = myToys().find((x) => x.key === el.dataset.toy); if (t) toyAct(t, el.dataset.act, me()); draw(); return; }
  if (el.dataset.rtoy) { send("toy", { key: el.dataset.key, act: el.dataset.act }, Number(el.dataset.rtoy)); return; }
  if (el.dataset.wash) { send("wash", { mode: "wash" }, Number(el.dataset.wash)); local("Washing " + nameOf(Number(el.dataset.wash)) + "..."); return; }
  if (el.dataset.reset) { if (W.confirm && !W.confirm("Reset these stats?")) return; resetCard(el.dataset.reset); save(); draw(); return; }
  if (el.dataset.pwl || el.dataset.pbl || el.dataset.pforget) { if (partnerButton(el)) { anaCache.clear(); draw(); } return; }
  if (el.dataset.mood) { setMood(el.dataset.mood); draw(); return; }
  if (el.dataset.out) { setNextFinish({ mode: "on", area: null }); local("Next time you finish, you'll pull out."); return; }
  switch (el.dataset.do) {
    case "close": closePage(true); break;
    case "safeword": safeword(); break;
    case "resetStretch": ST.stretch = 0; ST.breast.stretchCups = 0; save(); bridgeNudge(); draw(); break;
    case "gapeClose": gapeClose(false); bridgeNudge(); draw(); break;
    case "gapeReset": gapeClose(true); bridgeNudge(); draw(); break;
    case "wash": washBody("wash", me()); draw(); break;
    case "rinse": washBody("rinse", me()); draw(); break;
    case "resetStats": ST.stats = freshStats(); ST.partners = {}; ST.log = []; ST.met = []; ST.ach = {}; ST.recaps = []; ST.lastRecap = null; save(); draw(); break;
    case "pullout": setNextFinish({ mode: "on", area: null }); local("Next time you finish, you'll pull out."); break;
  }
}
function onBoxChange(e) {
  const el = e.target, k = el.dataset && el.dataset.k; if (!k) return;
  if (k === "mood") { setMood(el.value); draw(); return; }
  if (el.type === "checkbox") S[k] = el.checked;
  else if (el.dataset.num) { const r = Object.values(ROWS).flat().find((x) => x[0] === k), o = r ? r[4] : [0, 1e9]; S[k] = clamp(Number(el.value) || 0, o[0], o[1]); }
  else if (el.dataset.list) S[k] = String(el.value).split(/[\s,;]+/).map(Number).filter((n) => n > 0).slice(0, 200);
  else S[k] = el.value;
  anaCache.clear();
  save(); bridgeNudge(); helloSoon();
  if (el.type !== "number" && el.type !== "text") draw();
}
function openBox() {
  if (box) { draw(); return; }
  if (!document.getElementById("pm-style")) { const s = document.createElement("style"); s.id = "pm-style"; s.textContent = CSS; document.head.appendChild(s); }
  box = document.createElement("div"); box.id = "pm-page";
  box.addEventListener("click", onBoxClick); box.addEventListener("change", onBoxChange);
  box.addEventListener("keydown", (e) => e.stopPropagation());   // typing in fields mustn't reach the game
  document.body.appendChild(box); draw();
}
function closePage(viaButton) {
  if (box) { box.remove(); box = null; }
  if (viaButton && W.CurrentScreen === "Preference" && typeof W.PreferenceSubscreenExtensionsClear === "function") { try { W.PreferenceSubscreenExtensionsClear(); } catch (e) { /* fine */ } }
}
function refreshPage() { if (box) { const a = document.activeElement; if (a && box.contains(a) && /^(SELECT|INPUT)$/.test(a.tagName)) return; draw(); } }
function openPage() {
  try { if (typeof W.PreferenceSubscreenExtensionsOpen === "function") { W.PreferenceSubscreenExtensionsOpen(MOD); return; } } catch (e) { /* below */ }
  openBox();
}
function registerPage() {
  if (typeof W.PreferenceRegisterExtensionSetting !== "function") { warn("no Extensions menu in this game version; use /pm page"); return; }
  try {
    W.PreferenceRegisterExtensionSetting({ Identifier: MOD, ButtonText: "BnB Playmates",
      load: () => openBox(), run: () => {}, click: () => {}, exit: () => { closePage(false); return true; }, unload: () => closePage(false) });
  } catch (e) { warn("Extensions page:", e); }
}

export { CSS, box, tab, TABS, ROWS, esc, rowHtml, meter, statusHtml, roomHtml, toysHtml, bnbHtml, gapeHtml, draw, onBoxClick, onBoxChange, openBox, closePage, refreshPage, openPage, registerPage };
