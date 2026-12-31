import { S, save } from "../core/01-settings.js";
import { desire } from "../advanced/21-desire.js";
import { dndOn } from "../advanced/18-scene-achievements.js";
import { esc, openPage } from "../ui/14-page.js";
import { rcBadge, rcDo, remoteBody, remoteLine, remoteSig } from "./22-remote.js";
import { petBadge, petBody, petClick, petTick, petTitle } from "../advanced/25-pet.js";
import { tetrisBody, tetrisClick, tetrisKey, tetrisMount, tetrisStop, tetrisTitle } from "../advanced/26-tetris.js";
import { arcadeBack, arcadeBadge, arcadeBody, arcadeClick, arcadeKey, arcadeMount, arcadeNotify, arcadeStop, arcadeTitle } from "../advanced/27-arcade.js";
import { keyBadge, keyBody, keyClick, keyLine, keyTick, keyTitle } from "./30-key.js";
import { klockClick } from "../physical/31-chastity.js";
import { gtClick } from "../physical/34-gametoys.js";
import { newsBadge, newsBody, newsClick, newsTitle } from "./32-news.js";
import { hello } from "../physical/09-room.js";
import { safetyClick } from "../management/35-safety.js";
import { irlBody, irlClick } from "./33-irl.js";
import { locksBody, locksClick, locksLeave } from "./39-locks.js";
import { installed, setHint, storeBody, storeClick, storeLeave, storeWaiting } from "./38-store.js";
import { msgBack, msgBadge, msgBody, msgClick, msgEnter, msgFoot, msgInThread, msgOpened, msgStick, msgTitle } from "./24-messages.js";

const SVG = (inner) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const ICON = {
  store: SVG('<path d="M5 8.5h14l-1 11.5H6z"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/>'),
  remote: SVG('<rect x="8" y="3" width="8" height="18" rx="4"/><circle cx="12" cy="8" r="1.6"/><path d="M10.5 13h3M10.5 16.5h3M4.5 7.5a8 8 0 0 0 0 7M19.5 7.5a8 8 0 0 1 0 7"/>'),
  pet: SVG('<path d="M12 3.5c3.6 0 6 3.6 6 7.6 0 3.8-2.6 6.4-6 6.4s-6-2.6-6-6.4c0-4 2.4-7.6 6-7.6z"/><path d="M9.5 10.5h.01M14.5 10.5h.01M10.5 13.5c.9.8 2.1.8 3 0M8 20.5h8"/>'),
  settings: SVG('<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>'),
  messages: SVG('<path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-4 3.5V17H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/><path d="M8 10h8M8 13h5"/>'),
  locks: SVG('<rect x="5.5" y="10.5" width="13" height="9.5" rx="2"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5M12 14v2.5"/>'),
  key: SVG('<circle cx="8" cy="12" r="3.6"/><path d="M11.6 12H21M17 12v3.5M20 12v2.5"/>'),
  lovense: SVG('<path d="M12 20.5s-7-4.4-7-10a4 4 0 0 1 7-2.6 4 4 0 0 1 7 2.6c0 5.6-7 10-7 10z"/>'),
  xtoys: SVG('<path d="M7 17a5 5 0 0 1 10 0M12 12V4M9 7l3-3 3 3"/>'),
  news: SVG('<path d="M5 4h11l3 3v13H5z"/><path d="M8 9h8M8 12h8M8 15h5"/>'),
  tetris: SVG('<rect x="4" y="13.5" width="5.5" height="5.5" rx="1"/><rect x="9.5" y="13.5" width="5.5" height="5.5" rx="1"/><rect x="15" y="13.5" width="5.5" height="5.5" rx="1"/><rect x="9.5" y="8" width="5.5" height="5.5" rx="1"/><rect x="4" y="2.5" width="5.5" height="5.5" rx="1"/>'),
  arcade: SVG('<circle cx="12" cy="12" r="9"/><path d="M8 12h.01M10 10v4M15 10h.01M17 12h.01M14 15h.01"/>'),
  phone: SVG('<rect x="7" y="2.5" width="10" height="19" rx="2.6"/><path d="M10.5 18.5h3"/>'),
  home: SVG('<path d="M4 11l8-7 8 7v9h-5v-6h-6v6H4z"/>'),
  grid: SVG('<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/>'),
  finger: SVG('<path d="M7 5.500a8 8 0 0 1 13 6.500c0 2-.2 3.500-.6 5M4 9a8 8 0 0 0 .3 8M8 20c1-2 1.300-4.500 1.300-8a2.700 2.700 0 0 1 5.400 0c0 3.500-.6 6.500-1.800 9M12 12c0 4-.8 7-2 9"/>'),
  dock: SVG('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M14 5v14"/>'),
  lock: SVG('<rect x="6" y="11" width="12" height="9" rx="2"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>'),
};
const APPS = [
  { id: "store", name: "Store", badge: () => storeWaiting(appBadge) },
  { id: "messages", name: "Messages", badge: () => msgBadge() },
  { id: "remote", name: "Remote", badge: () => rcBadge() },
  { id: "pet", name: "Pet", badge: () => petBadge() },
  { id: "key", name: "Key", badge: () => keyBadge() },
  { id: "locks", name: "Locks", badge: () => 0 },
  { id: "news", name: "What's new", badge: () => newsBadge() },
  { id: "lovense", name: "Lovense", badge: () => 0 },
  { id: "xtoys", name: "XToys", badge: () => 0 },
  { id: "tetris", name: "Tetris", badge: () => 0 },
  { id: "arcade", name: "Arcade", badge: () => arcadeBadge() },
  { id: "settings", name: "Settings", badge: () => 0 },
];
const appBadge = (id) => { const a = APPS.find((x) => x.id === id); return a ? a.badge() : 0; };
const shown = () => APPS.filter((a) => installed(a.id));
const modeOf = () => (S.phoneMode === "dock" ? "dock" : "phone");

