// Applies the 0.10 update to bnb-playmates: desire lines, headpats, Toys tab, UI polish.
// Run from the repo root:  node apply-update.mjs
// It checks every edit first and writes NOTHING unless all of them match exactly once.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = process.cwd();
const parts = path.join(root, "src", "parts");
const blob = (f) => fs.readFileSync(path.join(here, "patch", f), "utf8");

if (!fs.existsSync(path.join(parts, "21-desire.js"))) {
  console.error("Missing src/parts/21-desire.js. Copy it from this package into your repo first, then run again from the repo root.");
  process.exit(1);
}

const problems = [];
const files = new Map();   // name -> { src, crlf }
function open(name) {
  if (!files.has(name)) {
    const p = path.join(parts, name);
    if (!fs.existsSync(p)) { problems.push(name + ": file not found (run this from the repo root)"); files.set(name, { src: "", crlf: false }); }
    else { const raw = fs.readFileSync(p, "utf8"); files.set(name, { src: raw.replace(/\r\n/g, "\n"), crlf: raw.includes("\r\n") }); }
  }
  return files.get(name);
}
function count(src, s) { return s ? src.split(s).length - 1 : 0; }
function once(name, label, old, rep) {
  const f = open(name), n = count(f.src, old);
  if (n !== 1) { problems.push(`${name} [${label}]: expected 1 match, found ${n}`); return; }
  f.src = f.src.replace(old, () => rep);
}
function between(name, label, a, b, rep) {
  const f = open(name), i = f.src.indexOf(a), j = f.src.indexOf(b);
  if (i < 0 || j < 0 || j < i || count(f.src, a) !== 1 || count(f.src, b) !== 1) { problems.push(`${name} [${label}]: start/end markers not found exactly once`); return; }
  f.src = f.src.slice(0, i) + rep + f.src.slice(j);
}
function wholeLine(name, label, prefix, rep) {
  const f = open(name), i = f.src.indexOf(prefix);
  if (i < 0 || count(f.src, prefix) !== 1) { problems.push(`${name} [${label}]: line not found exactly once`); return; }
  let j = f.src.indexOf("\n", i); if (j < 0) j = f.src.length;
  f.src = f.src.slice(0, i) + rep.replace(/\n$/, "") + f.src.slice(j);
}

if (open("08-stretch-and-clock.js").src.includes("desireTick")) { console.log("Already applied (08-stretch-and-clock.js mentions desireTick). Nothing to do."); process.exit(0); }

// ── 01-settings.js ──
once("01-settings.js", "defaults", `recap: true, recapRoom: false, achNotes: true,`,
  `recap: true, recapRoom: false, achNotes: true,\n  // 0.10 desire lines\n  desireLines: true, desireEvery: 6, desireTouch: true,`);

// ── 08-stretch-and-clock.js ──
once("08-stretch-and-clock.js", "import", `import { achCheck, sceneTick } from "./18-scene-achievements.js";`,
  `import { achCheck, sceneTick } from "./18-scene-achievements.js";\nimport { desireTick } from "./21-desire.js";`);
once("08-stretch-and-clock.js", "tick", `soreTick(dtH); ballsTick(dtH); sceneTick();`, `soreTick(dtH); ballsTick(dtH); sceneTick(); desireTick();`);

// ── 09-room.js ──
once("09-room.js", "import", `import { achCheck, scene, sceneAdd, sceneTouch } from "./18-scene-achievements.js";`,
  `import { achCheck, scene, sceneAdd, sceneTouch } from "./18-scene-achievements.js";\nimport { desireTouch } from "./21-desire.js";`);
once("09-room.js", "pen reaction", `if (hasPenis(P()) && !chastity(P()).cage && Math.random() < 0.3) leakMess("cum", ["thighs"], 0.3);`,
  `if (hasPenis(P()) && !chastity(P()).cage && Math.random() < 0.3) leakMess("cum", ["thighs"], 0.3);\n    desireTouch(giver, "pen");`);

