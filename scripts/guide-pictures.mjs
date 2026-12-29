/**
 * Takes the user guide's screenshots again (run it after a page changes its look):
 *   npm run build, then npx vite preview --port 3047, then node scripts/guide-pictures.mjs
 * It opens the built app in headless Chrome at computer and phone size, saves the pictures to
 * src/assets/guide, and writes where each numbered marker goes to pins.json.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const URL_ = process.env.APP_URL ?? 'http://localhost:3047/';
const CHROME = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const OUT = path.join(import.meta.dirname, '../src/assets/guide');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * `pins`: what each marker points at. A string starting with = finds a button by its words; in a
 * list, the first one on the page is used. `bar` takes the icons in the top bar instead of the page.
 */
const MENU = 'nav.mode-rail button.bg-white';
const SHOTS = [
  {
    name: 'top', page: 'Practice', bar: true, wide: 860, phone: 900,
    pins: { goto: ['=Go to…', '=Go to'], help: '[data-tour="help"]', sound: '=Mute sounds', ask: '=Ask a question', history: '=History', access: '=Accessibility settings', feedback: '=Send feedback' },
  },
  {
    name: 'glove', page: 'Sign to Speech', wide: 960, phone: 1130, wait: true,
    pins: { menu: MENU, avatar: '[data-avatar-stage]', letters: '[data-tour="letters"]', ring: '.stage-live circle[r="46"]', bars: '[aria-label="Finger bend meter"]', sentence: '[data-tour="sentence"]', edit: '=Space', speak: '=Speak Aloud' },
  },
  {
    name: 'speech', page: 'Speech to Sign', wide: 840, phone: 900, wait: true,
    pins: { menu: MENU, avatar: '[data-avatar-stage]', type: '[data-tour="say"] input', dictate: '=Dictate', sign: '=Sign it', speed: '=Fast', quick: '=HELLO' },
  },
  {
    name: 'connect', page: 'Setup', then: ['Connect'], wide: 860, phone: 1160,
    pins: { menu: MENU, tabs: '[role=tablist][aria-label="Setup"]', device: '=This device has the glove', other: '=Show my glove from another device', connect: '=Connect glove', left: '=Connect left glove' },
  },
  {
    name: 'tune', page: 'Setup', then: ['Tune & my signs'], wide: 690, phone: 720,
    pins: { menu: MENU, hand: '=Left glove', parts: ['=Flat hand and fist', 'main select'] },
  },
  {
    name: 'practice', page: 'Practice', wide: 860, phone: 900, wait: true,
    pins: { menu: MENU, lessons: '[data-tour="lessons"]', start: '=Start 5-Second' },
  },
];

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'guide-shots-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=9344', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars', '--enable-unsafe-swiftshader', 'about:blank'], { stdio: 'ignore' });
let target;
for (let i = 0; i < 60 && !target; i++) {
  await sleep(250);
  target = await fetch('http://127.0.0.1:9344/json').then((r) => r.json()).then((l) => l.find((x) => x.type === 'page')).catch(() => undefined);
}
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const waiting = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  waiting.get(m.id)?.(m.result ?? m);
  waiting.delete(m.id);
};
const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const run = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
  return r.result.value;
};
const FIND = `function find(q) {
  if (Array.isArray(q)) return q.map(find).find(Boolean);
  const seen = [...document.querySelectorAll(q[0] === '=' ? 'button' : q)].filter((b) => b.getBoundingClientRect().width);
  if (q[0] !== '=') return seen[0];
  const t = q.slice(1), words = (b) => [b.textContent.trim(), b.getAttribute('aria-label'), b.title];
  return seen.find((b) => words(b).includes(t)) ?? seen.find((b) => words(b).some((w) => w?.includes(t)));
}`;
const click = async (t) => {
  if (!(await run(`(() => { const b = (${FIND})(${JSON.stringify('=' + t)}); b?.click(); return !!b; })()`))) throw new Error('No button: ' + t);
  await sleep(500);
};

// Name pictures to take only those: node scripts/guide-pictures.mjs glove tune
const only = process.argv.slice(2);
const PINS = path.join(OUT, 'pins.json');
const pins = only.length ? JSON.parse(fs.readFileSync(PINS, 'utf8')) : {};
let missing = 0;
try {
  const size = (width, height, phone) => send('Emulation.setDeviceMetricsOverride', { width, height, mobile: phone, deviceScaleFactor: phone ? 2 : 1.5 });
  await size(1280, 900, false);
  await send('Page.navigate', { url: URL_ });
  for (let i = 0; i < 60 && !(await run(`document.body.innerText.includes('Offline Simulator')`)); i++) await sleep(300);
  await click('Offline Simulator');
  await sleep(2000);
  await click('Close setup');
  await click('Dismiss');
  for (const phone of [false, true]) {
    for (const s of SHOTS.filter((x) => !only.length || only.includes(x.name))) {
      const [w, h] = phone ? [390, s.phone] : [1280, s.wide];
      await size(w, h, phone);
      await click(s.page);
      for (const t of s.then ?? []) await click(t);
      await run('window.scrollTo(0, 0)');
      await sleep(s.wait ? 3000 : 1200);
      const key = s.name + (phone ? '-phone' : '');
      // The computer picture leaves out the top bar; the phone one is the whole screen under it
      const bar = await run(`document.querySelector('.top-bar').getBoundingClientRect().bottom`);
      const at = await run(`(() => { const find = ${FIND}; const o = {}; for (const [k, q] of Object.entries(${JSON.stringify(s.pins)})) { const r = find(q)?.getBoundingClientRect(); o[k] = r ? [r.left, r.top, r.width, r.height] : null; } return o; })()`);
      for (const [k, r] of Object.entries(at)) {
        if (!r || r[1] + 10 > h) { missing++; console.log('MISSING', key, k, r); delete at[k]; }
      }
      const clip = { x: 0, y: bar, width: w, height: h - bar, scale: 1 };
      if (s.bar) {
        const all = Object.values(at);
        clip.x = phone ? 0 : Math.min(...all.map((r) => r[0])) - 16;
        clip.y = 0;
        clip.width = (phone ? w : Math.max(...all.map((r) => r[0] + r[2])) + 16) - clip.x;
        clip.height = bar + 22;
      }
      const pct = (v, of) => Math.round((v / of) * 1000) / 10;
      pins[key] = { w: Math.round(clip.width), h: Math.round(clip.height), at: {} };
      for (const [k, r] of Object.entries(at)) {
        // Icons are small, so their markers go under them; others sit on the top left corner
        const under = s.bar && r[1] + r[3] > bar - 24;
        const x = under ? r[0] + r[2] / 2 : Math.max(16, r[0] + (s.bar ? -14 : 2));
        const y = under ? bar + 4 : s.bar ? r[1] + r[3] / 2 : Math.max(bar + 16, r[1] + 2);
        pins[key].at[k] = [pct(x - clip.x, clip.width), pct(y - clip.y, clip.height)];
      }
      const r = await send('Page.captureScreenshot', { format: 'webp', quality: 78, clip });
      fs.writeFileSync(path.join(OUT, key + '.webp'), Buffer.from(r.data, 'base64'));
    }
  }
  fs.writeFileSync(PINS, JSON.stringify(pins, null, 1) + '\n');
} finally {
  await Promise.race([send('Browser.close'), sleep(2000)]);
  chrome.kill();
}
console.log(missing ? `${missing} markers missing` : 'All pictures taken');
process.exit(missing ? 1 : 0);