const CSS = `#pm-phone,#pm-phone-btn{--bg:#1d0e15;--bg2:#140910;--card:#211119;--card2:#2a1520;--ink:#f7e9ec;--muted:#d9bcc3;--dim:#a98893;--line:#4a2430;--line2:#5e2e3d;--pink:#f2b5c4;--rose:#c8566f;--wine:#7a2e44;--gold:#e8c86a;--red:#b44a5f;font:14px/1.4 'Hanken Grotesk',system-ui,sans-serif;color:var(--ink)}
#pm-phone *{box-sizing:border-box}
#pm-phone{position:fixed;right:16px;bottom:16px;width:min(332px,calc(100vw - 24px));height:min(660px,calc(100vh - 32px));z-index:2147483001;background:linear-gradient(170deg,#1b0b12,#090306);border-radius:44px;padding:8px;box-shadow:0 0 0 2px #3b1c28,inset 0 0 0 1px #633342,0 20px 60px #000d;transition:width .24s cubic-bezier(.22,1,.36,1),height .24s cubic-bezier(.22,1,.36,1),border-radius .24s cubic-bezier(.22,1,.36,1),padding .24s cubic-bezier(.22,1,.36,1);animation:pm-ph-in .22s ease-out}
#pm-phone.dock{width:min(410px,calc(100vw - 24px));height:min(470px,calc(100vh - 32px));border-radius:24px;padding:6px}
#pm-phone .ph-screen{position:relative;height:100%;border-radius:36px;overflow:hidden;display:flex;flex-direction:column;background:linear-gradient(168deg,#3a1526 0%,#1b0c13 54%,#0e0509 100%);transition:border-radius .24s cubic-bezier(.22,1,.36,1)}
#pm-phone.dock .ph-screen{border-radius:19px}
#pm-phone .ph-status{position:relative;flex:none;height:38px;display:flex;align-items:center;justify-content:space-between;padding:6px 16px 0;font:600 12px 'Hanken Grotesk',system-ui,sans-serif;color:#f5dbe1}
#pm-phone.dock .ph-status{height:36px;padding:2px 12px 0;background:#ffffff09;border-bottom:1px solid #ffffff14}
#pm-phone .ph-notch{position:absolute;left:50%;top:7px;transform:translateX(-50%);width:84px;height:21px;border-radius:12px;background:#090306}
#pm-phone.dock .ph-notch{display:none}
#pm-phone .ph-st-r{display:flex;align-items:center;gap:6px;z-index:1}
#pm-phone .ph-mode{all:unset;cursor:pointer;display:inline-flex;align-items:center;gap:4px;padding:3px 9px;border-radius:999px;background:#ffffff14;border:1px solid #ffffff22;color:#fff;font-size:11px;font-weight:600}
#pm-phone .ph-mode:hover,#pm-phone .ph-mode:focus-visible{border-color:var(--pink);background:#c8566f33}
#pm-phone .ph-mode svg{width:13px;height:13px}
#pm-phone .ph-view{position:relative;flex:1;min-height:0;display:flex;flex-direction:column}
#pm-phone .ph-home{flex:1;min-height:0;overflow:auto;padding:8px 18px 12px;display:flex;flex-direction:column;gap:14px}
#pm-phone.dock .ph-home{gap:10px;padding:10px 14px}
#pm-phone .ph-clock{padding-top:4px;display:flex;flex-direction:column}
#pm-phone.dock .ph-clock{flex-direction:row;align-items:baseline;justify-content:space-between;padding-top:0}
#pm-phone[data-mood=sweet] .ph-home,#pm-phone[data-mood=sweet] .ph-lock{background:radial-gradient(135% 65% at 50% 0%,#f2b5c452,transparent 72%)}
#pm-phone[data-mood=dirty] .ph-home,#pm-phone[data-mood=dirty] .ph-lock{background:radial-gradient(135% 65% at 50% 0%,#c8566f5e,transparent 72%)}
#pm-phone[data-mood=rough] .ph-home,#pm-phone[data-mood=rough] .ph-lock{background:radial-gradient(135% 65% at 50% 0%,#a8224280,transparent 72%)}
#pm-phone .ph-lock{position:relative;flex:1;min-height:0;overflow:auto;padding:10px 18px 14px;display:flex;flex-direction:column;align-items:center;gap:12px;text-align:center}
#pm-phone.dock .ph-lock{flex-direction:row;flex-wrap:wrap;align-items:center;justify-content:space-between;text-align:left;gap:10px}
#pm-phone .ph-ring-wrap{position:relative;width:96px;height:96px;display:grid;place-items:center;margin:4px 0;flex:none}
#pm-phone.dock .ph-ring-wrap{width:76px;height:76px;margin:0}
#pm-phone .ph-ring-halo{position:absolute;inset:-8px;border-radius:50%;background:radial-gradient(circle,#f2b5c42b 0%,#c8566f14 55%,transparent 75%);animation:pm-pulse 2.6s ease-in-out infinite}
#pm-phone .ph-ring{position:absolute;inset:0;border-radius:50%;border:2px solid #f2b5c499;box-shadow:0 0 24px #c8566f77,inset 0 0 16px #f2b5c43a;animation:pm-glow 2.2s ease-in-out infinite}
#pm-phone .ph-ring:after{content:"";position:absolute;inset:-6px;border-radius:50%;border:1.5px dashed #e8c86a77;animation:pm-spin 10s linear infinite}
#pm-phone .ph-ring-core{position:relative;width:56px;height:56px;border-radius:50%;display:grid;place-items:center;background:linear-gradient(145deg,#d6647e66,#3b1627cc);border:1.5px solid #f2b5c488;color:#fff;box-shadow:0 6px 18px #0008}
#pm-phone .ph-ring-core svg{width:24px;height:24px}
#pm-phone.unlocking .ph-ring{transform:scale(1.45);opacity:0;transition:transform .34s cubic-bezier(.16,1,.3,1),opacity .34s ease-out}
#pm-phone.unlocking .ph-ring-halo{transform:scale(1.65);opacity:0;transition:transform .34s ease-out,opacity .34s ease-out}
#pm-phone.unlocking .ph-lock{opacity:0;transform:translateY(-8px) scale(.97);transition:opacity .28s ease-out,transform .28s ease-out}
#pm-phone.unlocking .ph-screen{filter:brightness(1.14);transition:filter .3s ease}
#pm-phone .ph-dnd{color:#e8c86a;font-size:12px;width:100%}
#pm-phone .ph-notes{width:100%;display:flex;flex-direction:column;gap:8px;text-align:left}
#pm-phone.dock .ph-notes{flex:1;min-width:190px}
#pm-phone .ph-note{all:unset;display:block;cursor:pointer;background:#ffffff12;border:1px solid #ffffff18;border-radius:14px;padding:9px 12px;transition:border-color .15s,background .15s}
#pm-phone .ph-note:hover{border-color:#f2b5c466;background:#ffffff1c}
#pm-phone .ph-note:focus-visible,#pm-phone .ph-unlock:focus-visible{outline:2px solid #f2b5c4;outline-offset:2px}
#pm-phone .ph-note b{display:block;color:#fff;font-size:12px}
#pm-phone .ph-note span,#pm-phone .ph-none{color:var(--muted);font-size:13px}
#pm-phone .ph-unlock{all:unset;cursor:pointer;width:100%;margin-top:auto;text-align:center;padding:10px 14px;border-radius:15px;border:1.5px solid var(--pink);background:linear-gradient(145deg,#c8566f44,#7a2e4444);color:#fff;font-weight:600;box-shadow:0 0 18px #c8566f2b;transition:background .15s,transform .12s,box-shadow .15s}
#pm-phone .ph-unlock:hover{background:linear-gradient(145deg,#c8566f66,#7a2e4466);box-shadow:0 0 24px #f2b5c444;transform:translateY(-1px)}
#pm-phone .ph-clock b{display:block;font:700 44px/1 'Bricolage Grotesque','Hanken Grotesk',system-ui,sans-serif;color:#fff;letter-spacing:-.02em}
#pm-phone.dock .ph-clock b{font-size:28px}
#pm-phone .ph-clock span{color:var(--muted);font-size:13px}
#pm-phone .ph-quick{display:flex;gap:6px;flex-wrap:wrap}
#pm-phone .ph-qbtn{all:unset;position:relative;cursor:pointer;flex:1;min-width:74px;display:flex;align-items:center;justify-content:center;gap:6px;padding:7px 10px;border-radius:14px;background:#ffffff12;border:1px solid #ffffff18;color:#fff;font-size:12px;font-weight:600;transition:border-color .15s,background .15s}
#pm-phone .ph-qbtn:hover,#pm-phone .ph-qbtn:focus-visible{border-color:var(--pink);background:#ffffff20}
#pm-phone .ph-card{background:#ffffff0e;border:1px solid #ffffff16;border-radius:18px;padding:11px 14px;display:flex;flex-direction:column;gap:4px;font-size:13px}
#pm-phone .ph-card div{display:flex;justify-content:space-between;gap:10px}
#pm-phone .ph-card span{color:var(--dim)}#pm-phone .ph-card b{color:var(--ink);font-weight:600;text-align:right}
#pm-phone .ph-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:14px 6px}
#pm-phone.dock .ph-grid{grid-template-columns:repeat(6,1fr);gap:10px 4px}
#pm-phone .ph-app{all:unset;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:6px;font-size:12px;color:var(--muted)}
#pm-phone .ph-ico{position:relative;width:54px;height:54px;border-radius:16px;display:grid;place-items:center;color:#fff;box-shadow:0 6px 14px #0008,inset 0 1px 0 #ffffff30;transition:transform .12s}
#pm-phone .ph-app:hover .ph-ico,#pm-phone .ph-app:focus-visible .ph-ico{transform:translateY(-2px) scale(1.04)}
#pm-phone .ph-app:focus-visible{outline:2px solid var(--pink);outline-offset:3px;border-radius:12px}
#pm-phone .ph-ico svg{width:28px;height:28px}
#pm-phone .ph-app[data-app=store] .ph-ico{background:linear-gradient(145deg,#f2b5c4,#9a4a78)}
#pm-phone .st-h{margin:12px 0 2px;font:600 11px 'Hanken Grotesk',system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:var(--dim)}
#pm-phone .st-app{display:flex;gap:12px;align-items:flex-start}
#pm-phone .st-app .st-ico{all:unset;flex:none;width:46px;cursor:pointer}
#pm-phone .st-app .st-ico .ph-ico{width:46px;height:46px;border-radius:13px}
#pm-phone .st-t{min-width:0;flex:1}
#pm-phone .st-t small{display:block;color:var(--muted);margin-bottom:6px}
#pm-phone .st-w{color:var(--gold);font-weight:600}
#pm-phone .ph-app[data-app=messages] .ph-ico{background:linear-gradient(145deg,#e6a95e,#a8583a)}
#pm-phone .ph-app[data-app=remote] .ph-ico{background:linear-gradient(145deg,#e0728c,#8d3550)}
#pm-phone .ph-app[data-app=pet] .ph-ico{background:linear-gradient(145deg,#8fd0a8,#3f8a73)}
#pm-phone .ph-app[data-app=key] .ph-ico{background:linear-gradient(145deg,#e8c86a,#a8782e)}
#pm-phone .lk-opts{margin:4px 0 4px 16px;padding:0;font-size:12px;color:var(--soft,#c9a9b8)}#pm-phone .lk-opts li{margin:1px 0}
#pm-phone .ph-app[data-app=locks] .ph-ico{background:linear-gradient(145deg,#e3c36b,#9a7424)}
#pm-phone .ph-app[data-app=news] .ph-ico{background:linear-gradient(145deg,#8fd3b6,#3f8f74)}
#pm-phone .ph-app[data-app=lovense] .ph-ico{background:linear-gradient(145deg,#f08aa8,#b02a5a)}
#pm-phone .ph-app[data-app=xtoys] .ph-ico{background:linear-gradient(145deg,#8fd0e0,#2f7f9a)}
#pm-phone .ph-body input{font:13px 'Hanken Grotesk',system-ui,sans-serif;color:var(--ink);background:#150910;border:1px solid var(--line);border-radius:999px;padding:5px 11px;width:58%;margin:3px 4px 0 0}
#pm-phone .ph-app[data-app=tetris] .ph-ico{background:linear-gradient(145deg,#7fa6ea,#3f5fa0)}
#pm-phone .ph-app[data-app=arcade] .ph-ico{background:linear-gradient(145deg,#ec7595,#8b3659)}
#pm-phone .ph-app[data-app=settings] .ph-ico{background:linear-gradient(145deg,#7d5a8c,#3d2447)}
#pm-phone .ph-bd,#pm-phone-btn .ph-bd{position:absolute;top:-5px;right:-5px;min-width:19px;height:19px;padding:0 5px;border-radius:10px;background:#e8c86a;color:#2a1018;font:700 11px/19px 'Hanken Grotesk',system-ui,sans-serif;text-align:center;box-shadow:0 0 0 2px #1d0e15}
#pm-phone .ph-bar{flex:none;display:flex;align-items:center;gap:8px;padding:4px 14px 8px;border-bottom:1px solid #ffffff10}
#pm-phone .ph-bar b{flex:1;text-align:center;font:700 16px 'Bricolage Grotesque','Hanken Grotesk',system-ui,sans-serif;color:#fff}
#pm-phone .ph-back{all:unset;cursor:pointer;color:var(--pink);font-weight:600;font-size:14px;min-width:56px;padding:2px 0}
#pm-phone .ph-sp{min-width:56px}
#pm-phone .ph-body{flex:1;min-height:0;overflow:auto;padding:8px 16px 14px;display:flex;flex-direction:column;gap:10px}
#pm-phone .ph-home,#pm-phone .ph-body{scrollbar-width:thin;scrollbar-color:var(--rose) transparent}
#pm-phone .ph-body .rc-s{border-top:1px solid var(--line);padding-top:10px}
#pm-phone .ph-body .rc-s h4{margin:0 0 6px;font-size:14px;color:#fff}
#pm-phone small{display:block;color:var(--dim)}
#pm-phone .rc-t{margin-left:6px;color:var(--gold);font-size:12px}
#pm-phone .ph-body button{font:600 13px 'Hanken Grotesk',system-ui,sans-serif;color:var(--ink);background:#2e1520;border:1px solid var(--line);border-radius:999px;padding:5px 11px;margin:3px 4px 0 0;cursor:pointer}
#pm-phone .ph-body button:hover{border-color:var(--pink)}
#pm-phone .ph-body button:disabled,#pm-phone .ph-body button.dim{opacity:.5}
#pm-phone .ph-body button.red{color:#ffc2c2;border-color:var(--red)}
#pm-phone .ph-pill{all:unset;cursor:pointer;flex:none;display:block;height:22px;position:relative}
#pm-phone .ph-pill:after{content:"";position:absolute;left:50%;top:9px;transform:translateX(-50%);width:104px;height:4px;border-radius:3px;background:#f7e9ec66}
#pm-phone .ph-pill:hover:after{background:#f7e9ecaa}
#pm-phone-btn{all:unset;position:fixed;z-index:2147483000;width:46px;height:46px;border-radius:50%;display:grid;place-items:center;cursor:grab;touch-action:none;color:#fff;background:linear-gradient(145deg,#c8566f,#6b2740);box-shadow:0 6px 18px #000a,inset 0 1px 0 #ffffff40;opacity:.82;transition:opacity .15s,transform .15s;font:14px/1.4 'Hanken Grotesk',system-ui,sans-serif}
#pm-phone-btn:hover{opacity:1;transform:scale(1.06)}
#pm-phone-btn:focus-visible{outline:2px solid #f2b5c4;outline-offset:2px}
#pm-phone-btn svg{width:24px;height:24px}
@keyframes pm-ph-in{from{opacity:0;transform:translateY(10px) scale(.98)}to{opacity:1;transform:none}}
@keyframes pm-glow{0%,100%{transform:scale(1);opacity:.85}50%{transform:scale(1.08);opacity:1}}
@keyframes pm-pulse{0%,100%{transform:scale(.94);opacity:.55}50%{transform:scale(1.14);opacity:.95}}
@keyframes pm-spin{from{transform:rotate(0)}to{transform:rotate(360deg)}}
#pm-phone .ph-screen{background:radial-gradient(90% 45% at 15% 25%,#5b2a8a66,transparent 70%),radial-gradient(80% 40% at 100% 62%,#c8305a55,transparent 70%),#100a16}
#pm-phone[data-mood] .ph-home,#pm-phone[data-mood] .ph-lock{background:none}
#pm-phone .ph-ring-wrap{width:150px;height:150px;margin:auto 0}
#pm-phone.dock .ph-ring-wrap{width:80px;height:80px;margin:0}
#pm-phone .ph-ring{border:3px solid transparent;background:linear-gradient(#150c1e,#150c1e) padding-box,linear-gradient(120deg,#a678ff,#ff5c7a) border-box;box-shadow:-10px 0 34px #8b5cf699,10px 0 34px #ff4d6d88}
#pm-phone .ph-ring:after{inset:-14px;border:1px solid #c79bff44;animation:none}
#pm-phone .ph-ring-core{width:90px;height:90px;background:none;border:0;box-shadow:none}
#pm-phone .ph-ring-core svg{width:58px;height:58px;color:#e9b8e0}
#pm-phone .ph-note,#pm-phone .ph-card,#pm-phone .ph-fold{background:#ffffff0f;border:1px solid #ffffff1f;border-radius:16px;backdrop-filter:blur(12px)}
#pm-phone .ph-slide{all:unset;position:relative;box-sizing:border-box;width:100%;height:52px;flex:none;margin-top:auto;padding:4px;border-radius:99px;background:#ffffff14;border:1px solid #ffffff22;cursor:grab;touch-action:none;text-align:center}
#pm-phone .ph-slide span{line-height:42px;color:#e8dcea}
#pm-phone .ph-knob{position:absolute;left:4px;top:4px;width:42px;height:42px;border-radius:50%;background:linear-gradient(135deg,#a678ff,#ff5c7a);font:400 26px/40px system-ui;color:#fff;font-style:normal;box-shadow:0 0 16px #c06cf0aa}
#pm-phone .ph-slide:focus-visible{outline:2px solid var(--pink)}
#pm-phone .ph-head{display:flex;justify-content:space-between;align-items:center;text-align:left}
#pm-phone .ph-head b{display:block;font-size:30px;line-height:1.1}
#pm-phone .ph-head span{color:var(--muted);font-size:12px}
#pm-phone .ph-live{font:600 11px system-ui;padding:4px 10px;border-radius:99px;background:#1f9d5533;color:#7ee2a8;border:1px solid #7ee2a855}
#pm-phone .ph-live.off{color:#e8c86a;background:#e8c86a22;border-color:#e8c86a55}
#pm-phone .ph-card{flex:none}
#pm-phone h5,#pm-phone summary span{margin:0 0 4px;font:600 11px system-ui;letter-spacing:.06em;text-transform:uppercase;color:var(--dim)}
#pm-phone .ph-macs{display:flex;gap:8px}
#pm-phone .ph-mac{all:unset;position:relative;flex:1;display:flex;flex-direction:column;align-items:center;gap:3px;padding:9px 0;border-radius:12px;background:#ffffff10;border:1px solid #ffffff1c;cursor:pointer;font-size:11px;transition:transform .12s,box-shadow .12s}
#pm-phone .ph-mac svg{width:24px;height:24px}
#pm-phone .ph-mac:hover,#pm-phone .ph-mac:focus-visible{box-shadow:0 0 14px #a678ff88;border-color:#a678ff}
#pm-phone .ph-mac:active{transform:scale(.93)}
#pm-phone .ph-range{display:flex;align-items:center;gap:10px}
#pm-phone .ph-range input{flex:1;accent-color:#c56be0}
#pm-phone .ph-fold{flex:none;padding:10px 14px}
#pm-phone summary{display:flex;justify-content:space-between;gap:10px;cursor:pointer;list-style:none}
#pm-phone summary b:after{content:" ⌄";color:var(--dim)}
#pm-phone .ph-fold div{padding-top:8px;color:var(--muted);font-size:13px}
#pm-phone .ph-go{all:unset;cursor:pointer;color:#d7b3ff;font-weight:600}
#pm-phone .ph-title{margin:4px 0}
#pm-phone .ph-nav{flex:none;display:flex;border-top:1px solid #ffffff18;background:#0006}
#pm-phone .ph-nav button{all:unset;position:relative;flex:1;display:flex;flex-direction:column;align-items:center;padding:7px 0 2px;cursor:pointer;color:var(--dim);font-size:10px;border-top:2px solid transparent}
#pm-phone .ph-nav button.on{color:#fff;border-top-color:#b37bff}
#pm-phone .ph-nav button:focus-visible{outline:2px solid var(--pink)}
#pm-phone .ph-nav svg{width:21px;height:21px}
@media (prefers-reduced-motion:reduce){#pm-phone *,#pm-phone-btn{transition:none!important;animation:none!important}}`;

