import { chromium } from 'playwright-core';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

// Animated scenes: signing demo, folder pages, shield, plans, question mark, final seal, tariffs page.
// Same environment variables as functional.mjs: CHROME_PATH, PREVIEW_URL, RESULTS_PATH.
const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4173';
const resultsPath = process.env.RESULTS_PATH || fileURLToPath(new URL('./scenes-results.json', import.meta.url));
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, headless: true });
const results = [];
const check = (name, cond, detail = '') => {
  results.push({ name, ok: Boolean(cond), detail });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function open(url, options, prepare) {
  const context = await browser.newContext({ locale: 'ru-RU', ...options });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  if (prepare) await prepare(page);
  await page.goto(base + url);
  await page.waitForTimeout(600);
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
  return { page, errors, close: () => context.close() };
}
const go = (page, selector, share = 0.12) => page.evaluate(async ([q, s]) => {
  const y = document.querySelector(q).getBoundingClientRect().top + scrollY - innerHeight * s, from = scrollY;
  for (let i = 1; i <= 8; i++) { scrollTo(0, from + (y - from) * i / 8); await new Promise((r) => setTimeout(r, 40)); }
}, [selector, share]);
const through = (page) => page.evaluate(async () => {
  const end = document.documentElement.scrollHeight;
  for (let y = 0; y < end; y += innerHeight * 0.5) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 45)); }
  await new Promise((r) => setTimeout(r, 1900));
});
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
// what a visitor cannot see although the animation is over
const unseen = (page) => page.evaluate(() => [...document.querySelectorAll('[data-reveal], .adv-card, .plan, .feature-panel.is-active, .security-point, .vault__layer:not(.vault__glint), .vault-pill, .rise > span, .faq-item, .cta-seal > span')]
  .filter((el) => { let v = 1; for (let n = el; n && n !== document.body; n = n.parentElement) { const c = getComputedStyle(n); v *= +c.opacity; if (c.visibility === 'hidden' && n === el) v = 0; } return v < 0.95; })
  .map((el) => el.className.toString().slice(0, 40)));

// css animations and gsap timelines without an end (the signing demo on phones is checked apart)
const endless = () => document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getTiming().iterations === Infinity).length
  + gsap.globalTimeline.getChildren(true, true, true).filter((t) => t.repeat() < 0 && t !== window.DocSignHow).length;

const demo = async (label, width, height) => {
  const { page, errors, close } = await open('/', { viewport: { width, height } });
  const seen = await page.evaluate(() => {
    const tl = window.DocSignHow, names = ['upload', 'team', 'sign', 'done'], op = (q) => +getComputedStyle(document.querySelector(q)).opacity;
    tl.pause();
    return [3.4, 7.2, 11.4, 14.2].map((t) => { tl.time(t); return names.filter((n) => op('.demo-scene--' + n) > 0.5).join('+'); }).join();
  });
  check(`demo ${label}: upload → participants → method → signed`, seen === 'upload,team,sign,done', seen);
  const data = await page.evaluate(() => ({ people: document.querySelectorAll('.demo-person').length, mails: document.querySelector('.demo-app').textContent.match(/[\w.]+@[\w.]+?\.(?:com|kz|ru)/g) || [] }));
  check(`demo ${label}: organizer + 4 invited, only example.com addresses`, data.people === 5 && data.mails.length === 4 && data.mails.every((m) => m.endsWith('@example.com')));
  check(`demo ${label}: no overflow, no errors`, await overflow(page) <= 0 && !errors.length, errors.join(' | '));
  await close();
};

