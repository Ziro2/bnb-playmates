// The Key app (0.17): a countdown for chastity sessions that raises desire, a keyholder, and the "beg for the key" message.
// Zoe (#1) has friends Bob and Amy in the fake game. window.SKEW moves the clock forward.
import { chromium, load, check, failures } from "./harness.mjs";

const browser = await chromium.launch();
try {
  console.log("Key app: Zoe with a timer, a keyholder and a begging message");
  const A = await load(browser, { player: { mn: 1, name: "Zoe" } });
  await A.pg.setViewportSize({ width: 1100, height: 760 });
  await A.pg.waitForTimeout(6500);
  const zoe = (fn, a) => A.pg.evaluate(fn, a);
  const body = () => zoe(() => document.querySelector("#pm-phone .ph-body").innerText);

  await A.pg.click("#pm-phone-btn");
  check(await zoe(() => !!document.querySelector('#pm-phone [data-app="key"]')), "the home screen has a Key app");
  check(/Key[\s\S]{0,12}No timer/.test(await zoe(() => document.querySelector("#pm-phone").innerText)), "the home card says there's no timer yet");
  await A.pg.click('#pm-phone [data-app="key"]');
  const b0 = await body();
  check(/No session running/.test(b0) && /4 h/.test(b0) && /7 days/.test(b0), "the Key app offers timer presets", b0);

  await A.pg.click('#pm-phone [data-kt="start"][data-ms="14400000"]');
  const b1 = await body();
  check(/(3 h 59 min|4 h 0 min|4 h) left/.test(b1) && /Desire \+0/.test(b1), "starting a 4 h timer shows the time left and no desire boost yet", b1);
  await zoe(() => { window.SKEW += 3 * 3600000; });
  await A.pg.waitForTimeout(5600);
  const b2 = await body();
  check(/Desire \+(1[5-9]|2\d)/.test(b2), "three hours in, the clock adds about 19 points of desire", b2);

  // keyholder + begging
  await A.pg.click('#pm-phone [data-kt="holder"][data-mn="2"]');
  await zoe(() => { window.SENT.length = 0; });
  await A.pg.click('#pm-phone [data-kt="beg"]');
  const sent = await zoe(() => SENT.filter(([t]) => t === "AccountBeep").map(([, d]) => d));
  const text = sent[0] ? sent[0].Message.replace(/\u2063[\u200B\u200C]{16}\u2063$/, "") : "";
  check(sent.length === 1 && sent[0].MemberNumber === 2 && text.length > 15 && !/\{/.test(text) && /(to go|left)/.test(text), "begging sends one message to the keyholder that mentions the time left", { sent, text });
  check(/Sent to Bob/.test(await body()) && /begged 1 time/.test(await body()), "the app confirms it and counts the begging");
  await A.pg.waitForTimeout(700);
  await A.pg.click('#pm-phone [data-kt="beg"]');
  check((await zoe(() => SENT.filter(([t]) => t === "AccountBeep").length)) === 1 && /again in/.test(await body()), "a second plea right away is held back by the beg limit");

  // time's up
  await zoe(() => { window.SKEW += 2 * 3600000; });
  await A.pg.waitForTimeout(5600);
  check(/Time's up/.test(await body()), "after the time passes the app says Time's up");
  await A.pg.click('#pm-phone [data-home="1"]');
  check(await zoe(() => !!document.querySelector('#pm-phone [data-app="key"] .ph-bd')), "the Key app gets a red dot when the timer has run out");
  await A.pg.click('#pm-phone [data-app="key"]');
  await A.pg.click('#pm-phone [data-kt="clear"]');
  check(/No session running/.test(await body()), "clearing the timer starts fresh");
  check(!A.errors.length, "no page errors", A.errors);
} finally {
  await browser.close();
}
console.log(failures() ? "\n✗ " + failures() + " check(s) failed" : "\n✓ all checks passed");
process.exitCode = failures() ? 1 : 0;
