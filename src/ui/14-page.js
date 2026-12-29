import { MOD, VERSION, W, clamp, warn } from "../core/00-core.js";
import { S, ST, freshStats, keyBlocks, keySettingLocked, save } from "../core/01-settings.js";
import { P, amountSay, anaCache, anaWord, anatomy, charOf, hasVagina, inRoom, me, nameOf, nameOfC, plugItem, plugged, room } from "../game/02-game-helpers.js";
import { ERRS, TRACE, hookState, local, send, traceFmt } from "../interaction/03-talking.js";
import { bellyCap, milkCap } from "../physical/05-body.js";
import { jarState, myToys, toyAct, toyActs } from "../physical/06-toys.js";
import { gapeClose, gapeLabel, holeName } from "../physical/08-stretch-and-clock.js";
import { helloSoon, peers, setNextFinish } from "../physical/09-room.js";
import { washBody, washHtml } from "../physical/10-washing.js";
import { bridge, bridgeNudge, companionHere, realDispensary } from "../game/11-bridge.js";
import { boundText, bridgeText, debugText, safeword, statusText } from "./13-commands.js";
import { resetCard, statsHtml } from "./15-stats-page.js";
import { MOODS, MOOD_NAME, moodWith, setMood } from "../advanced/16-moods-actions.js";
import { finishPick } from "../advanced/17-sore-balls-finish.js";
import { safetyClick, safetyDue, safetyLine } from "../management/35-safety.js";
import { backupDownload, backupPick } from "../management/36-backup.js";
import { RC_WHO, openRemote, rcDo, remoteLocked, remotePageExtras } from "../communication/22-remote.js";
import { openPhone } from "../communication/23-phone.js";
import { milkerSvg } from "./28-milker-art.js";
import { itemDo, itemsHtml } from "../game/29-items.js";
import { achHtml, consentOpts, overviewHtml } from "../advanced/20-overview.js";
import { partnerButton, partnersHtml } from "./19-partners-page.js";