// ── 16-moods-actions.js ──
once("16-moods-actions.js", "import", `import { scene, sceneTouch } from "./18-scene-achievements.js";`,
  `import { scene, sceneTouch } from "./18-scene-achievements.js";\nimport { desireTouch } from "./21-desire.js";`);
once("16-moods-actions.js", "headpat action", `key: "aftercare", care: true, cd: 30, label: "aftercare" },`,
  `key: "aftercare", care: true, cd: 30, label: "aftercare" },\n  { id: "headpat", grp: /^Item(?:Head|Hood|Ears)$/, name: /^(?:Pet|Pat|Stroke|Caress|Brush)/, key: "act_headpat", fx: { arousal: 1 }, label: "headpats", cd: 25 },`);
once("16-moods-actions.js", "care fallthrough",
  `  const R = charOf(receiver), A = actionOf(f, R); if (!A) return "";\n  if (A.care && !careMatters(receiver)) return "";`,
  `  const R = charOf(receiver); let A = actionOf(f, R); if (!A) return "";\n  if (A.care && !careMatters(receiver)) { A = ACTIONS.find((x) => x.id === "headpat" && x.grp.test(f.grp) && x.name.test(f.name)); if (!A) return ""; }`);
once("16-moods-actions.js", "touch reaction", `note += " (effects applied)";`, `desireTouch(giver, A.id);\n    note += " (effects applied)";`);

// ── 20-overview.js ──
once("20-overview.js", "import", `import { ACH, achCount } from "./18-scene-achievements.js";`,
  `import { ACH, achCount } from "./18-scene-achievements.js";\nimport { desire } from "./21-desire.js";`);
once("20-overview.js", "milk leader", `"M0 176H62L100 150"`, `"M0 184H60L96 176"`);
once("20-overview.js", "desire row", `rows.push(leader("Mood", MOOD_NAME[moodWith(0)] || "Dirty"));`,
  `rows.push(leader("Mood", MOOD_NAME[moodWith(0)] || "Dirty"));\n  rows.push(leader("Desire", desire().name));`);