let pbox = null, btn = null, app = "home", lastHome = "", drag = null, lastRemote = "", lastAsk = 0, unlockT = 0;
function askAround() { if (Date.now() - lastAsk > 20000) { lastAsk = Date.now(); try { hello(true); } catch (e) { /* not in a room */ } } }
const clock = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const dateLine = () => new Date().toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
const badgeHtml = (n) => (n > 0 ? `<i class="ph-bd">${n > 9 ? "9+" : n}</i>` : "");

const open = new Set();
const macro = (id) => { const a = APPS.find((x) => x.id === id); return `<button class="ph-mac" data-app="${id}">${ICON[id]}${badgeHtml(a.badge())}<span>${esc(a.name)}</span></button>`; };
const fold = (id, title, line, body) => `<details class="ph-fold" data-fold="${id}" ${open.has(id) ? "open" : ""}><summary><span>${title}</span><b>${esc(line)}</b></summary><div>${body}</div></details>`;
const go = (id, text) => (installed(id) ? `<button class="ph-go" data-app="${id}">${text}</button>` : "");
function homeHtml() {
  let want = "-"; try { want = desire().name; } catch (e) { /* not in game yet */ }
  const macros = ["remote", "messages", "key", "locks"].filter(installed).map(macro).join("");
  const live = S.irlOn && (S.irlLov || S.irlXt), cap = Math.min(100, Math.max(10, Number(S.irlCap) || 50));
  const slider = live ? `<div class="ph-card"><h5>Real toy limit</h5><label class="ph-range"><input type="range" data-cap="1" min="10" max="100" step="5" value="${cap}" aria-label="Strongest real toy level"><b>${cap}%</b></label></div>` : "";
  return `<div class="ph-home"><div class="ph-head"><div><b class="ph-time">${esc(clock())}</b><span>${esc(dateLine())}</span></div><i class="ph-live${dndOn() ? " off" : ""}">${dndOn() ? "Do not disturb" : "Available"}</i></div>
    ${macros ? `<div class="ph-card"><h5>Quick actions</h5><div class="ph-macs">${macros}</div></div>` : ""}${slider}
    ${fold("desire", "Desire", want, "How worked up you are right now.")}
    ${fold("remote", "Remote", remoteLine(), go("remote", "Open Remote") || "Install Remote from the Store.")}
    ${fold("key", "Key", keyLine(), go("key", "Open Key") || "Install Key from the Store.")}</div>`;
}
function appsHtml() {
  const apps = shown().map((a) => `<button class="ph-app" data-app="${a.id}" aria-label="${esc(a.name)}${a.badge() ? ", " + a.badge() + " waiting" : ""}"><span class="ph-ico">${ICON[a.id]}${badgeHtml(a.badge())}</span>${esc(a.name)}</button>`).join("");
  return `<div class="ph-home"><h4 class="ph-title">All apps</h4><div class="ph-grid">${apps}</div></div>`;
}
function navHtml() {
  const tab = (id, icon, name, n) => `<button ${id === "home" ? 'data-home="1"' : id === "apps" ? 'data-nav="apps"' : `data-app="${id}"`} class="${app === id ? "on" : ""}" aria-label="${name}">${ICON[icon]}${badgeHtml(n)}<span>${name}</span></button>`;
  const rest = shown().filter((a) => a.id !== "remote" && a.id !== "messages").reduce((n, a) => n + (Number(a.badge()) || 0), 0);
  return `<nav class="ph-nav">${tab("home", "home", "Home", 0)}${tab("remote", "remote", "Remote", rcBadge())}${tab("messages", "messages", "Messages", msgBadge())}${tab("apps", "grid", "Apps", rest)}</nav>`;
}
const NOTE_TXT = { messages: (n) => n + " new message" + (n === 1 ? "" : "s"), remote: () => "Someone is asking to use your remote", pet: () => "Your pet needs you", key: () => "Your key timer has run out", news: () => "A new version is listed in What's new" };
function lockHtml() {
  const rows = shown().filter((a) => a.badge() > 0).map((a) => { const n = a.badge(), t = NOTE_TXT[a.id] ? NOTE_TXT[a.id](n) : a.name + ": " + n + " waiting"; return `<button class="ph-note" data-app="${a.id}"><b>${esc(a.name)}</b><span>${esc(t)}</span></button>`; }).join("");
  return `<div class="ph-lock"><div class="ph-clock"><b class="ph-time">${esc(clock())}</b><span>${esc(dateLine())}</span></div>
    <div class="ph-ring-wrap" aria-hidden="true"><span class="ph-ring-halo"></span><span class="ph-ring"></span><span class="ph-ring-core">${ICON.finger}</span></div>
    ${dndOn() ? `<div class="ph-dnd">Do not disturb</div>` : ""}
    <div class="ph-notes">${rows || `<div class="ph-none">Nothing new</div>`}</div><button class="ph-slide" data-unlock="1" aria-label="Unlock"><i class="ph-knob">›</i><span>Slide to unlock</span></button></div>`;
}
const wall = () => (S.phoneWall === false ? "" : ["sweet", "dirty", "rough"].includes(S.mood) ? S.mood : "dirty");
function appBody() {
  if (app === "store") return { title: "Store", html: storeBody({ esc, icon: (id) => ICON[id] || "", badge: appBadge }) };
  if (app === "messages") return { title: msgTitle(), html: msgBody(), foot: msgFoot(), back: msgBack() };
  if (app === "pet") return { title: petTitle(), html: petBody() };
  if (app === "key") return { title: keyTitle(), html: keyBody() };
  if (app === "locks") return { title: "Playmate Locks", html: locksBody() };
  if (app === "news") return { title: newsTitle(), html: newsBody() };
  if (app === "lovense") return { title: "Lovense", html: irlBody("lov") };
  if (app === "xtoys") return { title: "XToys", html: irlBody("xt") };
  if (app === "tetris") return { title: tetrisTitle(), html: tetrisBody() };
  if (app === "arcade") return { title: arcadeTitle(), html: arcadeBody(), back: arcadeBack() };
  if (app === "remote") return { title: "Remote", html: `<div id="pm-remote">${remoteBody()}</div>` };
  return { title: "", html: "" };
}
function phoneHtml() {
  let view;
  if (app === "home") view = homeHtml();
  else if (app === "lock") view = lockHtml();
  else if (app === "apps") view = appsHtml();
  else { const a = appBody(); view = `<div class="ph-bar"><button class="ph-back" ${a.back ? a.back.attr : 'data-home="1"'}>${esc(a.back ? a.back.label : "‹ Home")}</button><b>${esc(a.title)}</b><span class="ph-sp"></span></div><div class="ph-body">${a.html}</div>${a.foot || ""}`; }
  const md = modeOf();
  return `<div class="ph-screen"><div class="ph-status"><span class="ph-time">${esc(clock())}</span><i class="ph-notch"></i><div class="ph-st-r"><button type="button" class="ph-mode" data-mode="1" title="Switch between Phone and Companion Dock">${ICON.dock}<span>${md === "dock" ? "Phone" : "Dock"}</span></button></div></div>
    <div class="ph-view">${view}</div>${app === "lock" || msgInThread() && app === "messages" || app === "tetris" || app === "arcade" ? "" : navHtml()}<button class="ph-pill" ${["home", "lock", "apps"].includes(app) ? 'data-close="1" aria-label="Close phone"' : 'data-home="1" aria-label="Home"'}></button></div>`;
}
function drawPhone() {
  if (pbox) {
    const keep = pbox.querySelector(".ph-body"), top = keep ? keep.scrollTop : 0, atBottom = keep ? keep.scrollHeight - keep.scrollTop - keep.clientHeight < 40 : true;
    const drafts = ["pm-msg-in", "pm-nick-in"].map((id) => { const el = pbox.querySelector("#" + id); return el ? { id, v: el.value, th: el.dataset.th, focus: document.activeElement === el, s: el.selectionStart, e: el.selectionEnd } : null; }).filter(Boolean);
    const html = phoneHtml(); pbox.dataset.mood = wall();
    pbox.classList.toggle("dock", modeOf() === "dock");
    pbox.innerHTML = html; if (app === "tetris") tetrisMount(pbox); else tetrisStop(); if (app === "arcade") arcadeMount(pbox); else arcadeStop(); lastHome = ["home", "lock", "apps"].includes(app) ? html.replace(/<(b|span) class="ph-time">[^<]*</g, "<") : "";
    const b = pbox.querySelector(".ph-body"); if (b) b.scrollTop = app === "messages" && msgInThread() && (msgStick() || atBottom) ? b.scrollHeight : top;
    for (const dr of drafts) { const ni = pbox.querySelector("#" + dr.id); if (ni && ni.dataset.th === dr.th) { ni.value = dr.v; if (dr.focus && !ni.disabled) { ni.focus(); try { ni.setSelectionRange(dr.s, dr.e); } catch (x) { /* fine */ } } } }
  }
  syncBadge();
}
function triggerUnlock(targetApp) {
  if (!pbox || app !== "lock") { app = targetApp || "home"; drawPhone(); return; }
  clearTimeout(unlockT);
  pbox.classList.add("unlocking");
  unlockT = setTimeout(() => {
    if (!pbox) return;
    pbox.classList.remove("unlocking");
    app = targetApp ? route(targetApp) : "home";
    if (app === "messages") msgOpened();
    if (app === "remote") askAround();
    drawPhone();
  }, 240);
}
function slide(e) {
  const track = e.target.closest(".ph-slide"); if (!track) return;
  const knob = track.querySelector(".ph-knob"), x0 = e.clientX, max = track.clientWidth - knob.offsetWidth - 8;
  let x = 0;
  const move = (m) => { x = Math.min(max, Math.max(0, m.clientX - x0)); knob.style.transform = `translateX(${x}px)`; };
  const end = () => { for (const [n, f] of on) window.removeEventListener(n, f); if (x > max * 0.75) triggerUnlock("home"); else knob.style.transform = ""; };
  const on = [["pointermove", move], ["pointerup", end], ["pointercancel", end]];
  for (const [n, f] of on) window.addEventListener(n, f);
}
function onPhoneClick(e) {
  const el = e.target.closest("button"); if (!el) return;
  if (el.dataset.nav) { storeLeave(); locksLeave(); app = "apps"; drawPhone(); return; }
  if (el.dataset.unlock) { if (!e.detail) triggerUnlock("home"); return; }
  if (el.dataset.mode) { S.phoneMode = modeOf() === "dock" ? "phone" : "dock"; save(); drawPhone(); return; }
  if (el.dataset.arc) { arcadeClick(el.dataset, pbox, drawPhone); return; }
  if (el.dataset.tet) { tetrisClick(e, el.dataset); return; }
  if (el.dataset.close) { closePhone(); return; }
  if (el.dataset.home) { app = "home"; drawPhone(); return; }
  if (el.dataset.msg) { msgClick(el.dataset); return; }
  if (el.dataset.gt) { gtClick(el.dataset); return; }
  if (el.dataset.kt) { keyClick(el.dataset); return; }
  if (el.dataset.nw) { newsClick(el.dataset); return; }
  if (el.dataset.lk) { locksClick(el.dataset, drawPhone); return; }
  if (el.dataset.irl) { irlClick(el.dataset, app); return; }
  if (el.dataset.kl) { klockClick(el.dataset); return; }
  if (el.dataset.pet) { petClick(el.dataset); drawPhone(); return; }
  if (el.dataset.app === "settings") { closePhone(); openPage(); return; }
  if (el.dataset.st) { storeClick(el.dataset, drawPhone); return; }
  if (el.dataset.app) { if (app === "store" && el.dataset.app !== "store") storeLeave(); if (app === "locks" && el.dataset.app !== "locks") locksLeave(); if (app === "lock") { triggerUnlock(el.dataset.app); return; } app = route(el.dataset.app); if (app === "messages") msgOpened(); if (app === "remote") askAround(); drawPhone(); return; }
  if (el.dataset.do === "skPause" || el.dataset.do === "skOk") safetyClick(el.dataset.do);
  else if (el.dataset.do) rcDo(el.dataset);
}
function ensureStyle() {
  if (!document.getElementById("pm-phone-style")) { const s = document.createElement("style"); s.id = "pm-phone-style"; s.textContent = CSS; document.head.appendChild(s); }
  if (S.pageFonts !== false && !document.getElementById("pm-fonts")) {
    const l = document.createElement("link"); l.id = "pm-fonts"; l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700&family=Hanken+Grotesk:wght@400;500;600&display=swap";
    document.head.appendChild(l);
  }
}
const route = (id) => { if (installed(id)) return id; setHint(id); return "store"; };
function openPhone(which) {
  app = which && APPS.some((a) => a.id === which) ? route(which) : !pbox && S.phoneLock !== false ? "lock" : "home";
  if (app === "messages") msgOpened();
  if (app === "remote") askAround();
  if (pbox) { drawPhone(); return; }
  ensureStyle();
  pbox = document.createElement("div"); pbox.id = "pm-phone"; pbox.setAttribute("role", "dialog"); pbox.setAttribute("aria-label", "Playmates phone");
  pbox.addEventListener("click", onPhoneClick);
  pbox.addEventListener("keydown", (e) => { if (app === "tetris" && tetrisKey(e)) { e.preventDefault(); return; } if (app === "arcade" && arcadeKey(e, pbox, drawPhone)) return; if (e.key === "Enter" && e.target && (e.target.id === "pm-msg-in" || e.target.id === "pm-nick-in") && !e.isComposing) { e.preventDefault(); msgEnter(e.target.id); } else if (e.key === "Enter" && e.target && e.target.id === "pm-irl-in" && !e.isComposing) { e.preventDefault(); irlClick({ irl: "save", k: e.target.dataset.irlIn }, app); } else if (e.key === "Enter" && e.target && e.target.id === "pm-kl-pin" && !e.isComposing) { e.preventDefault(); klockClick({ kl: "code" }); } else if (e.key === "Enter" && e.target && e.target.id === "pm-pet-name" && !e.isComposing) { e.preventDefault(); petClick({ pet: "adopt" }); drawPhone(); } });
  pbox.addEventListener("toggle", (e) => { const id = e.target.dataset.fold; if (!id) return; if (e.target.open) open.add(id); else open.delete(id); }, true);
  pbox.addEventListener("input", (e) => { if (e.target.dataset.cap) e.target.nextElementSibling.textContent = e.target.value + "%"; });
  pbox.addEventListener("change", (e) => { if (e.target.dataset.cap) irlClick({ irl: "cap", n: e.target.value }, "lovense"); });
  pbox.addEventListener("pointerdown", slide);
  arcadeNotify(() => { if (pbox && app === "arcade") drawPhone(); });
  for (const ev of ["keydown", "keyup", "wheel"]) pbox.addEventListener(ev, (e) => e.stopPropagation());
  document.body.appendChild(pbox); drawPhone(); placeButton();
}
function closePhone() { clearTimeout(unlockT); tetrisStop(); arcadeStop(); if (pbox) { pbox.remove(); pbox = null; lastHome = ""; } placeButton(); }

