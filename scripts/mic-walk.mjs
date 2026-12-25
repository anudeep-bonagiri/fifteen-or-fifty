// Walks the live mic path in Chrome with a FAKE microphone: a synthetic test clip is fed in as the mic.
// The real microphone of this computer is never opened. Run: npm run mic-walk
// Needs DEEPGRAM_API_KEY (in .env.local), the clips from `npm run clips`, and Playwright (PLAYWRIGHT_FROM to point at it).
// It starts its own dev server, and checks at 1280 and 390 px wide:
//   words arrive, a number is marked (amber, or a thin line when it scored high), the tap card opens,
//   the tap turns the word green, Stop releases the mic.
// Then the mic turning itself off when the page is hidden, and the honest states:
// mic refused, no mic, token route answering an error, limit reached, no key.
// The five minutes, the restart and the hard cases of live captions are in scripts/stream-walk.mjs, with no key.
// SHOTS=dir saves a picture of the listening page at each width.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const require = createRequire(process.env.PLAYWRIGHT_FROM ?? import.meta.url);
const { chromium } = require('playwright');
const PORT = Number(process.env.PORT ?? 4976);
const URL_ = `http://localhost:${PORT}/`;
const CLIPS = [['cafe/15', 'thirteen dollars'], ['cafe/06', 'ten fifteen']];
const SIZES = [{ width: 1280, height: 800 }, { width: 390, height: 844 }];

let failed = 0;
const replies = []; // what each request to the second listener gave, and how long it took
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) failed++; };

for (const [id] of CLIPS) if (!existsSync(`${root}clips/out/${id}.wav`)) { console.error('Test clips are missing. Run `npm run clips` first.'); process.exit(1); }

const server = spawn('node_modules/.bin/next', ['dev', '--port', String(PORT)], { cwd: root, stdio: 'ignore' });
const done = () => server.kill();
process.on('exit', done);
for (let i = 0; ; i++) {
  const up = await fetch(`${URL_}api/token`).then((r) => r.json()).catch(() => null);
  if (up) { if (!up.connected) { console.error('The server has no DEEPGRAM_API_KEY, so there is nothing live to walk.'); process.exit(1); } break; }
  if (i > 120) { console.error('The dev server did not start.'); process.exit(1); }
  await new Promise((r) => setTimeout(r, 500));
}

// Remembers every mic stream the page opens, so the walk can see whether its tracks were released.
const spy = () => {
  window.__streams = [];
  const real = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async (c) => { const s = await real(c); window.__streams.push(s); return s; };
};
const tracks = (page) => page.evaluate(() => window.__streams.flatMap((s) => s.getTracks().map((t) => t.readyState)));

async function open(size, args, prepare) {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--use-fake-device-for-media-stream', ...args] });
  const page = await (await browser.newContext({ viewport: size })).newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('requestfinished', async (r) => { if (r.url().endsWith('/api/second')) replies.push([(await r.response())?.status(), Math.round(r.timing().responseEnd)]); });
  await page.addInitScript(spy);
  if (prepare) await prepare(page);
  await page.goto(URL_, { waitUntil: 'networkidle' });
  // With no key on the server the section is hidden, so there is nothing to scroll to.
  if (await page.locator('#mic').isVisible()) await page.locator('#mic').scrollIntoViewIfNeeded();
  return { browser, page, errors };
}
const press = (page) => page.getByRole('button', { name: 'Use my mic' }).click();

