// Playmates items (0.16): the cock milker as a real game asset. Against the fake game's small asset system:
// it registers once, the game's picture requests get our pictures, it can be worn and taken off, wearing it gives Milk and
// Empty jar, the Line it up buttons redraw it, /pm item works, and a game with no AssetAdd just says so.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
try {
  console.log("Items: Bob has a cock; Tom's game has no AssetAdd");
  const B = await load(browser, { player: { mn: 2, name: "Bob", pussy: "Penis", pron: "HeHim", flat: true } });
  await B.pg.setViewportSize({ width: 1100, height: 800 });
  const bob = (fn, a) => B.pg.evaluate(fn, a);
  await B.pg.waitForTimeout(6500);

  // 1. registered, once, with our description
  check(await bob(() => window.__ADDED.length === 1 && window.__ADDED[0].Name === "BnbMilker"), "the item is registered once");
  check(await bob(() => { const a = AssetGet("Female3DCG", "ItemPenis", "BnbMilker"); return !!a && a.Description === "Cock Milker"; }), "it's in the penis slot (ItemPenis, with the cages and cock rings) and has a name");
  check(await bob(() => !AssetGet("Female3DCG", "ItemVulva", "BnbMilker")), "and not in the vulva slot");
  check(await bob(() => window.__INV.length === 1 && window.__INV[0][0] === "BnbMilker" && window.__INV[0][1] === "ItemPenis" && window.__INV[0][2] === false && Player.Inventory.some((i) => i.Name === "BnbMilker")), "it's in your item menu, added locally only (nothing pushed to your account)");

  check(await bob(() => AssetGet("Female3DCG", "ItemPenis", "BnbMilker").Priority === 60), "it draws over clothes by default (high draw priority)");

  // 2. the game asks for its picture and gets ours
  const pic = (path) => bob((p) => new Promise((res) => { const i = new Image(); i.onload = () => res({ src: i.src.slice(0, 22), w: i.naturalWidth, h: i.naturalHeight, url: i.src }); i.onerror = () => res({ src: i.src.slice(0, 22), w: 0, h: 0, url: i.src }); i.src = p; }), path);
  const worn1 = await pic("Assets/Female3DCG/ItemPenis/BnbMilker.png"), prev = await pic("Assets/Female3DCG/ItemPenis/Preview/BnbMilker.png");
  check(worn1.src === "data:image/png;base64," && worn1.w === 500 && worn1.h === 1000, "the worn picture is a 500 x 1000 PNG", worn1.src + " " + worn1.w + "x" + worn1.h);
  check(prev.src === "data:image/png;base64," && prev.w === 100 && prev.h === 100, "the menu icon is a 100 x 100 PNG", prev.w + "x" + prev.h);
  check(await bob((u) => new Promise((res) => { const i = new Image(); i.onload = () => { const c = document.createElement("canvas"); c.width = 500; c.height = 1000; const g = c.getContext("2d"); g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, 500, 1000).data; let n = 0, edge = 0; for (let k = 3; k < d.length; k += 4) if (d[k] > 0) n++; for (let x = 0; x < 500; x++) if (d[(5 * 500 + x) * 4 + 3] > 0) edge++; res(n > 5000 && edge === 0); }; i.src = u; }), worn1.url), "the picture has the machine painted in it, and the rest is transparent");
  const other = await pic("Assets/Female3DCG/ItemPenis/Other.png");
  check(/Other\.png$/.test(other.url), "other pictures are left alone", other.url);

  await bob(() => { BnBPlaymates.openPage(); document.querySelector('#pm-nav button[data-tab="items"]').click(); });
  check(await bob(() => /pictures drawn as data addresses/.test(document.querySelector("#pm-body").innerText)), "the Details say the pictures were drawn and how");
  check(await bob(() => { const im = [...document.querySelectorAll("#pm-body .pm-card img")]; return im.length === 2 && im.every((i) => i.complete && i.naturalWidth > 0); }), "the Items page shows both pictures (the same ones the game gets)");
  check(await bob(() => /Preview\/BnbMilker\.png/.test(document.querySelector("#pm-body").innerText) && !/not matched/.test(document.querySelector("#pm-body").innerText)), "and lists the addresses the game asked for");
  await bob(() => new Promise((r) => { const i = new Image(); i.onerror = i.onload = r; i.src = "Assets/Female3DCG/ItemPenis/BnbMilker_Odd.jpg"; }));
  await bob(() => { document.querySelector('#pm-nav button[data-tab="overview"]').click(); document.querySelector('#pm-nav button[data-tab="items"]').click(); });
  check(await bob(() => /BnbMilker_Odd\.jpg \(not matched!\)/.test(document.querySelector("#pm-body").innerText)), "an address we don't recognise is flagged");

  // 3. wear it from the Items page
  await bob(() => { BnBPlaymates.openPage(); document.querySelector('#pm-nav button[data-tab="items"]').click(); });
  check(await bob(() => /ready/.test(document.querySelector("#pm-body").innerText) && !document.querySelector('[data-item="wear"]').disabled), "the Items page says it's ready");
  await bob(() => document.querySelector('[data-item="wear"]').click());
  check(await bob(() => (InventoryGet(Player, "ItemPenis") || { Asset: {} }).Asset.Name === "BnbMilker"), "Wear it puts it on");
  check(await bob(() => OUT.some((o) => /You put on the cock milker/.test(o))), "and says so");
  check(await bob(() => document.querySelector('[data-item="remove"]') && !document.querySelector('[data-item="remove"]').disabled && document.querySelector('[data-item="wear"]').disabled), "now Take it off is the one you can press");

  check(await bob(() => /Draw over clothes: on/.test(document.querySelector("#pm-body").innerText)), "the Items page shows Draw over clothes: on");
  await bob(() => document.querySelector('[data-item="top"]').click());
  check(await bob(() => AssetGet("Female3DCG", "ItemPenis", "BnbMilker").Priority === undefined && /Draw over clothes: off/.test(document.querySelector("#pm-body").innerText)), "turning it off goes back to the game's usual order");
  await bob(() => document.querySelector('[data-item="top"]').click());
  check(await bob(() => AssetGet("Female3DCG", "ItemPenis", "BnbMilker").Priority === 60), "and on again puts it over clothes");
  await bob(() => { CMD.Action("item"); });
  check(await bob(() => OUT.some((o) => /asked for its picture [1-9]\d* time/.test(o))), "/pm item says how often the game has asked for its picture");

  // 4. wearing it gives Milk and Empty jar, and milking works
  await B.pg.waitForTimeout(3600);
  await bob(() => { document.querySelector('#pm-nav button[data-tab="toys"]').click(); });
  check(await bob(() => !!document.querySelector('[data-toy="ItemPenis"][data-act="milk"]') && !!document.querySelector('[data-toy="ItemPenis"][data-act="empty"]')), "the worn item shows Milk and Empty jar on the Toys page");
  await bob(() => document.querySelector('[data-toy="ItemPenis"][data-act="milk"]').click());
  check(await bob(() => { const a = document.querySelector(".pm-art"); return !!a && /Jar: [1-9]\d* mL/.test(a.innerText.replace(/\s+/g, " ")); }), "milking fills its jar");

  // 5. line it up: the buttons move the machine in the picture and redraw whoever wears it
  const before = (await pic("Assets/Female3DCG/ItemPenis/BnbMilker.png")).url, r0 = await bob(() => window.REFRESHED || 0);
  await bob(() => { document.querySelector('#pm-nav button[data-tab="items"]').click(); document.querySelector('[data-item="move"][data-dx="25"][data-dy="0"]').click(); });
  await B.pg.waitForTimeout(900);
  const after = (await pic("Assets/Female3DCG/ItemPenis/BnbMilker.png")).url;
  check(before !== after, "moving it redraws the picture");
  check((await bob(() => window.REFRESHED || 0)) > r0, "and asks the game to redraw the wearer");
  check(await bob(() => /Now at 275, 470, size 100%/.test(document.querySelector("#pm-body").innerText)), "the page shows the new place");
  await bob(() => document.querySelector('[data-item="size"][data-d="5"]').click());
  await B.pg.waitForTimeout(600);
  check(await bob(() => /size 105%/.test(document.querySelector("#pm-body").innerText)), "Bigger makes it bigger");
  await bob(() => document.querySelector('[data-item="reset"]').click());
  check(await bob(() => /Now at 250, 470, size 100%/.test(document.querySelector("#pm-body").innerText)), "Reset puts it back");
  await B.pg.waitForTimeout(1900);
  check(await bob(() => { const s = JSON.parse(localStorage.getItem("BnBPlaymates:2") || "{}").s || {}; return s.itemX === 250 && s.itemY === 470 && s.itemSize === 100; }), "the place is saved with your settings");

  // 6. commands
  await bob(() => CMD.Action("item"));
  check(await bob(() => OUT.some((o) => /Items: the cock milker is ready and you're wearing it/.test(o))), "/pm item tells you how things stand");
  await bob(() => CMD.Action("item move 5 10"));
  check(await bob(() => OUT.some((o) => /Moved\. Now at 255, 480/.test(o))), "/pm item move nudges it");
  await bob(() => CMD.Action("item remove"));
  check(await bob(() => !InventoryGet(Player, "ItemPenis")), "/pm item remove takes it off");
  await bob(() => CMD.Action("item wear"));
  check(await bob(() => (InventoryGet(Player, "ItemPenis") || { Asset: {} }).Asset.Name === "BnbMilker"), "/pm item wear puts it on");
  await bob(() => CMD.Action("item top off"));
  check(await bob(() => AssetGet("Female3DCG", "ItemPenis", "BnbMilker").Priority === undefined && OUT.some((o) => /draws under clothes/.test(o))), "/pm item top off");
  await bob(() => CMD.Action("item top on"));
  await bob(() => CMD.Action("item reset"));

  // 6b. the settings panel on the game's own item screen (it shows up when the penis slot is open)
  await bob(() => { const c = document.querySelector('#pm-page [data-do="close"]'); if (c) c.click(); Player.FocusGroup = { Name: "ItemPenis" }; });
  await B.pg.waitForTimeout(1000);
  check(await bob(() => { const p = document.getElementById("pm-itembox"); return !!p && /Cock Milker/.test(p.innerText) && /worn/.test(p.innerText); }), "opening the penis slot shows the milker's settings panel");
  await bob(() => document.querySelector('#pm-itembox [data-item="remove"]').click());
  check(await bob(() => !InventoryGet(Player, "ItemPenis") && /not worn/.test(document.getElementById("pm-itembox").innerText)), "Take it off works from the panel");
  await bob(() => document.querySelector('#pm-itembox [data-item="wear"]').click());
  check(await bob(() => (InventoryGet(Player, "ItemPenis") || { Asset: {} }).Asset.Name === "BnbMilker"), "and Wear it");
  await B.pg.waitForTimeout(3700);
  await bob(() => document.querySelector('#pm-itembox [data-item="milk"]').click());
  check(await bob(() => /\b[1-9]\d* mL \//.test(document.getElementById("pm-itembox").innerText)), "Milk fills the jar and the panel shows it");
  await bob(() => document.querySelector('#pm-itembox [data-item="move"][data-dx="5"]').click());
  check(await bob(() => /\(255, 470, 100%\)/.test(document.getElementById("pm-itembox").innerText)), "the arrows line it up from the panel");
  await bob(() => document.querySelector('#pm-itembox [data-item="reset"]').click());
  await bob(() => document.querySelector('#pm-itembox [data-item="empty"]').click());
  check(await bob(() => /\b0 mL \//.test(document.getElementById("pm-itembox").innerText)), "Empty jar empties it");
  await bob(() => { Player.FocusGroup = { Name: "ItemArms" }; });
  await B.pg.waitForTimeout(900);
  check(await bob(() => !document.getElementById("pm-itembox")), "other slots don't show it");
  await bob(() => { Player.FocusGroup = { Name: "ItemPenis" }; });
  await B.pg.waitForTimeout(900);
  check(await bob(() => !!document.getElementById("pm-itembox")), "it comes back when the penis slot is open");
  await bob(() => { Player.FocusGroup = null; });
  await B.pg.waitForTimeout(900);
  check(await bob(() => !document.getElementById("pm-itembox")), "and goes away when you leave the item screen");

  // 7. something locked in that spot blocks it
  await bob(() => { Player.Appearance = Player.Appearance.filter((i) => i.Asset.Group.Name !== "ItemPenis"); Player.Appearance.push({ Asset: { Name: "Egg", Description: "Egg", Group: { Name: "ItemPenis" }, Effect: [] }, Property: { Effect: ["Lock"] } }); window.InventoryItemHasEffect = (it, e) => !!(it.Property && (it.Property.Effect || []).includes(e)); });
  await bob(() => CMD.Action("item wear"));
  check(await bob(() => (InventoryGet(Player, "ItemPenis") || { Asset: {} }).Asset.Name === "Egg" && OUT.some((o) => /locked/.test(o))), "it won't replace something locked in that spot");

  // 7b. an older game with no penis slot: it goes in the vulva slot
  const S2 = await load(browser, { player: { mn: 5, name: "Sam", pussy: "Penis", pron: "HeHim", flat: true, noPenisGroup: true } });
  await S2.pg.waitForTimeout(6500);
  check(await S2.pg.evaluate(() => !!AssetGet("Female3DCG", "ItemVulva", "BnbMilker") && window.__INV[0][1] === "ItemVulva"), "a game with no penis slot gets it in the vulva slot");
  check(S2.errors.length === 0, "no page errors for Sam", S2.errors);

  // 8. a game without AssetAdd: it says why, nothing breaks
  const T = await load(browser, { player: { mn: 4, name: "Tom", pussy: "Penis", pron: "HeHim", flat: true, noAssets: true } });
  await T.pg.setViewportSize({ width: 1100, height: 800 });
  await T.pg.waitForTimeout(6500);
  const tom = (fn) => T.pg.evaluate(fn);
  await tom(() => { BnBPlaymates.openPage(); document.querySelector('#pm-nav button[data-tab="items"]').click(); });
  check(await tom(() => /no AssetAdd/.test(document.querySelector("#pm-body").innerText) && document.querySelector('[data-item="wear"]').disabled && !!document.querySelector('[data-item="retry"]')), "with no AssetAdd the page says so, can't wear, and offers Try again");
  await tom(() => CMD.Action("item wear"));
  check(await tom(() => OUT.some((o) => /isn't available/.test(o)) && !InventoryGet(Player, "ItemPenis")), "/pm item wear explains instead of doing something odd");
  await tom(() => CMD.Action("item"));
  check(await tom(() => OUT.some((o) => /Items: not available: this game version has no AssetAdd/.test(o))), "/pm item shows the reason");

  check(B.errors.length === 0 && T.errors.length === 0, "no page errors", [B.errors, T.errors]);
} finally { await browser.close(); }
process.exit(failures() ? 1 : 0);