function btnPos() {
  const p = S.phoneBtnPos, w = window.innerWidth, h = window.innerHeight, sz = 46, M = 12;
  const fx = Array.isArray(p) && Number.isFinite(p[0]) ? p[0] : 1, fy = Array.isArray(p) && Number.isFinite(p[1]) ? p[1] : 0.72;
  return [Math.round(Math.min(Math.max(0, fx), 1) * Math.max(0, w - sz - 2 * M)) + M, Math.round(Math.min(Math.max(0, fy), 1) * Math.max(0, h - sz - 2 * M)) + M];
}
function placeButton() {
  if (!btn) return;
  const [x, y] = btnPos(); btn.style.left = x + "px"; btn.style.top = y + "px"; btn.style.display = pbox ? "none" : "";
}
function syncBadge() {
  if (!btn) return;
  const n = shown().reduce((s, a) => s + (Number(a.badge()) || 0), 0);
  btn.innerHTML = ICON.phone + badgeHtml(n); btn.setAttribute("aria-label", "Open the phone" + (n ? ", " + n + " waiting" : ""));
}
function makeButton() {
  ensureStyle();
  btn = document.createElement("button"); btn.id = "pm-phone-btn"; btn.type = "button"; btn.title = "Playmates phone (drag to move)";
  btn.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY, moved: false, id: e.pointerId }; try { btn.setPointerCapture(e.pointerId); } catch (x) { /* fine */ } });
  btn.addEventListener("pointermove", (e) => {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 6) return;
    drag.moved = true; btn.style.cursor = "grabbing";
    btn.style.left = Math.min(Math.max(12, e.clientX - 23), window.innerWidth - 58) + "px"; btn.style.top = Math.min(Math.max(12, e.clientY - 23), window.innerHeight - 58) + "px";
  });
  btn.addEventListener("pointerup", () => {
    const d = drag; drag = null; btn.style.cursor = "";
    if (!d) return;
    if (d.moved) { const r = btn.getBoundingClientRect(); S.phoneBtnPos = [Math.min(1, Math.max(0, (r.left - 12) / Math.max(1, window.innerWidth - 70))), Math.min(1, Math.max(0, (r.top - 12) / Math.max(1, window.innerHeight - 70)))]; save(); placeButton(); return; }
    if (pbox) closePhone(); else openPhone("home");
  });
  btn.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (pbox) closePhone(); else openPhone("home"); } });
  btn.addEventListener("pointercancel", () => { drag = null; btn.style.cursor = ""; });
  document.body.appendChild(btn); syncBadge(); placeButton();
}
function phoneSync() {
  if (!document.body) return;
  const petChanged = petTick(), keyChanged = keyTick();
  const want = S.phoneBtn !== false;
  if (want && !btn) makeButton();
  else if (!want && btn) { btn.remove(); btn = null; }
  if (btn) { placeButton(); syncBadge(); }
  if (pbox && app === "pet" && petChanged) drawPhone();
  if (pbox && app === "key" && keyChanged) drawPhone();
  if (pbox && app === "remote") { const sg = remoteSig(); if (sg !== lastRemote) { lastRemote = sg; drawPhone(); } }
  if (pbox) {
    for (const t of pbox.querySelectorAll(".ph-time")) t.textContent = clock();
    if (pbox.dataset.mood !== wall()) pbox.dataset.mood = wall();
    if (["home", "lock", "apps"].includes(app)) { const html = phoneHtml().replace(/<(b|span) class="ph-time">[^<]*</g, "<"); if (html !== lastHome) drawPhone(); }
  }
}
const phoneState = () => ({ open: !!pbox, app });
export { openPhone, closePhone, drawPhone, phoneSync, phoneState };