const desktop = async () => {
  const { page, errors, close } = await open('/', { viewport: { width: 1440, height: 900 } });
  await page.evaluate(() => { const t = document.querySelector('.how-track'); scrollTo(0, t.getBoundingClientRect().top + scrollY); });
  await sleep(900);
  await page.locator('[data-how-step="2"]').click();
  await sleep(2600);
  const step = await page.evaluate(() => window.DocSignHow.time());
  check('demo desktop: a click on step 2 plays the scene to it', Math.abs(step - 7.3) < 0.5, step.toFixed(2));

  await go(page, '.folder', 0.14);
  await sleep(1800);
  await page.locator('#ftab-3').click();
  const turn = await page.evaluate(() => ({ ghost: document.querySelectorAll('.folder__turn').length, open: !document.getElementById('fpanel-3').hidden, ids: document.querySelectorAll('.folder__turn [id]').length }));
  check('folder: the old page turns over the new one, no doubled ids', turn.ghost === 1 && turn.open && turn.ids === 0, JSON.stringify(turn));
  await sleep(3600);
  check('folder: the turned page is removed', await page.evaluate(() => !document.querySelector('.folder__turn') && !document.getElementById('fpanel-3').hidden));
  await sleep(4200);
  check('folder: pages do not turn by themselves', await page.evaluate(() => !document.getElementById('fpanel-3').hidden));
  for (const n of [1, 5, 2, 4]) await page.locator(`#ftab-${n}`).click(); // quick clicks in a row
  await sleep(3200);
  check('folder: quick clicks end on the last page, everything visible', await page.evaluate(() => {
    const panel = document.getElementById('fpanel-4');
    return !panel.hidden && !document.querySelector('.folder__turn') && [...panel.querySelectorAll('.fv-member, .fv-chip, .fv-contract, .feature-copy > *')].every((e) => +getComputedStyle(e).opacity > 0.95);
  }));

  await go(page, '.vault', 0.12);
  await sleep(2300);
  const layers = await page.evaluate(() => [...document.querySelectorAll('.vault__layer')].slice(0, 4).map((e) => { const m = new DOMMatrix(getComputedStyle(e).transform); return Math.hypot(m.e, m.f); }));
  check('security: the shield is put together', layers.every((d) => d < 2), layers.map((d) => d.toFixed(1)).join());
  await go(page, '.plans', 0.2);
  await sleep(2600);
  const plans = await page.evaluate(() => ({ y: [...document.querySelectorAll('.plan')].map((e) => Math.round(e.getBoundingClientRect().left)), price: [...document.querySelectorAll('.plan__amount')].map((e) => e.textContent.replace(/\s/g, ' ')).join() }));
  check('pricing: three plans side by side, prices exact after the count', plans.y[0] < plans.y[1] && plans.y[1] < plans.y[2] && plans.price === '1 990,3 990,7 990', JSON.stringify(plans));
  await go(page, '#faq', 0.05);
  await sleep(3200);
  const mark = await page.evaluate(() => { const q = (s) => document.querySelector(s).getBoundingClientRect(), d = q('.faq-mark__dot'), c = q('.faq-card'), t = q('#faq-title'); return { dot: d.width, card: d.bottom <= c.top + 1 || d.left >= c.right, title: d.left >= t.left + 300 }; });
  check('questions: the seal is the dot of the question mark and covers nothing', mark.dot > 90 && mark.card && mark.title, JSON.stringify(mark));
  await go(page, '.cta-final', 0.05);
  await sleep(2600);
  await page.locator('[data-cta-seal]').click();
  await sleep(1900);
  check('final: the seal strikes again on click', await page.evaluate(() => +getComputedStyle(document.querySelector('.cta-seal > span')).opacity === 1));
  await through(page);
  const left = await unseen(page);
  check('desktop: everything is visible after the scroll', left.length === 0, left.slice(0, 6).join(' | '));
  check('desktop: nothing moves for ever', await page.evaluate(endless) === 0);
  check('desktop: no errors', !errors.length, errors.join(' | '));
  await close();
};

const narrow = async (label, width, height) => {
  const { page, errors, close } = await open('/', { viewport: { width, height }, isMobile: true, hasTouch: true });
  const before = await page.evaluate(() => visualViewport.width);
  await through(page);
  const left = await unseen(page);
  check(`${label}: everything is visible after the scroll`, left.length === 0, left.slice(0, 6).join(' | '));
  check(`${label}: only the signing demo repeats, and it stops off screen`, await page.evaluate(endless) === 0 && await page.evaluate(() => window.DocSignHow.paused()));
  await go(page, '.feature-tabs', 0.15);
  await page.locator('#ftab-2').tap();
  await sleep(2600);
  check(`${label}: tabs work by touch`, await page.evaluate(() => !document.getElementById('fpanel-2').hidden && !document.querySelector('.folder__turn')));
  check(`${label}: the page is exactly as wide as the screen, no errors`, before === width && await overflow(page) <= 0 && !errors.length, `${before} ${errors.join(' | ')}`);
  check(`${label}: live 3D is not loaded`, await page.evaluate(() => !performance.getEntriesByType('resource').some((r) => r.name.includes('scene3d'))));
  await close();
};