for (const size of SIZES) {
  for (const [id, phrase] of CLIPS) {
    const tag = `${size.width}px clip ${id}:`;
    const wav = `${root}clips/out/${id}.wav`;
    const { browser, page, errors } = await open(size, ['--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${wav}%noloop`]);
    check((await page.locator('#mic').innerText()).includes('goes to Deepgram'), `${tag} the page says where the sound goes before the press`);
    await press(page);
    await page.locator('[data-mic="listening"]').waitFor({ timeout: 15000 }).catch(() => {});
    check(await page.locator('[data-mic="listening"]').count() === 1, `${tag} "Listening" shows, with a Stop button`);
    await page.locator('#mic .flag, #mic .heard').first().waitFor({ timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(6000); // the rest of the sentence, and the second listener's answers
    const plain = (await page.locator('#mic [data-line]').allInnerTexts()).join(' ').replace(/\s+/g, ' ').trim();
    const flags = await page.locator('#mic .flag').allInnerTexts();
    const lines = await page.locator('#mic .heard').allInnerTexts();
    console.log(`     clip said "${phrase}". caption: ${plain}`);
    console.log(`     flags: ${flags.join('  ') || 'none'}. thin lines: ${lines.join('  ') || 'none'}`);
    check(plain.split(' ').length >= 5, `${tag} caption words arrived`);
    check([...flags, ...lines].some((f) => /\d/.test(f)), `${tag} at least one number is marked`);
    check(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), `${tag} no sideways scroll`);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/mic-${size.width}-${id}.png` });
    const pick = page.locator('#mic .flag, #mic .heard').filter({ hasText: /\d/ }).last();
    await pick.click();
    check(await page.getByRole('dialog', { name: 'Ask the speaker' }).count() === 1, `${tag} the tap card opens`);
    const button = page.locator('.card .slab').nth(1);
    const said = (await button.innerText()).replace(/\s+/g, '');
    await button.click();
    const green = await page.locator('.okword').allInnerTexts();
    check(green.length === 1 && green[0].replace(/\s+/g, '').startsWith(said) && green[0].includes('confirmed by speaker'), `${tag} the tap turns it green: ${green[0]?.replace(/\s+/g, ' ')}`);
    check((await tracks(page)).every((t) => t === 'live'), `${tag} the mic is still on while listening`);
    await page.getByRole('button', { name: 'Stop' }).click();
    check((await tracks(page)).every((t) => t === 'ended') && (await tracks(page)).length === 1, `${tag} Stop releases the mic track`);
    check(await page.locator('[data-mic="stopped"]').count() === 1 && await page.locator('.okword').count() === 1, `${tag} the page says it stopped and keeps the words`);
    check(errors.length === 0, `${tag} no page errors ${errors.join(' | ')}`);
    await browser.close();
  }

  const tag = `${size.width}px`;
  const fake = ['--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${root}clips/out/cafe/06.wav%noloop`];
  {
    const { browser, page } = await open(size, fake);
    await press(page);
    await page.locator('[data-mic="listening"]').waitFor({ timeout: 15000 }).catch(() => {});
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const t = await tracks(page);
    check(await page.locator('[data-mic="hidden"]').count() === 1 && t.length === 1 && t[0] === 'ended', `${tag} page hidden: the mic turns off and the page says so`);
    await browser.close();
  }
  const stillWorks = async (page) => {
    await page.getByText('Type your own sentence').click();
    await page.locator('#typed').fill('Take 50 milligrams at 9:15');
    await page.locator('.flag').first().waitFor({ timeout: 3000 }).catch(() => {});
    return (await page.locator('.flag').count()) >= 2 && (await page.locator('[data-mic="listening"]').count()) === 0;
  };
  {
    const { browser, page } = await open(size, ['--deny-permission-prompts']);
    await press(page);
    await page.locator('[data-mic="refused"]').waitFor({ timeout: 8000 }).catch(() => {});
    check(await page.locator('[data-mic="refused"]').count() === 1, `${tag} mic refused: the page says "Mic refused"`);
    check(await stillWorks(page), `${tag} mic refused: the typed box still flags, nothing claims to listen`);
    await browser.close();
  }
  {
    const { browser, page } = await open(size, ['--use-fake-ui-for-media-stream'], (p) => p.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no device', 'NotFoundError'));
    }));
    await press(page);
    await page.locator('[data-mic="nomic"]').waitFor({ timeout: 8000 }).catch(() => {});
    check(await page.locator('[data-mic="nomic"]').count() === 1, `${tag} no mic: the page says "No mic"`);
    await browser.close();
  }
  for (const [status, state] of [[503, 'notoken'], [502, 'notoken'], [429, 'limit']]) {
    const { browser, page } = await open(size, ['--use-fake-ui-for-media-stream'], (p) => p.route('**/api/token', (route) =>
      route.request().method() === 'POST' ? route.fulfill({ status, contentType: 'application/json', body: '{"error":"test"}' }) : route.continue()));
    await press(page);
    await page.locator(`[data-mic="${state}"]`).waitFor({ timeout: 8000 }).catch(() => {});
    check(await page.locator(`[data-mic="${state}"]`).count() === 1, `${tag} token route answers ${status}: the page says "${state === 'limit' ? 'Limit reached' : 'No token'}"`);
    const t = await tracks(page);
    check(t.length === 1 && t[0] === 'ended', `${tag} token route answers ${status}: the mic is released`);
    check(await stillWorks(page), `${tag} token route answers ${status}: the typed box still flags`);
    await browser.close();
  }
  {
    const { browser, page } = await open(size, ['--use-fake-ui-for-media-stream'], (p) => p.route('**/api/token', (route) =>
      route.request().method() === 'GET' ? route.fulfill({ status: 200, contentType: 'application/json', body: '{"connected":false}' }) : route.continue()));
    check(!(await page.locator('#mic').isVisible()), `${tag} no key on the server: the mic section is hidden`);
    await browser.close();
  }
}

done();
const waits = replies.filter(([s]) => s === 200).map(([, ms]) => ms).sort((a, b) => a - b);
check(waits.length > 0, `the second listener answered ${waits.length} of ${replies.length} pieces, ${waits[waits.length >> 1]} ms in the middle case, ${waits[waits.length - 1]} ms at worst`);
if (failed) { console.error(`FAIL: ${failed} check(s) failed.`); process.exit(1); }
console.log('PASS: live captions from a fake mic, the tap card, Stop, the mic turning itself off, and every refused state, at 1280 and 390 px.');
process.exit(0);
