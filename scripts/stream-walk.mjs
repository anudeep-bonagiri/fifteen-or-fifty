// Walks the live captions at phone size with a FAKE speech service: no key, no sound, no network. The words are
// typed below, so the hard cases can be tested on purpose: words that arrive while a card is open, sound that is
// sent again after an answer, a noisy line that gets repeated, a second listener that answers late or not at all,
// a restart, and the last seconds of the five minutes.
// Run: npm run stream-walk      (PLAYWRIGHT_FROM to point at Playwright, URL to use a server that is already up)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url)('playwright');
const PORT = Number(process.env.PORT ?? 4976);
const site = process.env.URL ?? `http://localhost:${PORT}/`;
let failed = 0;
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };

let server = null;
if (!process.env.URL) {
  server = spawn('node_modules/.bin/next', ['dev', '--port', String(PORT)], { cwd: root, stdio: 'ignore' });
  process.on('exit', () => server.kill());
  for (let i = 0; !(await fetch(site).then((r) => r.ok).catch(() => false)); i++) {
    if (i > 120) { console.error('The dev server did not start.'); process.exit(1); }
    await new Promise((r) => setTimeout(r, 500));
  }
}

const browser = await chromium.launch({ channel: 'chrome' });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true })).newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
let starts = 0;
await page.route('**/api/token', (r) => (r.request().method() === 'GET'
  ? r.fulfill({ json: { connected: true } })
  : (starts++, r.fulfill(starts > 3 ? { status: 429, json: {} } : { json: { access_token: 'fake', expires_in: 30 } }))));
// The second listener. again[] holds what it says next, with how long it takes. With nothing there it fails.
const again = [];
await page.route('**/api/second', async (r) => {
  const next = again.shift();
  if (!next) return r.fulfill({ status: 504, json: {} });
  await new Promise((done) => setTimeout(done, next.wait));
  return r.fulfill({ json: { words: next.text.split(' ').filter(Boolean).map((text, i) => ({ text, start: 0.3 + i * 0.3, end: 0.5 + i * 0.3 })) } });
});
await page.addInitScript(() => {
  navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
  const Real = window.WebSocket;
  class Fake {
    static OPEN = 1;
    readyState = 0;
    constructor() { window.__ws = this; setTimeout(() => { this.readyState = 1; this.onopen?.(); }, 10); }
    send() {}
    close() { this.readyState = 3; }
  }
  window.WebSocket = new Proxy(Real, { construct: (T, args) => (String(args[0]).includes('deepgram') ? new Fake() : new T(...args)) });
  // say(2, 'room 15=0.7') is a finished piece that starts at 2 s, half a second a word. final: false is a draft.
  window.say = (start, text, final = true) => window.__ws.onmessage({ data: JSON.stringify({
    type: 'Results', start, duration: text.split(' ').length / 2, is_final: final,
    channel: { alternatives: [{ words: text.split(' ').map((t, i) => ({ word: t, punctuated_word: t.split('=')[0], confidence: Number(t.split('=')[1] ?? 0.99), start: start + i / 2, end: start + i / 2 + 0.5 })) }] },
  }) });
  // drop(2) ends the piece that starts at 2 s with no words left in it.
  window.drop = (start) => window.__ws.onmessage({ data: JSON.stringify({ type: 'Results', start, duration: 1, is_final: true, channel: { alternatives: [{ words: [] }] } }) });
});
await page.clock.install();
await page.goto(site, { waitUntil: 'networkidle' });