// ── 14-page.js ──
const PG = "14-page.js";
once(PG, "nav width", `#pm-nav{width:214px;flex:none;padding:0 14px 20px 28px;overflow:auto}`, `#pm-nav{width:236px;flex:none;padding:0 14px 20px 28px;overflow-x:hidden;overflow-y:auto}`);
once(PG, "nav nowrap", `cursor:pointer;width:100%;box-sizing:border-box}`, `cursor:pointer;width:100%;box-sizing:border-box;white-space:nowrap}`);
once(PG, "body padding", `#pm-body{flex:1;min-width:0;overflow:auto;padding:12px 40px 30px 16px}`, `#pm-body{flex:1;min-width:0;overflow:auto;padding:12px 40px 52px 16px}`);
once(PG, "css block", `@media (max-width:980px){.pm-ov-fig{display:none}}`, `/* thin wine-and-rose scrollbars */
#pm-nav,#pm-body{scrollbar-width:thin;scrollbar-color:var(--rose) var(--line)}
@supports not (scrollbar-color:auto){
 #pm-nav::-webkit-scrollbar,#pm-body::-webkit-scrollbar{width:8px}
 #pm-nav::-webkit-scrollbar-track,#pm-body::-webkit-scrollbar-track{background:var(--line)}
 #pm-nav::-webkit-scrollbar-thumb,#pm-body::-webkit-scrollbar-thumb{background:var(--rose);border-radius:8px}
}
/* "more below" fade, hidden once you reach the end */
#pm-wrap{--nav:236px}
#pm-wrap:after{content:"";position:absolute;left:var(--nav);right:10px;bottom:0;height:44px;background:linear-gradient(transparent,var(--bg));pointer-events:none;z-index:1;transition:opacity .15s}
#pm-wrap.end:after{opacity:0}
@media (max-width:760px){#pm-wrap:after{left:0}}
/* toy keyword lists */
.pm-kwl{margin:8px 0 4px}
.pm-kwr{display:grid;grid-template-columns:minmax(150px,38%) 1fr;gap:6px 24px;padding:9px 0;border-top:1px solid var(--line)}
.pm-kwr:first-child{border-top:0}
.pm-kww{display:flex;flex-wrap:wrap;gap:4px 6px;align-content:flex-start}
.pm-kwd{color:var(--muted);font-size:14px;line-height:1.45}
@media (max-width:760px){.pm-kwr{grid-template-columns:1fr}}
@media (max-width:980px){.pm-ov-fig{display:none}}`);
once(PG, "nav tabs", `["Rules", [["consent", "Consent"], ["giving", "Giving and toys"]]],`, `["Rules", [["consent", "Consent"], ["giving", "Giving"], ["toys", "Toys"]]],`);
once(PG, "row page", `toys: "giving" };`, `toys: "toys" };`);
once(PG, "balls help", `Shown on Giving and toys and the Overview.`, `Shown on Giving and the Overview.`);
once(PG, "room help", `(Giving and toys → Ask where to finish)`, `(Giving → Ask where to finish)`);
once(PG, "narration rows", `["actEvery", "Seconds between touching lines", "Per person and action.", "num", [5, 600]],`,
  `["actEvery", "Seconds between touching lines", "Per person and action.", "num", [5, 600]],
    ["desireLines", "Desire lines", "The longer you're wound up, locked up or kept waiting, the needier your lines get. Cumming a lot makes them oversensitive and worn out.", "bool"],
    ["desireEvery", "Desire lines every (min)", "Base gap between them. The needier you are, the more often.", "num", [1, 60]],
    ["desireTouch", "Reactions to touch", "Your body reacts to headpats, mouths, spanking and fucking more the needier you are.", "bool"],`);
wholeLine(PG, "giving + toys pages", `    case "giving": return pageHead("Giving and toys")`, blob("giving-cases.js.txt"));
between(PG, "toys section", `function toysHtml() {`, `function bnbHtml() {`, blob("toys-section.js.txt"));
once(PG, "fade calls (draw)", `box.querySelector("#pm-body").scrollTop = scroll;`, `box.querySelector("#pm-body").scrollTop = scroll; fadeCheck();`);
once(PG, "fade calls (drawBody)", `b.innerHTML = pageHtml(tab); b.scrollTop = 0; } box.querySelectorAll(`, `b.innerHTML = pageHtml(tab); b.scrollTop = 0; } fadeCheck(); box.querySelectorAll(`);
once(PG, "fade function", `function drawBody() {`, `function fadeCheck() {
  const b = box && box.querySelector("#pm-body"), w = box && box.querySelector("#pm-wrap");
  if (b && w) w.classList.toggle("end", b.scrollHeight - b.scrollTop - b.clientHeight < 8);
}
function drawBody() {`);
once(PG, "fade listener", `box.addEventListener("click", onBoxClick); box.addEventListener("change", onBoxChange);`,
  `box.addEventListener("click", onBoxClick); box.addEventListener("change", onBoxChange); box.addEventListener("scroll", fadeCheck, true);`);
if (!open(PG).src.includes("esc(")) problems.push(`${PG}: no esc() helper found, the new toys lists need it`);

if (problems.length) {
  console.error("Nothing was changed. These edits did not match your current files:\n  - " + problems.join("\n  - "));
  console.error("\nThis usually means those files were edited after this update was written. Send me the messages above and I will adjust it.");
  process.exit(1);
}
for (const [name, f] of files) fs.writeFileSync(path.join(parts, name), f.crlf ? f.src.replace(/\n/g, "\r\n") : f.src);
console.log("Updated: " + [...files.keys()].join(", "));
console.log("Next: npm run build && npm test, then commit src/ and dist/.");