// ════════════════════════════════════════════════════════════════════════════════════════════════
//  THE PAGE (Preferences → Extensions → BnB Playmates)
// ════════════════════════════════════════════════════════════════════════════════════════════════
const CSS = `
#pm-page{--bg:#1d0e15;--ink:#f7e9ec;--text:#ead3d8;--muted:#d9bcc3;--dim:#a98893;--soft:#c9a7b1;--line:#3d1d29;--line2:#4a2430;--dot:#6a3a47;
 --pink:#f2b5c4;--rose:#c8566f;--wine:#7d1f3a;--gold:#e8c86a;--sel:#2e1520;--red:#b44a5f;--redink:#ffc2c2;
 position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(1420px,90vw);height:min(900px,91vh);z-index:2147483000;
 background:var(--bg);color:var(--ink);border-radius:22px;overflow:hidden;display:flex;flex-direction:column;box-sizing:border-box;
 font:15px/1.45 'Hanken Grotesk',system-ui,sans-serif;box-shadow:0 18px 60px #000c;font-variant-numeric:tabular-nums}
#pm-page *{box-sizing:border-box}
#pm-page .pm-grain{position:absolute;inset:0;width:100%;height:100%;opacity:.09;mix-blend-mode:screen;pointer-events:none}
#pm-page .pm-dash{position:absolute;inset:8px;border:1px dashed #5a2f3b;border-radius:16px;pointer-events:none}
#pm-page .h,#pm-page .pm-hl,#pm-head h2{font-family:'Bricolage Grotesque','Hanken Grotesk',system-ui,sans-serif;font-weight:700;letter-spacing:-.02em;color:#fff}
#pm-head{position:relative;min-height:72px;flex:none;display:flex;align-items:center;gap:18px;padding:0 26px;border-bottom:1px solid var(--line);background:#190f14}
#pm-head h2{margin:0;font-size:22px}
#pm-head .pm-brand{display:flex;align-items:center;gap:9px;white-space:nowrap}
#pm-head .pm-ver{font-size:13px;color:var(--dim)}
#pm-head .pm-current-mood{font-size:10px;font-weight:600;color:#ff91a5;background:#3a1926;border:1px solid #633045;border-radius:999px;padding:3px 7px;white-space:nowrap}
#pm-head .pm-find-wrap{position:relative;width:min(280px,24vw);flex:none}
#pm-find{display:block;width:100%;height:36px;background:#21151b;border:1px solid var(--line2);border-radius:10px;padding:7px 12px;color:var(--ink);font:inherit;font-size:13px;outline:none}
#pm-find::placeholder{color:var(--dim)}#pm-find:focus{border-color:var(--rose);box-shadow:0 0 0 3px #e13b5c1f}
#pm-find-pop{position:absolute;z-index:5;left:0;right:0;top:calc(100% + 8px);max-height:min(420px,60vh);overflow:auto;padding:7px;background:#21151b;border:1px solid var(--line2);border-radius:12px;box-shadow:0 12px 32px #000b}
#pm-find-pop:empty{display:none}
.pm-search-hit{width:100%;display:flex;align-items:center;gap:10px;padding:9px 10px;border:0;border-radius:8px;background:transparent;color:var(--text);font:inherit;text-align:left;cursor:pointer}
.pm-search-hit:hover,.pm-search-hit:focus-visible{background:#38202b;color:#fff;outline:1px solid var(--rose)}
.pm-search-hit span{flex:1;min-width:0}.pm-search-hit small{display:block;color:var(--muted);font-size:11px}
.pm-search-empty{padding:10px;color:var(--muted);font-size:12px}
#pm-head .pm-sp{flex:1}
.pm-mood{display:flex;align-items:center;gap:14px;font-size:14px;color:var(--muted)}
.pm-slider{position:relative;width:210px;height:38px}
.pm-slider .tr{position:absolute;left:6px;right:6px;top:9px;height:3px;border-radius:2px;background:linear-gradient(90deg,var(--pink),var(--rose) 55%,var(--wine))}
.pm-slider button{all:unset;position:absolute;top:0;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:4px;font-size:12px;color:var(--soft)}
.pm-slider button i{display:block;width:11px;height:11px;border-radius:50%;margin-top:5px}
.pm-slider button.on{color:#fff;font-weight:600}
.pm-slider button.on i{width:15px;height:15px;margin-top:3px;background:var(--bg)!important;border:3px solid #fff}
.pm-slider button:focus-visible{outline:2px solid var(--gold);outline-offset:2px;border-radius:4px}
#pm-page button.pm-safe{all:unset;cursor:pointer;display:flex;align-items:center;gap:8px;color:var(--redink);border:1.5px solid var(--red);border-radius:999px;padding:8px 18px 8px 14px;font-weight:600;font-size:14px}
#pm-page button.pm-safe:hover{background:#3a121c}
#pm-page button.pm-close{all:unset;cursor:pointer;color:var(--text);font-weight:500;font-size:14px;padding:9px 4px}
#pm-page button.pm-close:hover{color:#fff}
#pm-wrap{position:relative;flex:1;display:flex;min-height:0}
#pm-nav{width:228px;flex:none;padding:18px 12px 22px;overflow-x:hidden;overflow-y:auto;border-right:1px solid var(--line);background:#180f14}
#pm-nav .nh{font-size:10px;letter-spacing:.13em;text-transform:uppercase;color:var(--dim);margin:18px 9px 7px;font-weight:700}
#pm-nav .pm-nav-group:first-child .nh{margin-top:0}
#pm-nav button{all:unset;display:flex;align-items:center;gap:11px;position:relative;padding:9px 11px;font-size:13px;color:var(--text);border-radius:8px;cursor:pointer;width:100%;box-sizing:border-box;white-space:nowrap}
#pm-nav button:hover{background:#261a20;color:#fff}
#pm-nav button.on{color:#fff;font-weight:600;background:#3a1926}
#pm-nav button.on:before{content:"";position:absolute;left:0;top:7px;bottom:7px;width:3px;background:#e13b5c;border-radius:2px}
#pm-nav .pm-nav-icon{width:18px;flex:none;text-align:center;color:#c39aa7;font-size:15px}
#pm-nav button.on .pm-nav-icon{color:#ff7189}
#pm-nav button.pm-nav-toggle{justify-content:space-between;margin:18px 9px 7px;padding:0;width:calc(100% - 18px);font-size:10px;letter-spacing:.13em;text-transform:uppercase;color:var(--dim);font-weight:700}
#pm-nav .pm-nav-toggle .pm-nav-icon{flex:initial}
#pm-body{flex:1;min-width:0;overflow:auto;padding:20px 24px 36px}
#pm-page code{background:#2a1019;border:1px solid var(--line2);border-radius:5px;padding:0 5px;color:#ffd9a8;font-size:13px}
/* sections */
.pm-card{border-top:1px solid var(--line);padding:16px 0 8px;margin:0}
.pm-card:first-child{border-top:0;padding-top:4px}
#pm-page h3{display:flex;align-items:center;gap:8px;margin:0 0 6px;font:700 19px/1.2 'Bricolage Grotesque','Hanken Grotesk',system-ui,sans-serif;letter-spacing:-.01em;color:#fff}
.pm-grid,.pm-sgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:0 40px;margin-bottom:6px}
.pm-sgrid .pm-card:first-child,.pm-grid .pm-card:first-child{padding-top:16px;border-top:1px solid var(--line)}
.pm-sgrid>.pm-card:nth-child(-n+2),.pm-grid>.pm-card:nth-child(-n+2){border-top:0;padding-top:4px}
.pm-pagehead{margin:0 0 14px}
.pm-pagehead .pm-hl{font-size:30px;line-height:1.1}
/* settings rows */
.pm-row{display:flex;align-items:center;gap:16px;padding:10px 0;border-top:1px solid var(--line)}
.pm-card>.pm-row:first-of-type,.pm-card>h3+.pm-row{border-top:0}
.pm-row .pm-l{flex:1;min-width:0}
.pm-row .pm-l b{display:block;font-weight:600;color:#fff}
.pm-row .pm-l small{display:block;color:var(--muted);font-size:13px;margin-top:2px;line-height:1.4}
/* stat rows with a dotted leader */
.pm-srow{padding:6px 0}
.pm-srow .pm-sl{display:flex;align-items:baseline;gap:8px}
.pm-srow .pm-sl>b{font-weight:500;color:var(--text)}
.pm-srow .pm-sl u{flex:1;min-width:16px;border-bottom:1px dotted var(--dot);text-decoration:none;transform:translateY(-3px)}
.pm-srow .pm-sl>span{font-weight:600;color:#fff;text-align:right;max-width:62%;overflow-wrap:anywhere}
.pm-srow small{display:block;color:var(--dim);font-size:12.5px;margin-top:1px;line-height:1.35}
.pm-lead{display:flex;align-items:baseline;gap:8px;font-size:15px;padding:7px 0}
.pm-lead u{flex:1;border-bottom:1px dotted var(--dot);text-decoration:none;transform:translateY(-3px)}
.pm-lead b{font-weight:600;color:#fff}
/* controls */
#pm-page button.pm-b{font:inherit;font-size:14px;cursor:pointer;border-radius:999px;border:1.5px solid var(--dot);background:transparent;color:var(--text);padding:6px 16px;min-height:32px}
#pm-page button.pm-b:hover{border-color:var(--pink);color:#fff}
#pm-page button.pm-b.red{border-color:var(--red);color:var(--redink);font-weight:600}
#pm-page button.pm-b.sm{font-size:12.5px;min-height:26px;padding:2px 12px}
#pm-page button.pm-b.on{background:var(--sel);border-color:var(--pink);color:#fff}
#pm-page button:disabled{opacity:.4;cursor:default}
#pm-page input[type=number],#pm-page input[type=text]:not(#pm-find),#pm-page select{font:inherit;font-size:14px;background:transparent;color:#fff;border:0;border-bottom:1.5px solid var(--dot);border-radius:0;padding:4px 2px;max-width:200px;outline:none}
#pm-page input[type=number]{width:90px;text-align:right}
#pm-page input:focus,#pm-page select:focus{border-bottom-color:var(--gold)}
#pm-page select option{background:var(--bg)}
.pm-sw{position:relative;width:42px;height:24px;flex-shrink:0}
.pm-sw input{position:absolute;opacity:0;width:100%;height:100%;margin:0;cursor:pointer;z-index:1}
.pm-sw span{position:absolute;inset:0;border:1.5px solid var(--dot);border-radius:24px;transition:.15s}
.pm-sw span:before{content:"";position:absolute;width:14px;height:14px;left:4px;top:3.5px;background:var(--dot);border-radius:50%;transition:.15s}
.pm-sw input:checked+span{border-color:var(--pink);background:var(--sel)}
.pm-sw input:checked+span:before{transform:translateX(17px);background:var(--pink)}
.pm-sw input:focus-visible+span{outline:2px solid var(--gold);outline-offset:2px}
.pm-seg{display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end;max-width:56%}
.pm-seg label{position:relative;cursor:pointer}
.pm-seg input{position:absolute;opacity:0;inset:0;margin:0;cursor:pointer}
.pm-seg span{display:block;padding:4px 12px;border:1.5px solid var(--line2);border-radius:999px;font-size:13px;color:var(--muted);white-space:nowrap}
.pm-seg input:checked+span{border-color:var(--pink);background:var(--sel);color:#fff;font-weight:600}
.pm-seg input:focus-visible+span{outline:2px solid var(--gold);outline-offset:2px}
.pm-opts{margin-top:4px}
.pm-opt{display:flex;gap:12px;align-items:flex-start;padding:10px 0;border-top:1px solid var(--line);font-size:14px;line-height:1.45;color:var(--muted);cursor:pointer;position:relative}
.pm-opt input{position:absolute;opacity:0;width:14px;height:14px;margin:3px 0 0}
.pm-opt i{width:14px;height:14px;border-radius:50%;border:2px solid #8a5260;flex:none;margin-top:3px;box-sizing:border-box}
.pm-opt.sel i{border-color:var(--pink);background:radial-gradient(var(--pink) 45%,transparent 50%)}
.pm-opt.sel{color:#fff}.pm-opt b{color:#fff;font-weight:600}
.pm-opt input:focus-visible~i{outline:2px solid var(--gold);outline-offset:2px}
/* meters: a tape-measure bar */
.pm-meter{height:10px;border-radius:2px;background:#2a1019;position:relative;overflow:hidden;margin:6px 0 4px}
.pm-meter i{display:block;height:100%;background:var(--pink);border-radius:2px}
.pm-meter:after{content:"";position:absolute;left:0;right:0;top:5px;height:5px;background:repeating-linear-gradient(90deg,transparent 0 9px,var(--bg) 9px 10px);opacity:.55}
.pm-meter.gold i{background:var(--gold)}
.pm-meter.milk i{background:#f4ead8}
.pm-meter.preg i{background:#cdb7f6}
.pm-meter.over i{background:#ff8fa3}
.pm-stat{display:flex;justify-content:space-between;color:var(--muted);font-size:13px}
.pm-tag{display:inline-block;font-size:12px;padding:1px 9px;border-radius:999px;border:1px solid var(--line2);color:var(--text);margin:0 4px 3px 0}
.pm-ok{color:#a8e0b8}.pm-warn{color:var(--gold)}.pm-bad{color:#ff8fa3}
.pm-muted,.pm-sub{color:var(--muted);font-size:14px}
.pm-sec{font-size:16px;font-weight:600;color:#fff;margin:20px 0 4px}
.pm-kw li{margin:5px 0;color:var(--muted)}
.pm-kw p{margin:6px 0}
.pm-btns{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}
/* overview */
.pm-ov{display:flex;gap:6px;min-height:100%}
.pm-ov-fig{width:370px;flex:none;margin:-16px 0 0 -16px}
.pm-ov-main{flex:1;min-width:0;padding-top:0}
.pm-hl{font-size:32px;line-height:1.1;max-width:520px}
.pm-leads{margin-top:14px}
.pm-ov-two{display:flex;gap:34px;margin-top:2px}.pm-ov-two>div{flex:1;min-width:0}
.pm-lg{display:flex;justify-content:space-between;gap:10px;font-size:14px;color:var(--muted);padding:5px 0}.pm-lg span:last-child{color:var(--dim);white-space:nowrap}
.pm-achs{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:0 34px}
.pm-ach{padding:10px 0;border-top:1px solid var(--line);opacity:.62}.pm-ach.got{opacity:1}
.pm-ach-t{display:flex;justify-content:space-between;gap:8px}.pm-ach-t b{color:#fff;font-weight:600}.pm-ach-t span{color:var(--dim);font-size:13px;white-space:nowrap}
.pm-ach .pm-sub{font-size:13px}
.pm-hit{color:var(--dim);font-size:12px;margin:14px 0 0}
/* thin wine-and-rose scrollbars */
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
/* the milking machine art */
.pm-art{display:flex;align-items:center;gap:18px;padding:6px 0 12px;border-bottom:1px solid var(--line);color:var(--muted);font-size:13px;line-height:1.5}
.pm-art svg{width:210px;max-width:46%;height:auto;flex:none}
@media (max-width:760px){.pm-art{flex-direction:column;align-items:flex-start}}
/* toy keyword lists */
.pm-kwl{margin:8px 0 4px}
.pm-kwr{display:grid;grid-template-columns:minmax(150px,38%) 1fr;gap:6px 24px;padding:9px 0;border-top:1px solid var(--line)}
.pm-kwr:first-child{border-top:0}
.pm-kww{display:flex;flex-wrap:wrap;gap:4px 6px;align-content:flex-start}
.pm-kwd{color:var(--muted);font-size:14px;line-height:1.45}
@media (max-width:760px){.pm-kwr{grid-template-columns:1fr}}
/* Card dashboard */
.pm-dashboard{display:grid;grid-template-columns:minmax(290px,.78fr) minmax(0,1.35fr);gap:16px;align-items:stretch}
.pm-dashboard-main{display:flex;flex-direction:column;gap:12px;min-width:0}
.pm-dashboard .pm-card{margin:0;padding:16px;background:#1f1218;border:1px solid #352029;border-radius:13px}
.pm-dashboard .pm-card h3{margin:0;color:#fff;font-size:15px;letter-spacing:0}
.pm-physical{display:flex;flex-direction:column;min-width:0}
.pm-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.pm-mode{display:flex;gap:2px;padding:3px;background:#150d11;border:1px solid var(--line2);border-radius:8px}
.pm-mode button{border:0;background:transparent;color:var(--muted);padding:5px 8px;border-radius:6px;font:inherit;font-size:11px;cursor:pointer}
.pm-mode button.on{background:#39202b;color:#fff}
.pm-figure-wrap{display:flex;justify-content:center;align-items:center;flex:1;min-height:460px;overflow:hidden}
.pm-form{display:block;width:min(100%,390px);height:auto;max-height:calc(100vh - 190px);overflow:visible}
.pm-form--interactive g[data-tab]{cursor:pointer;pointer-events:all}
.pm-form--interactive g[data-tab]:hover text:last-of-type,.pm-form--interactive g[data-tab]:focus text:last-of-type{fill:#ff7189!important;text-decoration:underline}
.pm-form--interactive g[data-tab]:focus{outline:none;filter:drop-shadow(0 0 5px #e13b5c)}
.pm-interactive-hint{margin:0;text-align:center;color:var(--muted);font-size:11px}
.pm-mood-banner{display:flex;align-items:center;gap:16px;padding:15px 18px;cursor:pointer;border:1px solid var(--moodline);border-left:4px solid var(--mood);background:linear-gradient(115deg,var(--moodbg),#21141a 72%)}
.pm-mood-banner:hover{filter:brightness(1.12)}
.pm-mood-banner:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
.pm-mood-orb{width:46px;height:46px;border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 35% 30%,var(--moodbg),transparent 72%);box-shadow:0 0 20px var(--moodglow),inset 0 0 8px var(--moodglow)}
.pm-mood-orb i{width:16px;height:16px;border-radius:50%;background:var(--mood);box-shadow:0 0 12px var(--mood)}
.pm-mood-copy{display:flex;flex-direction:column;gap:1px;min-width:0}
.pm-mood-kicker{font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
.pm-mood-name{font-family:'Bricolage Grotesque','Hanken Grotesk',system-ui,sans-serif;font-weight:700;letter-spacing:-.02em;font-size:26px;line-height:1.15;color:var(--mood)}
.pm-mood-blurb{font-size:12px;color:var(--muted);line-height:1.35}
.pm-mood-cta{margin-left:auto;flex:none;color:var(--mood);font-size:12px;font-weight:600;white-space:nowrap;opacity:.9}
.pm-mood-banner:hover .pm-mood-cta{opacity:1;text-decoration:underline}
.pm-status-banner{background:linear-gradient(115deg,#32151f,#21141a)!important;border-color:#5a2636!important}
.pm-status-head{display:flex;align-items:center;gap:10px}.pm-status-head>i{width:8px;height:8px;border-radius:50%;background:#61d49b;box-shadow:0 0 10px #61d49b80;flex:none}
.pm-status-head h3{font-size:18px!important;line-height:1.3}
.pm-status-pills{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}
.pm-status-pills button{border:1px solid #50313e;background:#2a1a21;color:var(--muted);border-radius:999px;padding:4px 9px;font:inherit;font-size:11px;cursor:pointer}
.pm-status-pills button:hover{color:#fff;border-color:var(--rose)}
.pm-vitals{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-top:14px}
.pm-vital{display:flex;flex-direction:column;align-items:flex-start;gap:4px;min-width:0;text-align:left;border:0;border-radius:8px;padding:3px;background:transparent;color:var(--text);font:inherit;cursor:pointer}
.pm-vital:hover{background:#291820}.pm-vital>span,.pm-vibe button>span{font-size:11px;color:var(--muted)}
.pm-vital>strong{font-size:13px;color:#fff;font-weight:600;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}
.pm-vital>small{font-size:10px;color:var(--muted)}
.pm-vital .pm-meter{width:100%;height:5px;margin:2px 0 0;border-radius:99px;background:#38232d}
.pm-vital .pm-meter b{display:block;height:100%;border-radius:inherit;background:linear-gradient(90deg,#c83251,#f2607b)}
.pm-vibe{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-top:14px}
.pm-vibe button{display:flex;flex-direction:column;align-items:flex-start;gap:7px;border:0;background:transparent;text-align:left;color:var(--text);font:inherit;cursor:pointer}
.pm-vibe button:hover .pm-chip{filter:brightness(1.2)}
.pm-chip{display:inline-flex;align-items:center;border:1px solid transparent;border-radius:6px;padding:3px 9px;font-size:11px}
.pm-chip-free{color:#8ce0b1;background:#173527;border-color:#28583d}.pm-chip-mood{color:#ff8aa0;background:#401c2a;border-color:#633045}.pm-chip-desire{color:#f4c27a;background:#3b2a1b;border-color:#5d4325}
.pm-access-head{display:flex;align-items:center;justify-content:space-between;gap:10px}.pm-access-head p{margin:3px 0 0;color:var(--muted);font-size:11px}
.pm-text-link{border:0;background:transparent;padding:3px 0;color:#ff7189;font:inherit;font-size:11px;cursor:pointer;white-space:nowrap}
.pm-text-link:hover{text-decoration:underline;color:#ffa1b2}
.pm-dashboard .pm-opts{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:7px;margin-top:12px}
.pm-dashboard .pm-opt{min-height:86px;padding:9px;gap:7px;border:1px solid #47313a;border-radius:9px;background:#251820;font-size:10px;line-height:1.35}
.pm-dashboard .pm-opt.sel{border-color:#e13b5c;box-shadow:0 0 0 1px #e13b5c44;background:#341a25}
.pm-dashboard .pm-opt i{width:12px;height:12px;margin-top:1px}
.pm-dashboard .pm-opt b{display:block;font-size:11px;margin-bottom:3px}
.pm-bottom-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.pm-bottom-grid .pm-card{min-width:0}
.pm-ach-title{margin-top:12px;color:#fff;font-weight:600;font-size:13px}
.pm-bottom-grid .pm-card p{margin:3px 0;color:var(--muted);font-size:10px}
.pm-dashboard .pm-meter{height:6px;border-radius:99px;background:#38232d}.pm-dashboard .pm-meter i{background:linear-gradient(90deg,#c83251,#f2607b)}.pm-dashboard .pm-meter:after{display:none}
.pm-dashboard .pm-vital:nth-child(2)>strong{white-space:normal;overflow:visible;font-size:12px;line-height:1.25}
.pm-dashboard .pm-lg{font-size:11px;padding:5px 0;border-top:1px solid #38252d}.pm-dashboard .pm-lg:first-of-type{margin-top:8px}
.pm-dashboard .pm-lg time{color:var(--muted);white-space:nowrap;font-size:10px}
.pm-empty-activity{margin-top:10px!important}
.pm-numeric{font-variant-numeric:tabular-nums lining-nums}
@media (max-width:1024px){.pm-dashboard{grid-template-columns:minmax(240px,.72fr) minmax(0,1.28fr)}.pm-dashboard .pm-opts{grid-template-columns:repeat(2,minmax(0,1fr))}.pm-figure-wrap{min-height:390px}}
@media (max-width:1024px){#pm-page{width:100vw;height:100vh;left:0;top:0;transform:none;border-radius:0}.pm-dashboard{grid-template-columns:1fr}.pm-figure-wrap{min-height:360px}.pm-form{max-height:440px}#pm-wrap{flex-direction:column}#pm-nav{width:auto;max-height:180px;padding:7px 12px;display:flex;flex-wrap:wrap;gap:3px;overflow:auto;border-right:0;border-bottom:1px solid var(--line)}#pm-nav .pm-nav-group{display:contents}#pm-nav .nh{display:none}#pm-nav button{width:auto;padding:7px 10px}#pm-nav button.on:before{display:none}#pm-body{padding:14px 16px 22px}#pm-head{gap:10px;padding:10px 14px}#pm-head .pm-sp{display:none}}
@media (max-width:640px){#pm-head{flex-wrap:wrap;min-height:0;padding:10px 12px}.pm-brand{order:0}.pm-find-wrap{order:3;width:100%!important}.pm-mood{order:1;margin-left:auto}.pm-mood .pm-slider{width:148px}.pm-mood .pm-slider button{font-size:10px}.pm-safe{order:2;padding:6px 9px!important;font-size:12px!important}.pm-close{font-size:12px!important}.pm-vitals{grid-template-columns:repeat(2,minmax(0,1fr))}.pm-dashboard .pm-opts{grid-template-columns:repeat(2,minmax(0,1fr))}.pm-bottom-grid{grid-template-columns:1fr}.pm-vibe{gap:4px}.pm-status-head h3{font-size:15px!important}.pm-figure-wrap{min-height:300px}.pm-form{width:min(100%,340px);max-height:370px}}
@media (max-width:640px){.pm-mood-banner{padding:12px 14px;gap:12px}.pm-mood-orb{width:38px;height:38px}.pm-mood-orb i{width:13px;height:13px}.pm-mood-name{font-size:21px}.pm-mood-cta{display:none}}
`;
let box = null, tab = "overview", query = "", moreOpen = true, silhouetteMode = "subtle";
// the sidebar: groups of pages
const NAV = [
  ["NOW", [["overview", "Overview", "⌂"], ["room", "Scene & Mood", "◷"], ["partners", "Partners", "♙"]]],
  ["MY BODY", [["belly", "Body & Belly", "◉"], ["gape", "Stretch & Soreness", "↗"], ["breasts", "Breasts & Breeding", "♧"]]],
  ["RULES", [["consent", "Consent", "◎"], ["remote", "Remote Control", "▯"], ["safety", "Safety & Backup", "⛨"], ["giving", "Giving", "♢"], ["toys", "Toys", "◇"]]],
  ["MORE", [["items", "Items", "⬡"], ["ach", "Achievements", "☆"], ["stats", "All Stats", "▤"], ["narration", "Narration", "▱"], ["bnb", "BnB Link", "↗"]]],
  ["DIAGNOSTICS", [["log", "Session Log", "≡"]]],
];
const TABS = NAV.flatMap(([, items]) => items);
// settings rows: [key, label, help, type, options]
const ROWS = {
  consent: [
    ["on", "Playmates on", "Master switch for everything this script does.", "bool"],
    ["gameToys", "Game toys in the Remote app", "Lets the Remote app change the game's own vibrators on you and on people in the room (intensity and modes), using the game's item permissions. Off hides the section.", "bool"],
    ["phoneLock", "Phone lock screen", "The phone opens on a lock screen with the time and anything waiting for you. Off: it opens straight on the home screen.", "bool"],
    ["phoneWall", "Mood wallpaper", "The phone's home and lock screens take the colour of your mood (Sweet, Dirty, Rough).", "bool"],
    ["phoneDnd", "Do not disturb", "Silences phone pop-ups and sounds (messages, pet, key timer). Red dots stay. Scene: only while a scene is going on.", "sel", [["off", "Off"], ["scene", "During scenes"], ["always", "Always"]]],
    ["phoneBtn", "Phone button", "A small round phone button on the game screen. Tap it for the Remote app and Settings. Drag it wherever it suits you.", "bool"],
    ["keyDesire", "Key timer raises desire", "While a Key app timer runs, your desire climbs (up to +25) the closer it gets to the end.", "bool"],
    ["keyBegEvery", "Beg limit (min)", "At least this long between two begging messages to your keyholder.", "num", [1, 720]],
    ["keyHold", "Hold other people's keys", "Let friends who run Playmates ask you to be their keyholder. Every request has to be accepted by you.", "bool"],
    ["keyBadge", "Key: red dot", "Show a red dot on the phone when your key timer has run out.", "bool"],
    ["tetStake", "Tetris stake", "Play Tetris for a stake: if a game ends below the goal, the thing you pick happens. Off until you choose. You can also switch it on the Tetris start screen.", "sel", [["off", "Off"], ["mood", "Change my mood"], ["toy", "Buzz one of my toys"]]],
    ["tetGoal", "Tetris goal (points)", "The score to beat when you play for a stake.", "num", [100, 100000]],
    ["petBadge", "Pet: red dot", "Show a red dot on the phone when your pet needs you.", "bool"],
    ["petAlerts", "Pet: reminders in chat", "A short note in chat when your pet is hungry, tired, dirty or sick (at most every 2 hours each).", "bool"],
    ["petSocial", "Pet: say hi", "Pets of other Playmates players in the room can say hi to yours, and yours to theirs.", "bool"],
    ["msgOn", "Messages", "The Messages app on the phone: chat with friends who are online (it uses the game's friend beeps). Chats stay in this browser.", "bool"],
    ["msgDnd", "Do not disturb", "No tune, shake or pop-up when a message arrives. They still land in the app with a red dot.", "bool"],
    ["msgSound", "Message tune", "Play a little tune when a message arrives.", "bool"],
    ["msgTune", "Tune", "Pick one. The Messages app has a Play button too.", "sel", [["chime", "Chime"], ["bubbles", "Bubbles"], ["purr", "Purr"], ["marimba", "Marimba"], ["classic", "Classic"]]],
    ["msgVolume", "Tune volume", "0 to 100.", "num", [0, 100]],
    ["msgVibrate", "Vibrate", "The phone and its button shake, and a real phone buzzes if your browser allows it.", "bool"],
    ["msgReceipts", "Read receipts", "Show when your message was read, and let people with Playmates see when you have read theirs. Needs Playmates on both sides. Off: your messages go out as plain text.", "bool"],
    ["msgToast", "Pop-up preview", "A small pop-up shows who messaged and what they said. Tap it to open the chat, or press Reply to answer right there.", "bool"],
    ["msgOnline", "Friend online pop-up", "A small pop-up when a friend comes online while you're playing. The Messages app also keeps its online list up to date by itself.", "bool"],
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
    ["partnerLoadMl", "Partner load size (mL)", "How much we guess a partner WITHOUT Playmates came with, when they finish in or on you. 0 = use your own load size above.", "num", [0, 20000]],
    ["pentUp", "Pent-up loads", "Loads grow the longer since your last orgasm (up to 3x, more in chastity).", "bool"],
    ["squirt", "Squirt when I cum", "If you have a pussy. Licked at the time? It goes in their face.", "bool"],
    ["squirtMl", "Squirt size (mL)", "", "num", [1, 5000]],
    ["finishAsk", "Ask where to finish", "When you're close while inside someone, chat shows buttons: inside, inside + plug them, or pull out onto their face, chest or belly.", "bool"],
    ["sealMin", "Plug stays in (min)", "How long a plug you put in someone after cumming holds it all in (their setting decides theirs).", "num", [1, 1440]],
    ["ballsOn", "Balls that refill", "Cumming empties your balls; loads are smaller until they refill. Shown on Giving and the Overview.", "bool"],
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
    ["narrateNoPM", "Narrate partners without Playmates", "By default your script narrates only your own side — what you do and what happens to you. Turn this on and it will also narrate a partner's side when they aren't running Playmates, so the moment isn't silent. Off by default.", "bool"],
    ["ambient", "Ambient lines", "Precum/leaking (chastity aware), drips, sloshing, full breasts.", "bool"],
    ["ambientEvery", "Ambient every (min)", "", "num", [2, 120]],
    ["fuckLines", "Lines while being fucked", "Short lines about your body while someone penetrates you (cage and no cage, per hole).", "bool"],
    ["fuckEvery", "Seconds between fucking lines", "", "num", [8, 600]],
    ["plugLines", "Plug lines", "Held-in lines while plugged full, and a gush when a plug comes out.", "bool"],
    ["mood", "Mood", "Sweet, Dirty or Rough lines. A scene uses whichever of you picked last, so changing it changes the narration for both of you. /pm mood sweet|dirty|rough.", "sel", [["sweet", "Sweet"], ["dirty", "Dirty"], ["rough", "Rough"]]],
    ["actLines", "Lines for touching", "Fingering, fisting, oral, breasts, spanking, belly rubs and aftercare get lines too.", "bool"],
    ["actExtended", "More action responses", "Adds optional reactions for tickling, foot play and stepping.", "bool"],
    ["reactionStyle", "Adaptive body reactions", "Repeated play and soreness change your reactions: tender, sore, then asking for a pause. This only changes narration; consent still controls body effects.", "sel", [["quiet", "Quiet (later reactions)"], ["adaptive", "Adaptive"], ["expressive", "Expressive (earlier reactions)"]]],
    ["actEvery", "Seconds between touching lines", "Per person and action.", "num", [5, 600]],
    ["desireLines", "Desire lines", "Your game's arousal meter drives desire most; lock time, waiting and the Key timer add context. Recent orgasms make you more satisfied and oversensitive.", "bool"],
    ["desireEvery", "Desire lines every (min)", "Base gap between them. The needier you are, the more often.", "num", [1, 60]],
    ["desireTouch", "Reactions to touch", "Your body reacts to headpats, touch, oral, spanking, belly play, tickling and more as desire rises.", "bool"],
    ["heatSurges", "Random heat surges", "Occasional extra ambient desire lines when you're Needy or more. They share the desire line setting and never change gameplay effects.", "bool"],
    ["recap", "Scene recap", "When a scene ends you get a short summary: who did what, how much, how stretched. /pm recap.", "bool"],
    ["recapRoom", "Recap to the room", "Also narrate the recap to the room.", "bool"],
    ["sceneIdle", "A scene ends after (min)", "Minutes with nothing happening.", "num", [2, 120]],
    ["achNotes", "Achievement notes", "A note in chat when you unlock one. They're all on the Achievements page either way.", "bool"],
  ],
  bnb: [
    ["companionFeed", "Feed the BnB Companion", "Your belly stage and cups go to the Companion's drawn body (and to everyone in the room with it).", "bool"],
    ["bridgeStack", "With BnB's Dispensary too", "Max: the bigger belly wins. Add: both stack (capped at 4).", "sel", [["max", "Bigger wins"], ["add", "Add together"]]],
    ["bnbBreedLines", "BnB's breeding lines", "When BnB's Dispensary books a load (its breed-anywhere is on and the partner is on your dose ladder), it narrates the load itself. Yield: Playmates stays quiet about that load instead of saying two things — your body, stats and scenes still update. Always: narrate both, like before.", "sel", [["auto", "Yield to BnB"], ["always", "Always narrate"]]],
    ["updCheck", "Update notices", "Now and then (every 6 hours) read the version and the change list from GitHub, and beep you when a newer version is out or after it has updated. It only downloads two small files from raw.githubusercontent.com and sends nothing about you. Violentmonkey does the actual updating.", "bool"],
    ["pageFonts", "Page fonts", "Load this window's fonts (Bricolage Grotesque, Hanken Grotesk) from Google Fonts. Off: your system fonts are used.", "bool"],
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
  ["soreOn", "Soreness", "Rough or repeated use, fisting, big toys and spanking make you sore for a while. Strong soreness changes reactions and reduces pleasure regardless of mood.", "bool"],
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
ROWS.remote = [
  ["allowToys", "Others can work my toys", "The master switch. Off: nobody can use your crafted toys remotely.", "bool"],
  ["remoteWho", "Who can work them", "Everyone else has to ask first, and you answer in the Remote app on your phone (the round phone button, or /pm remote).", "sel", RC_WHO],
  ["remoteCrafter", "A toy's crafter can use it", "Whoever crafted a toy can always work it, unless you block them or turn this off.", "bool"],
  ["remoteMax", "Most commands per person per minute", "Stops anyone flooding you.", "num", [1, 60]],
  ["remoteLockFrom", "Who may ask to lock these settings", "They still need your OK every time, and a lock can't stop the safeword.", "sel", [["owner", "Owner and lovers"], ["whitelist", "Whitelist, owner, lovers"]]],
  ["remoteAllow", "Always allow (member numbers)", "These people can work your toys whatever the setting above says.", "list"],
  ["remoteDeny", "Never allow (member numbers)", "These people never can, not even if they ask.", "list"],
];
ROWS.safety = [
  ["ckOn", "Safety check-in", "While a key lock, remote control or a scene is active, ask \"are you OK?\" every so often. No answer in time pauses remote control for an hour, stops real toys and tells your keyholders.", "bool"],
  ["ckEvery", "Ask every", "", "sel", [[30, "30 min"], [60, "1 h"], [120, "2 h"]]],
  ["ckGrace", "Time to answer", "", "sel", [[3, "3 min"], [5, "5 min"], [10, "10 min"]]],
];
ROWS.toys = [
  ["autoEvery", "Auto toys every (min)", "How often a toy with auto / random / possessed / timer acts on its own (power makes it faster).", "num", [0.5, 120]],
];
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
function rowHtml([k, label, help, type, opt]) {
  if (k === "consentMode") return `<div class="pm-row" data-row="${k}" style="display:block"><div class="pm-l"><b>${esc(label)}</b>${help ? `<small>${esc(help)}</small>` : ""}</div>${consentOpts()}</div>`;
  let ctl = "";
  if (type === "bool") ctl = `<label class="pm-sw"><input type="checkbox" data-k="${k}" aria-label="${esc(label)}" ${S[k] ? "checked" : ""}><span></span></label>`;
  else if (type === "sel") ctl = `<div class="pm-seg" role="radiogroup" aria-label="${esc(label)}">${opt.map(([v, l]) => `<label><input type="radio" name="pm-${k}" data-k="${k}" value="${v}" ${S[k] === v ? "checked" : ""}><span>${esc(l)}</span></label>`).join("")}</div>`;
  else if (type === "num") ctl = `<input type="number" data-k="${k}" data-num="1" min="${opt[0]}" max="${opt[1]}" step="any" value="${esc(S[k])}" aria-label="${esc(label)}">`;
  else if (type === "list") ctl = `<input type="text" data-k="${k}" data-list="1" placeholder="12345, 67890" value="${esc((S[k] || []).join(", "))}" aria-label="${esc(label)}">`;
  return `<div class="pm-row" data-row="${k}"><div class="pm-l"><b>${esc(label)}</b>${help ? `<small>${esc(help)}</small>` : ""}</div>${ctl}</div>`;
}
const rowsCard = (title, rows) => (rows && rows.length ? `<div class="pm-card">${title ? `<h3>${esc(title)}</h3>` : ""}${rows.map(rowHtml).join("")}</div>` : "");
const pageHead = (title, sub) => `<div class="pm-pagehead"><div class="pm-hl">${esc(title)}</div>${sub ? `<div class="pm-sub" style="margin-top:6px">${sub}</div>` : ""}</div>`;
const meter = (frac, cls) => `<div class="pm-meter ${cls || ""}"><i style="width:${Math.round(clamp(frac, 0, 1) * 100)}%"></i></div>`;
// your crafted toys, with buttons to work them
// the art for a cock milker, with its jar filling up
function milkerBlock(t) {
  const j = jarState(t);
  return `<div class="pm-art">${milkerSvg(j.ml / j.cap, !!t.a.auto)}<div><b>${esc(t.label)}</b><br>Jar: ${esc(amountSay(j.ml))} of ${esc(amountSay(j.cap))}<br><span class="pm-muted">Milk draws cum from your balls into the jar. Empty jar pours it out.</span></div></div>`;
}
function toysListHtml() {
  const toys = myToys();
  return `<div class="pm-card"><h3>Your crafted toys</h3>${toys.length ? toys.map((t) => `<div class="pm-row"><div class="pm-l"><b>${esc(t.label)}</b><small>${esc(t.group)} · ${Object.keys(t.a).map((k) => `<span class="pm-tag">${k}</span>`).join("")}</small></div>${toyActs(t).map((a) => `<button class="pm-b sm" data-toy="${esc(t.key)}" data-act="${a}">${a}</button>`).join(" ")}</div>${t.a.cockmilk ? milkerBlock(t) : ""}`).join("") : `<div class="pm-muted">None. Craft an item with the keywords below and wear it.</div>`}</div>`;
}
function roomHtml() {
  const list = [...peers.entries()].filter(([mn]) => charOf(mn));
  if (!list.length) return `<div class="pm-card"><h3>Playmates in this room</h3><div class="pm-muted">Nobody else in this room is running BnB Playmates (or they haven't said hello yet).</div></div>`;
  return `<div class="pm-card" style="padding-bottom:0"><h3>Playmates in this room</h3></div>` + list.map(([mn, p]) => `<div class="pm-card"><div class="pm-row"><div class="pm-l"><b>${esc(nameOf(mn))} <span class="pm-muted">#${mn}</span></b><small>belly stage ${p.stage | 0} · +${p.cups | 0} cups${p.preg ? " · pregnant" : ""} · mood ${esc(MOOD_NAME[p.mood] || "Dirty")} (scene: ${esc(MOOD_NAME[moodWith(mn)])}) · v${esc(p.ver)}</small></div>
    <button class="pm-b sm" data-out="${mn}">Pull out on them next</button> <button class="pm-b sm" data-wash="${mn}">Wash them</button></div>
    <div class="pm-muted">${(() => { const C = charOf(mn); return C ? "Body: " + esc(anaWord(anatomy(C))) : ""; })()}${p.sum ? "<br>" + esc(p.sum) : ""}</div>
    ${(p.toys || []).map((t) => `<div class="pm-row"><div class="pm-l"><b>${esc(t.label)}</b><small>${esc(t.key)}</small></div>${(t.acts || []).map((a) => `<button class="pm-b sm" data-rtoy="${mn}" data-key="${esc(t.key)}" data-act="${esc(a)}">${esc(a)}</button>`).join(" ")}</div>`).join("") || `<div class="pm-muted">No toys.</div>`}</div>`).join("");
}
const KW_TOYS = [
  ["inflatable · expanding · swells", "Pumps your belly up (and deflates it). “up to 3 L” sets the max."],
  ["squirting · injects · floods", "Squirts a liquid inside you: cum, milk, slime, honey or water. “500ml” sets how much each time. In the nipple or breast slot it fills your breasts."],
  ["breeding · potent", "Its cum can get you pregnant (the sire is the crafter)."],
  ["vibrating · buzzing", "Raises arousal."],
  ["thrusting · moving · squirming", "Raises arousal more."],
  ["milker · breast pump · suction", "Milks you."],
  ["cock milker · penis milker · milking sleeve · stroker", "Milks cum from your balls into its jar, a little less each time they're empty. “jar 500ml” sets the jar size. Buttons: Milk and Empty jar. Needs a cock that isn't caged."],
  ["lactation · let-down", "Makes you lactate while worn."],
  ["auto · random · possessed · timer", "Acts on its own every few minutes."],
  ["leaky · dripping · oozing", "Leaks its liquid on its own every few minutes (words like “stops leaking” are ignored)."],
  ["forced orgasm · makes you cum", "Its climax action pushes you over the edge (never random)."],
  ["gentle · strong · brutal", "Sets the power."],
];
const KW_PLUGS = [
  ["hollow · tunnel · leaky · draining", "Stops the item sealing, so cum is not held in."],
  ["cock cage · chastity cage", "Counts as a cage."],
  ["chastity belt", "Counts as a belt."],
];
const KW_SIZES = [
  ["tiny · small", "Moves the size down."],
  ["big · thick", "Moves it up."],
  ["huge · monster", "Moves it up a lot."],
  ["size 8", "Sets the size exactly (1 to 10)."],
  ["trainer · stretcher · gaper", "Trains you twice as fast."],
  ["cruel", "Hurts and trains faster."],
];
const kwList = (rows) => `<div class="pm-kwl">${rows.map(([w, d]) => `<div class="pm-kwr"><div class="pm-kww">${w.split(" · ").map((x) => `<code>${esc(x)}</code>`).join(" ")}</div><div class="pm-kwd">${esc(d)}</div></div>`).join("")}</div>`;
function toysHtml() {
  return `<div class="pm-card"><h3>Crafting toys</h3>
    <p class="pm-muted">Craft any item (plug, dildo, vibrator, nipple clamps, gag...) and put these words in its <b>name or description</b>. Wear it (or have it put on you) and the script finds it. You get a note in chat when it does, and <code>/pm debug</code> shows how every crafted item was read.</p>
    <p class="pm-muted">Amounts are small next to your belly capacity (2 L by default): <code>100ml</code> is a few percent, so no belly shows until it adds up. Use bigger amounts like <code>500ml</code>, or lower Belly capacity on the Body and belly page. The belly and breasts are only drawn if BnB's Companion is installed.</p>${kwList(KW_TOYS)}</div>
  <div class="pm-card"><h3>Plugs, cages and belts</h3>
    <p class="pm-muted">Anything worn in the butt or pussy slot plugs that hole: cum stays in, you get “held in” lines, and pulling it out lets most of it gush out. Hyphens and underscores count as spaces.</p>${kwList(KW_PLUGS)}
    <p class="pm-muted">If a craft does nothing, type <code>/pm debug</code> to see exactly how it was read. BnB's Dispensary owns the words <code>horny</code>, <code>hungry</code> and its seed/breeding gear, so those aren't read here.</p></div>
  <div class="pm-card"><h3>Sizes and stretching</h3>
    <p class="pm-muted">Whatever is worn in the butt or pussy slot has a size from 1 to 10: plugs about 3, beads and eggs about 2, dildos about 5, pump-ups grow with their inflation. These words change it. See the Stretch and soreness page.</p>${kwList(KW_SIZES)}</div>
  <div class="pm-card"><h3>Strap-ons and dildos that cum</h3>
    <p class="pm-muted">A crafted strap-on or dildo used with the game's <b>Penetrate</b> action, with <code>cum</code> / <code>ejaculating</code> / <code>squirting</code> / <code>breeding</code> in its craft and an amount (e.g. <code>750ml</code>), fills them when the wearer cums. <code>/pm toy &lt;who&gt; &lt;action&gt;</code> works others' toys (if they allow you).</p></div>`;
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
  const card = (h) => { const g = ST.gape[h]; return `<div class="pm-card"><h3>${holeName(h)} stretch</h3>${meter(g.open / 10, g.open > g.trained + 0.5 ? "over" : "")}<div class="pm-stat"><span>Open now ${g.open.toFixed(1)} / 10 (${gapeLabel(g.open)})</span><span>Trained ${g.trained.toFixed(1)} (${gapeLabel(g.trained)})</span></div><div class="pm-muted" style="margin-top:6px">${plugItem(P(), h) ? "Something is in it right now." : "Empty."}</div></div>`; };
  return `<div class="pm-grid">${card("butt")}${hasVagina(P()) ? card("vulva") : ""}</div><div class="pm-btns"><button class="pm-b" data-do="gapeClose">Close up (back to trained)</button><button class="pm-b" data-do="gapeReset">Reset training</button></div><p class="pm-muted">Open is how wide you are right now; it follows whatever is in you and tightens back on its own once it is out. Trained is your usual size: use pushes it up slowly, and it only comes back down after hours with nothing in you (set the speed below). Also: <code>/pm ass</code>, <code>/pm ass close</code>, <code>/pm ass reset</code>.</p>`;
}
// every page: what's on it
function pageHtml(t) {
  const a = anatomy(P());
  switch (t) {
    case "overview": return overviewHtml(silhouetteMode);
    case "room": return pageHead("Scene and mood", "Pick a mood: a scene uses whichever of you picked last, so it changes the narration for both of you.") +
      `<div class="pm-card"><h3>Mood</h3><div class="pm-btns" style="margin-top:4px">${MOODS.map((m) => `<button class="pm-b ${moodWith(0) === m ? "on" : ""}" data-mood="${m}">${MOOD_NAME[m]}</button>`).join("")}</div><div class="pm-muted">Sweet is slow and tender, Dirty is the default, Rough is hard (and soreness builds faster, but hurts less).</div></div>` +
      statsHtml(["scenes"]) + roomHtml() +
      `<div class="pm-card"><h3>Finishing</h3><div class="pm-btns" style="margin-top:4px"><button class="pm-b" data-finish="in">Stay in next time</button><button class="pm-b" data-finish="plug">Stay in + plug them</button><button class="pm-b" data-do="pullout">Pull out next time</button></div><div class="pm-muted">When you're close, chat also asks with buttons (Giving → Ask where to finish).</div></div>`;
    case "partners": return pageHead("Partners", "Everyone you've played with: how often, favourite holes, and whether your consent settings let them use you.") + partnersHtml();
    case "belly": return pageHead("Body and belly") + `<div class="pm-sgrid">${statsHtml(["body", "belly"], true)}</div>` + rowsCard("Belly settings", ROWS.belly) + statsHtml(["mess"]) + washHtml() + rowsCard("Washing", ROWS.wash);
    case "gape": return pageHead("Stretch and soreness") + gapeHtml() + `<div class="pm-sgrid">${statsHtml(["butt", "vulva", "throat", "sore"], true)}</div>` + rowsCard("Stretch settings", ROWS.gape);
    case "breasts": return pageHead(a.breasts ? "Breasts and breeding" : "Breeding") + `<div class="pm-sgrid">${statsHtml(["breasts", "breed"], true)}</div>` + rowsCard("Breasts", ROWS.breasts) + rowsCard("Breeding", ROWS.breeding);
    case "remote": return pageHead("Remote control", "Let other players work your crafted toys, only as far as you allow. Your owner or a lover can ask to lock these settings, and you decide whether to accept.") + remotePageExtras() + `<fieldset style="border:0;padding:0;margin:0;min-width:0" ${remoteLocked() || keyBlocks("set") ? "disabled" : ""}>${keyBlocks("set") ? '<p class="pm-help">Your keyholder has locked these while you\'re locked in.</p>' : ""}${rowsCard("Access", ROWS.remote)}</fieldset>`;
    case "safety": return pageHead("Safety and backup", "A one-tap pause, an optional check-in, and your settings in a file.") + `<div class="pm-card"><h3>Pause</h3><p class="pm-help">${esc(safetyLine())} Pausing stops remote control for an hour, stops real toys and tells your keyholders. It doesn't open a lock: the safeword does that.</p><div class="pm-btns">${safetyDue() ? '<button class="pm-b on" data-do="skOk">I\'m OK</button>' : ""}<button class="pm-b red" data-do="skPause">Pause everything for 1 h</button></div></div>` + rowsCard("Check-in", ROWS.safety) +
      `<div class="pm-card"><h3>Backup</h3><p class="pm-help"><b>Setup</b> is safe to share: your taste settings only. Who may touch you (consent, remote control, real toys, key, check-in) never goes in or out of a shared file. <b>Backup</b> is all your settings, for you; only your own member number takes it back in whole. Stats, locks and your pet stay with your account.</p><div class="pm-btns"><button class="pm-b" data-do="bkSetup">Download setup</button><button class="pm-b" data-do="bkBackup">Download backup</button><button class="pm-b" data-do="bkLoad">Load a file…</button></div></div>`;
    case "consent": return pageHead("Consent", "Anything that changes your body checks this first. People it doesn't allow are still narrated, but nothing happens to you.") + rowsCard("", ROWS.consent);
    case "giving": return pageHead("Giving") + `<div class="pm-sgrid">${statsHtml(["cock", "balls", "giving", "touch"], true)}</div>` + rowsCard("Giving", ROWS.giving);
    case "toys": return pageHead("Toys", "Craft an item with the right words in its name or description, wear it, and it shows up here.") + toysListHtml() + rowsCard("Toy settings", ROWS.consent.filter((r) => /Toys|Inflate/.test(r[0])).concat(ROWS.toys)) + toysHtml();
    case "ach": return achHtml();
    case "items": return pageHead("Items", "Real items you can wear in the game. They come with Playmates, so only people running it can see them.") + itemsHtml() + rowsCard("Items", [["itemsOn", "Custom items", "Playmates adds its own items to the game, like the cock milker. Reload the game after changing this.", "bool"], ["itemPanel", "Settings panel on the item screen", "A small panel with Wear, Milk, Empty jar and Line it up appears when you open the penis slot in the game's item screen.", "bool"]]);
    case "stats": return pageHead("All stats", "Every card in one place. Each one has its own reset.") + statsHtml() + `<div class="pm-btns"><button class="pm-b red" data-do="resetStats">Reset all stats</button><button class="pm-b" data-do="resetStretch">Reset stretch</button></div>`;
    case "narration": return pageHead("Narration") + rowsCard("", ROWS.narration);
    case "bnb": return pageHead("BnB link", "Playmates rides on BnB Farms: the Companion draws your belly, breasts and messes.") + bnbHtml() + rowsCard("", ROWS.bnb);
    case "log": return logHtml();
    case "search": return searchHtml();
  }
  return "";
}
// "Find a setting": every settings row whose name or help matches
const ROW_PAGE = { consent: "consent", giving: "giving", belly: "belly", breasts: "breasts", breeding: "breasts", narration: "narration", bnb: "bnb", gape: "gape", wash: "belly", body: "belly", toys: "toys", remote: "remote", safety: "safety" };
function searchHtml(dropdown = false) {
  const q = query.trim().toLowerCase();
  const hits = [];
  for (const [group, rows] of Object.entries(ROWS)) for (const r of rows) if ((r[1] + " " + (r[2] || "") + " " + r[0]).toLowerCase().includes(q) && !hits.some((h) => h[1][0] === r[0])) hits.push([group, r]);
  const pageName = (g) => (TABS.find(([id]) => id === ROW_PAGE[g]) || [, ""])[1];
  if (dropdown) return hits.length ? hits.slice(0, 10).map(([g, r]) => `<button class="pm-search-hit" data-go-tab="${ROW_PAGE[g] || "consent"}" data-find-key="${esc(r[0])}"><span>${esc(r[1])}<small>${esc(pageName(g))}</small></span><b aria-hidden="true">↗</b></button>`).join("") : `<div class="pm-search-empty">${query.trim() ? "No matching settings. Try another word." : "Type to search settings."}</div>`;
  return pageHead(hits.length ? hits.length + " setting" + (hits.length > 1 ? "s" : "") + " for “" + query.trim() + "”" : "Nothing matches “" + query.trim() + "”", hits.length ? "" : "Try a shorter word, like belly, plug, mood or wash.") +
    (hits.length ? `<div class="pm-card">${hits.map(([g, r]) => rowHtml(r) + `<div class="pm-hit" style="margin:-6px 0 4px">on ${esc(pageName(g))}</div>`).join("")}</div>` : "");
}
const GRAIN = `<svg class="pm-grain" aria-hidden="true"><filter id="pm-g"><feTurbulence type="fractalNoise" baseFrequency=".8" numOctaves="2" stitchTiles="stitch"></feTurbulence><feColorMatrix values="0 0 0 0 1  0 0 0 0 .8  0 0 0 0 .85  0 0 0 .9 0"></feColorMatrix></filter><rect width="100%" height="100%" filter="url(#pm-g)"></rect></svg>`;
const MOOD_DOT = { sweet: "var(--pink)", dirty: "var(--rose)", rough: "var(--wine)" };
function headHtml() {
  const m = moodWith(0);
  const pos = { sweet: "left:0", dirty: "left:50%;transform:translateX(-50%)", rough: "right:0" };
  return `<div id="pm-head"><div class="pm-brand"><h2>Playmates</h2><span class="pm-ver">v${esc(VERSION)}</span></div>
    <div class="pm-find-wrap"><input id="pm-find" type="search" placeholder="Find a setting…" aria-label="Find a setting" aria-keyshortcuts="/ Control+K Meta+K" aria-expanded="${!!query.trim()}" aria-controls="pm-find-pop" value="${esc(query)}"><div id="pm-find-pop" role="listbox" aria-label="Setting search results">${query.trim() ? searchHtml(true) : ""}</div></div>
    <div class="pm-sp"></div><div class="pm-mood"><span>Mood</span><div class="pm-slider" role="radiogroup" aria-label="Mood"><div class="tr"></div>${MOODS.map((x) => `<button role="radio" aria-checked="${m === x}" class="${m === x ? "on" : ""}" style="${pos[x]}" data-mood="${x}"><i style="background:${MOOD_DOT[x]}"></i>${MOOD_NAME[x]}</button>`).join("")}</div><b class="pm-current-mood">${MOOD_NAME[m] || "Dirty"}</b></div>
    <button class="pm-safe" data-do="safeword"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="12" r="4"></circle><path d="M12 12h9M18 12v4"></path></svg>Safeword</button>
    <button class="pm-close" data-do="phone">Phone</button><button class="pm-close" data-do="close">Close</button></div>`;
}
// ── Session log: one detailed, exportable picture of what Playmates is seeing ──
const LOG_PRE = "white-space:pre-wrap;word-break:break-word;font:12px/1.55 ui-monospace,Consolas,monospace;color:var(--text);background:#170a11;border:1px solid var(--line);border-radius:8px;padding:10px 12px;margin:0;max-height:340px;overflow:auto";
function logPeersHere() { return room().filter((c) => c && peers.has(c.MemberNumber)).map(nameOfC); }
function logStateText() {
  const pm = logPeersHere();
  return "Mood: " + (MOOD_NAME[moodWith(0)] || "Dirty") + " · Playmates in this room: " + (pm.length ? pm.join(", ") : "none") + "\n\n" +
    statusText() + "\n\n" + debugText() + "\n\n" + boundText() + "\n\n" + bridgeText();
}
function sessionLogText() {
  const L = [];
  L.push("=== BnB Playmates session log ===");
  L.push("Version: v" + VERSION + (W.BnBPlaymatesLoader ? " (auto-updating, from " + W.BnBPlaymatesLoader.from + ")" : " (installed copy)"));
  L.push("Time: " + new Date().toLocaleString());
  L.push("Master switch: " + (S.on ? "on" : "OFF") + " · in a room: " + (inRoom() ? "yes" : "no") + " · narration: " + S.narrate);
  L.push("Hooks: sdk=" + hookState.sdk + " room=" + hookState.room + " orgasm=" + hookState.orgasm);
  L.push(""); L.push("--- STATUS / BODY / ITEMS / SYSTEM ---"); L.push(logStateText());
  L.push(""); L.push("--- RECENT EVENTS (last " + TRACE.length + ", oldest first) ---");
  L.push(TRACE.length ? TRACE.map(traceFmt).join("\n") : "(none)");
  L.push(""); L.push("--- ERRORS ---");
  L.push(ERRS.length ? ERRS.join("\n") : "(none)");
  return L.join("\n");
}
function logCopyFallback(text, done) {
  try {
    const ta = document.createElement("textarea"); ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); done();
  } catch (e) { local("Couldn't copy automatically — use Download log instead.", "#ff8fa3"); }
}
function logCopy() {
  const text = sessionLogText();
  const done = () => local("Session log copied to the clipboard — paste it to get help.");
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => logCopyFallback(text, done));
  else logCopyFallback(text, done);
}
function logDownload() {
  const blob = new Blob([sessionLogText()], { type: "text/plain" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "bnb-playmates-session-log-" + new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-") + ".txt";
  document.body.appendChild(a); a.click(); a.remove();
  local("Session log downloaded.");
}
function logHtml() {
  const pm = logPeersHere();
  const head = "v" + VERSION + " · " + (inRoom() ? "in a room" : "not in a room") + " · master " + (S.on ? "on" : "OFF") +
    " · hooks sdk " + (hookState.sdk ? "✓" : "✗") + " / room " + (hookState.room ? "✓" : "✗") + " / orgasm " + (hookState.orgasm ? "✓" : "✗") +
    (pm.length ? " · Playmates peers: " + pm.join(", ") : " · no other Playmates players here");
  return pageHead("Session log", "Everything Playmates knows right now, the recent events it saw and any errors. Export it and paste it to get precise help.") +
    `<div class="pm-btns" style="margin:8px 0"><button class="pm-b" data-do="logCopy">Copy log</button><button class="pm-b" data-do="logDownload">Download log</button><button class="pm-b" data-do="logRefresh">Refresh</button></div>` +
    `<div class="pm-card"><p class="pm-help">${esc(head)}</p></div>` +
    `<div class="pm-card"><h3>Right now</h3><pre style="${LOG_PRE}">${esc(logStateText())}</pre></div>` +
    `<div class="pm-card"><h3>Recent events · last ${TRACE.length}</h3>${TRACE.length ? `<pre style="${LOG_PRE}">${esc(TRACE.map(traceFmt).join("\n"))}</pre>` : `<p class="pm-muted">Nothing yet — do something with another character in a room.</p>`}</div>` +
    `<div class="pm-card"><h3>Errors</h3>${ERRS.length ? `<pre style="${LOG_PRE}">${esc(ERRS.join("\n"))}</pre>` : `<p class="pm-muted">No errors this session.</p>`}</div>`;
}
function navHtml() {
  return NAV.map(([g, items]) => {
    if (g === "MORE") return `<div class="pm-nav-group"><button class="pm-nav-toggle" data-nav-toggle="more" aria-expanded="${moreOpen}"><span>${esc(g)}</span><span class="pm-nav-icon" aria-hidden="true">${moreOpen ? "⌄" : "›"}</span></button>${moreOpen ? items.map(([id, l, icon]) => `<button data-tab="${id}" class="${tab === id ? "on" : ""}"><span class="pm-nav-icon" aria-hidden="true">${icon}</span>${esc(l)}</button>`).join("") : ""}</div>`;
    return `<div class="pm-nav-group"><div class="nh">${esc(g)}</div>${items.map(([id, l, icon]) => `<button data-tab="${id}" class="${tab === id ? "on" : ""}"><span class="pm-nav-icon" aria-hidden="true">${icon}</span>${esc(l)}</button>`).join("")}</div>`;
  }).join("");
}
function draw() {
  if (!box) return;
  if (tab === "search" && !query.trim()) tab = "overview";
  const scroll = box.querySelector("#pm-body") ? box.querySelector("#pm-body").scrollTop : 0;
  const find = box.querySelector("#pm-find"), hadFocus = find && document.activeElement === find, caret = find ? find.selectionStart : 0;
  box.innerHTML = GRAIN + `<div class="pm-dash"></div>` + headHtml() +
    `<div id="pm-wrap"><div id="pm-nav">${navHtml()}</div><div id="pm-body">${pageHtml(tab)}</div></div>`;
  box.querySelector("#pm-body").scrollTop = scroll; fadeCheck();
  if (hadFocus) { const f = box.querySelector("#pm-find"); f.focus(); try { f.setSelectionRange(caret, caret); } catch (e) { /* fine */ } }
}
function fadeCheck() {
  const b = box && box.querySelector("#pm-body"), w = box && box.querySelector("#pm-wrap");
  if (b && w) w.classList.toggle("end", b.scrollHeight - b.scrollTop - b.clientHeight < 8);
}
function drawBody() { const b = box && box.querySelector("#pm-body"); if (b) { b.innerHTML = pageHtml(tab); b.scrollTop = 0; } fadeCheck(); box.querySelectorAll("#pm-nav button").forEach((x) => x.classList.toggle("on", x.dataset.tab === tab)); }
function onBoxClick(e) {
  const el = e.target.closest("button,[data-tab]"); if (!el) return;
  if (el.dataset.goTab) {
    tab = el.dataset.goTab; const key = el.dataset.findKey; query = ""; draw(); box.querySelector("#pm-body").scrollTop = 0;
    if (key) requestAnimationFrame(() => { const target = box && Array.from(box.querySelectorAll("[data-k]")).find((x) => x.dataset.k === key); if (target) { target.scrollIntoView({ block: "center", behavior: "smooth" }); target.focus({ preventScroll: true }); } });
    return;
  }
  if (el.dataset.navToggle === "more") { moreOpen = !moreOpen; draw(); return; }
  if (el.dataset.figureMode) { silhouetteMode = el.dataset.figureMode; draw(); return; }
  if (el.dataset.tab) {
    if (el.closest("svg") && silhouetteMode !== "interactive") return;
    tab = el.dataset.tab; query = ""; draw(); box.querySelector("#pm-body").scrollTop = 0; return;
  }
  if (el.dataset.finish) { finishPick(el.dataset.finish); return; }
  if (el.dataset.toy && keyBlocks("toys")) { local("Your keyholder doesn't let you play with your own toys while you're locked in."); draw(); return; }
  if (el.dataset.toy) { const t = myToys().find((x) => x.key === el.dataset.toy); if (t) toyAct(t, el.dataset.act, me()); draw(); return; }
  if (el.dataset.item) { itemDo(el.dataset); draw(); return; }
  if (el.dataset.do === "rcOpen") { openRemote(); return; }
  if (el.dataset.do === "skPause" || el.dataset.do === "skOk") { safetyClick(el.dataset.do); draw(); return; }
  if (el.dataset.do === "bkSetup") { backupDownload("setup"); return; }
  if (el.dataset.do === "bkBackup") { backupDownload("backup"); return; }
  if (el.dataset.do === "bkLoad") { backupPick(() => { anaCache.clear(); bridgeNudge(); helloSoon(); draw(); }); return; }
  if (el.dataset.do === "logCopy") { logCopy(); return; }
  if (el.dataset.do === "logDownload") { logDownload(); return; }
  if (el.dataset.do === "logRefresh") { draw(); return; }
  if (/^rc[A-Z]/.test(el.dataset.do || "")) { rcDo(el.dataset); draw(); return; }
  if (el.dataset.rtoy) { send("toy", { key: el.dataset.key, act: el.dataset.act }, Number(el.dataset.rtoy)); return; }
  if (el.dataset.wash) { send("wash", { mode: "wash" }, Number(el.dataset.wash)); local("Washing " + nameOf(Number(el.dataset.wash)) + "..."); return; }
  if (el.dataset.reset) { if (W.confirm && !W.confirm("Reset these stats?")) return; resetCard(el.dataset.reset); save(); draw(); return; }
  if (el.dataset.pwl || el.dataset.pbl || el.dataset.pforget) { if (partnerButton(el)) { anaCache.clear(); draw(); } return; }
  if (el.dataset.mood) { setMood(el.dataset.mood); draw(); return; }
  if (el.dataset.out) { setNextFinish({ mode: "on", area: null }); local("Next time you finish, you'll pull out."); return; }
  switch (el.dataset.do) {
    case "close": closePage(true); break;
    case "phone": openPhone("home"); break;
    case "safeword": if (W.confirm && !W.confirm("Safeword: empty you, take out plugs and stop everything?")) break; safeword(); draw(); break;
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
  if (keySettingLocked(k)) { local("Your keyholder has locked your key, remote and real-toy settings while you're locked in."); draw(); return; }
  if (/^remote/.test(k) && remoteLocked()) { local("These settings are locked. Take control back first (Rules, Remote control)."); draw(); return; }
  if (k === "mood") { setMood(el.value); draw(); return; }
  if (el.type === "radio" && !el.checked) return;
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
  if (S.pageFonts !== false && !document.getElementById("pm-fonts")) {   // the page's two typefaces; without them it falls back to system fonts
    const l = document.createElement("link"); l.id = "pm-fonts"; l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700&family=Hanken+Grotesk:wght@400;500;600&display=swap";
    document.head.appendChild(l);
  }
  box = document.createElement("div"); box.id = "pm-page";
  box.addEventListener("click", onBoxClick); box.addEventListener("change", onBoxChange); box.addEventListener("scroll", fadeCheck, true);
  box.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if ((e.key === "Enter" || e.key === " ") && e.target.matches('[data-tab][role="button"]')) { e.preventDefault(); e.target.click(); return; }
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) && e.target.id !== "pm-find";
    if ((e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !typing && e.target.id !== "pm-find")) { e.preventDefault(); const f = box.querySelector("#pm-find"); f.focus(); f.select(); return; }
    if (e.key === "Escape" && e.target.id === "pm-find" && query) { e.preventDefault(); query = ""; e.target.value = ""; tab = "overview"; draw(); return; }
    if (e.key === "Enter" && e.target.id === "pm-find") { const hit = box.querySelector(".pm-search-hit"); if (hit) { e.preventDefault(); hit.click(); } }
  });   // typing in fields mustn't reach the game
  box.addEventListener("input", (e) => { if (e.target.id !== "pm-find") return; query = e.target.value; draw(); });
  document.body.appendChild(box); draw();
}
function closePage(viaButton) {
  if (box) { box.remove(); box = null; }
  if (viaButton && W.CurrentScreen === "Preference" && typeof W.PreferenceSubscreenExtensionsClear === "function") { try { W.PreferenceSubscreenExtensionsClear(); } catch (e) { /* fine */ } }
}
function refreshPage() { if (box) { const a = document.activeElement; if (a && box.contains(a) && /^(SELECT|INPUT)$/.test(a.tagName) && a.type !== "radio" && a.type !== "checkbox") return; draw(); } }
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

export { CSS, box, tab, NAV, TABS, ROWS, esc, rowHtml, rowsCard, pageHead, meter, toysListHtml, roomHtml, toysHtml, bnbHtml, gapeHtml, pageHtml, searchHtml, draw, drawBody, onBoxClick, onBoxChange, openBox, closePage, refreshPage, openPage, registerPage };