let taps = 0;
const tap = async (l) => { taps++; await l.click(); await page.waitForTimeout(150); };
const say = async (...a) => { await page.evaluate((x) => window.say(...x), a); await page.waitForTimeout(200); };
const card = page.getByRole('dialog', { name: 'Ask the speaker' });
const lines = async () => (await page.locator('#mic [data-line]').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
const button = (name) => page.getByRole('button', { name, exact: true });
const flag = (n = 0) => page.locator('#mic .flag').nth(n);
const shot = async (name) => { if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` }); };

// 1. A wrong number, and more words while the card is open.
await tap(button('Use my mic'));
await page.locator('[data-mic="listening"]').waitFor();
check((await page.locator('[data-mic="listening"]').innerText()).includes('5:00'), 'the mic runs for five minutes');
await say(0, 'Go to room 15=0.7 on the left');
await tap(flag());
check((await card.locator('.cardLine').innerText()).replace(/\s+/g, ' ').trim() === 'Go to room on the left' && (await card.locator('.blank').count()) === 1, 'the card shows the sentence with a blank in it');
const size = await card.locator('.cardLine').evaluate((e) => Number.parseFloat(getComputedStyle(e).fontSize));
check(size >= 28, `the sentence is big enough to read turned round (${size} px)`);
await shot('card');
for (const back of [false, true]) {
  for (let i = 0; i < 12; i++) await page.keyboard.press(back ? 'Shift+Tab' : 'Tab');
  check(await page.evaluate(() => Boolean(document.activeElement.closest('dialog'))), `${back ? 'Shift+Tab' : 'Tab'} stays inside the card`);
}
await say(3.5, 'and never after nine');
await tap(button('50'));
check((await card.count()) === 0, 'the card closes on the answer');
let now = await lines();
check(now.length === 2 && now[0].includes('50 ✓ confirmed by speaker') && now[1] === 'and never after nine', `words heard while the card was open are on their own line: ${JSON.stringify(now)}`);
const forNumber = taps - 1;

// 2. The service sends the same sound again, heard differently, after the answer.
await say(0, 'Go to broom 60 on the left');
now = await lines();
check(now[0].includes('room 50 ✓') && !now.join(' ').includes('60'), 'an answer survives the same sound being sent again');

// 3. Change it, then undo it.
await tap(page.locator('#mic .okword'));
await tap(button('15'));
check((await lines())[0].includes('15 ✓'), 'a green answer can be tapped and changed');
await tap(page.locator('#mic .okword'));
await tap(button('Undo this answer'));
check((await page.locator('#mic .okword').count()) === 0 && (await flag().innerText()) === '15 / 50?', 'undo puts the question back');
await tap(flag());
await tap(button('50'));

// 4. The phone's Back button.
const here = page.url();
await tap(page.locator('#mic .okword'));
await page.goBack();
await page.waitForTimeout(150);
check((await card.count()) === 0 && page.url() === here && (await lines())[0].includes('50 ✓'), 'Back closes the card and leaves the page alone');

// 5. A word with no sound-alike.
await say(8, 'Take bus 63=0.57 home.');
taps = 0;
await tap(page.locator('#mic .flag').last());
check((await card.locator('.slab').allInnerTexts()).join('|') === 'Yes, 63|No, I said something else', 'one choice is a yes or no, not a lone button');
await shot('yes-no');
await tap(button('No, I said something else'));
await shot('keypad');
await tap(button('1'));
await tap(button('6'));
await tap(button('Done'));
check((await lines()).some((l) => l.includes('bus 16 ✓')), 'the keypad answer lands in the caption');
const forOther = taps;

// 6. A noisy line, said again, with the mic still open.
await say(11, 'We=0.4 caught=0.2 static=0.2 at=0.1 front.');
taps = 0;
await tap(page.locator('#mic .flag[data-kind="line"]'));
check((await card.innerText()).includes('Too noisy. Please say that again.') && (await card.innerText()).includes('Listening.') && (await card.locator('input').count()) === 0, 'a noisy line asks the speaker to say it again, with no typing box');
await shot('again');
await say(15, 'You can not stand', false);
check((await card.innerText()).includes('You can not stand'), 'the card shows the repeat as it is heard');
await say(15, "You can't stand at the front.");
await tap(button('Done'));
now = await lines();
check(now[now.length - 1] === "You can't stand at the front." && now[now.length - 2].includes('said again below'), 'the repeat is on a new line under the noisy one');
const forNoise = taps;
await say(19, 'but never with alcohol.');
check((await lines()).includes('but never with alcohol.'), 'the next words are not hidden under anything');
await shot('lines');

// 7. The second listener. The first one is sure of $38, so its score alone would never flag it.
again.push({ text: 'Your total is $13 today', wait: 700 });
await say(24, 'Your total is $38 today.');
check((await lines()).pop() === 'Your total is $38 today.', 'the words show at once, before the second listener answers');
await page.waitForTimeout(900);
check((await page.locator('#mic .flag').last().innerText()) === '$38 / $13?', 'the word turns amber when the two disagree, though it scored 0.99');
taps = 0;
await tap(page.locator('#mic .flag').last());
check((await card.locator('.slab').count()) === 2, 'the card offers both readings');
await shot('both');
await tap(button('$13'));
check((await lines()).pop() === 'Your total is $13 ✓ confirmed by speaker today.', 'and the second one can be the right one');
const forPrice = taps;
again.push({ text: 'The class is 80 at 9.15', wait: 0 });
await say(29, 'The class is at 9:15.');
check((await page.locator('#mic .flag').last().innerText()) === '+ 80?', 'a number only the second listener heard shows as missing');
await tap(page.locator('#mic .flag').last());
await shot('missing');
check((await card.innerText()).includes('Did you say 80 there?'), 'the card asks about it');
await tap(button('Yes, 80'));
check((await lines()).pop().startsWith('The class is 80 ✓'), 'and it lands in its place');
await say(33, 'Go to gate 13=0.7 now.');
check((await page.locator('#mic .flag').last().innerText()) === '13 / 30?' && (await page.locator('#mic').innerText()).includes('The second listener is not answering'), 'with no second answer the score decides, and the page says so');

// 8. The other signals: a longer second reading, silence, words that vanish, and more words than the caption has.
again.push({ text: 'The bus leaves at 9', wait: 0 });
await say(40, 'The bus leaves at 5AM');
const timed = await page.locator('#mic .flag').last().innerText();
again.push({ text: 'The bus leaves at 5 a.m. from gate 13.', wait: 0 });
await say(42.5, 'from gate 13.');
check(timed === '5AM / 9?' && (await lines()).pop() === 'The bus leaves at 5AM from gate 13.' && (await page.locator('#mic [data-line]').last().locator('.flag').count()) === 0, 'a word stops being amber when Whisper hears it with the next words and agrees');
again.push({ text: '', wait: 0 });
await say(50, 'Set the alarm.');
check((await page.locator('#mic .flag').last().innerText()) === 'Too noisy. Say it again?', 'when Whisper hears no words at all, the line is asked for again');
again.push({ text: 'You can park right here', wait: 0 });
await say(54, 'You can park', true);
check((await page.locator('#mic .flag').last().innerText()) === '+ more?', 'when Whisper heard more, the page says so and does not print it');
await tap(page.locator('#mic .flag').last());
await shot('more');
check((await card.innerText()).includes('Did you say "right here" there?'), 'the card asks about it');
await tap(button('I said nothing there'));
await say(60, 'It is in room', false);
await page.evaluate(() => window.drop(60));
await page.waitForTimeout(200);
await page.evaluate(() => window.drop(61));
check((await page.locator('#mic .flag').last().innerText()) === 'Lost words. Say it again?' && (await page.locator('#mic .flag[data-kind="lost"]').count()) === 1, 'words that were shown and then dropped leave one mark');
await shot('lost');
await tap(page.locator('#mic .flag').last());
check((await card.innerText()).includes('Some words were lost. Please say that again.'), 'the card asks for them again');
await shot('lost-card');
again.push({ text: 'It is in room 12.', wait: 0 });
await say(64, 'It is in room 12.');
await tap(button('Done'));
now = await lines();
check(now[now.length - 1] === 'It is in room 12.' && now[now.length - 2] === 'said again below', `the repeat is on a new line: ${JSON.stringify(now.slice(-2))}`);

// 9. Five minutes, going on, and starting again.
await page.clock.fastForward(275 * 1000);
await page.waitForTimeout(400);
await tap(button('Keep listening'));
check(/[45]:\d\d/.test(await page.locator('[data-mic="listening"]').innerText()) && (await page.locator('[data-mic="listening"]').count()) === 1, 'near the end one press gives five more minutes on the same mic');
await page.clock.fastForward(301 * 1000);
await page.locator('[data-mic="timeout"]').waitFor({ timeout: 5000 }).catch(() => {});
check((await page.locator('[data-mic="timeout"]').count()) === 1, 'left alone it stops after five minutes');
const before = await lines();
await tap(button('Go on listening'));
await page.locator('[data-mic="listening"]').waitFor();
await say(0, 'The desk is open.');
now = await lines();
check(JSON.stringify(now.slice(0, before.length)) === JSON.stringify(before) && now.length === before.length + 1 && now[now.length - 1] === 'The desk is open.', 'starting again keeps every line and answer');
await page.clock.fastForward(275 * 1000);
await page.waitForTimeout(400);
await tap(button('Keep listening'));
check((await page.locator('#mic').innerText()).includes('No more time from this network'), 'when the limit per visitor is reached the page says so');
await tap(button('Stop'));
await tap(button('Clear it all'));
check((await lines()).length === 0, 'the lines go only when asked');

check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), 'no sideways scroll');
check(errors.length === 0, `no page errors ${errors.join(' | ')}`);
console.log(`Taps from amber to green: ${forNumber} for a sound-alike on a button, ${forPrice} for a price the second listener got right, ${forOther} for 16 on the keypad, ${forNoise} for a noisy line said again.`);
await browser.close();
if (failed) { console.error(`FAIL: ${failed} check(s) failed.`); process.exit(1); }
console.log('PASS: live captions with a fake speech service, at 390 px.');
process.exit(0);