const tariffs = async () => {
  const { page, errors, close } = await open('/tariffs', { viewport: { width: 1440, height: 900 } });
  await go(page, '.compare-card', 0.2);
  await sleep(500);
  await page.locator('.compare-table tbody tr:nth-child(2) td:nth-child(4)').hover();
  check('tariffs: the column under the cursor lights up', await page.evaluate(() => { const lit = [...document.querySelectorAll('.is-lit')]; return lit.length === 5 && lit.every((e) => e.cellIndex === 3); }));
  await through(page);
  const left = await unseen(page);
  check('tariffs: everything is visible after the scroll', left.length === 0, left.join(' | '));
  check('tariffs: no overflow, no errors', await overflow(page) <= 0 && !errors.length, errors.join(' | '));
  await close();
};

const plain = async (label, options, prepare) => {
  for (const url of ['/', '/tariffs']) {
    const { page, errors, close } = await open(url, { viewport: { width: 1440, height: 900 }, ...options }, prepare);
    await through(page);
    let left = await unseen(page); // sections fade in for up to a second: what counts is that nothing stays hidden
    for (let i = 0; i < 20 && left.length; i++) { await sleep(200); left = await unseen(page); }
    check(`${label} ${url}: the finished picture, nothing hidden`, left.length === 0 && !errors.filter((e) => !/Failed to load resource|ERR_FAILED/.test(e)).length, [...left.slice(0, 6), ...errors].join(' | '));
    if (url === '/') check(`${label}: headings are whole, no page turns`, await page.evaluate(() => { document.getElementById('ftab-4').click(); return !document.querySelector('.rise') && !document.querySelector('.folder__turn') && !document.getElementById('fpanel-4').hidden; }));
    await close();
  }
};

// "reduce motion" switched on while the page is open
const calm = async (label, width, height) => {
  const { page, errors, close } = await open('/', { viewport: { width, height } });
  await sleep(700);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await sleep(900);
  const left = await unseen(page);
  const state = await page.evaluate(() => ({ demo: +getComputedStyle(document.querySelector('.demo-scene--done')).opacity, live: Boolean(window.DocSignHow), hero: +getComputedStyle(document.querySelector('.hero-copy')).opacity * +getComputedStyle(document.querySelector('.hero-stage')).opacity, moving: document.getAnimations().filter((a) => a.playState === 'running').length }));
  check(`reduced motion switched on, ${label}: the finished picture at once`, !left.length && state.demo === 1 && !state.live && state.hero === 1 && !state.moving && !errors.length, JSON.stringify(state) + left.slice(0, 5).join(' | ') + errors.join(' | '));
  await close();
};

const widths = async (url) => {
  const { page, close } = await open(url, { reducedMotion: 'reduce', viewport: { width: 1920, height: 1000 } });
  const bad = [];
  for (const w of [1920, 1536, 1366, 1240, 1100, 1024, 920, 820, 768, 600, 430, 390, 360, 320]) {
    await page.setViewportSize({ width: w, height: 900 });
    await sleep(160);
    const over = await overflow(page);
    // text that does not fit its own box or sticks out of the screen
    const cut = await page.evaluate(() => [...document.querySelectorAll('h1, h2, h3, main p, main li, .btn, .feature-tab strong, .plan__limit')]
      .filter((e) => { const r = e.getBoundingClientRect(); return r.width && !e.closest('[aria-hidden="true"], .sr-only, .compare-scroll, .feature-tabs, .fv-rig, .how-demo, .demo-app, .security-point, .hero-title') /* security points hold a line to the shield, the hero phrase is wider than its column on purpose */ && (r.left < -1 || r.right > innerWidth + 1 || (e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline')); })
      .map((e) => e.textContent.trim().slice(0, 24)));
    if (over > 0 || cut.length) bad.push(`${w}: +${over} ${cut.slice(0, 3).join(';')}`);
  }
  check(`${url}: 14 widths from 320 to 1920, nothing sticks out`, !bad.length, bad.join(' | '));
  await close();
};

const jobs = {
  demo: () => Promise.all([demo('desktop', 1440, 900), demo('tablet', 820, 1180), demo('mobile', 390, 844)]),
  desktop,
  narrow: async () => { await narrow('mobile 390', 390, 844); await narrow('tablet 820', 820, 1180); },
  rest: async () => { await tariffs(); await widths('/'); await widths('/tariffs'); },
  plain: async () => { await plain('reduced motion', { reducedMotion: 'reduce' }); await plain('without GSAP', {}, (page) => page.route('**/gsap.min.js', (r) => r.abort())); },
  calm: async () => { await calm('computer', 1440, 900); await calm('phone', 390, 844); },
};
const only = (process.env.PART || Object.keys(jobs).join()).split(',');
for (const name of only) await jobs[name]();
await browser.close();
if (!process.env.PART || process.env.RESULTS_PATH) fs.writeFileSync(resultsPath, JSON.stringify(results, null, 2));
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
