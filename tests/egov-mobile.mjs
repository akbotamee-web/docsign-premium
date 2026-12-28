// eGov Mobile sign-in: app button on phones/tablets, QR only on computers.
// Device emulation in Chromium; m.egov.kz is stubbed, nothing leaves the machine.
import { chromium, devices } from 'playwright-core';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4173';
const resultsPath = process.env.RESULTS_PATH || fileURLToPath(new URL('./egov-mobile-results.json', import.meta.url));
const shotDir = process.env.SHOT_DIR || fileURLToPath(new URL('../screenshots', import.meta.url));
const LINK = 'https://m.egov.kz/mobileSign/?link=https://docsign.kz/mgovSign';
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, headless: true });
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok: Boolean(ok), detail: String(detail) });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`);
};

const phone = (ua, width, height) => ({ userAgent: ua, viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
const IPAD_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15';
const cases = [
  ['iPhone 13', devices['iPhone 13'], 'ios'],
  ['iPhone SE', devices['iPhone SE'], 'ios'],
  ['Pixel 7', devices['Pixel 7'], 'android'],
  ['Android 360x640', phone(devices['Galaxy S9+'].userAgent, 360, 640), 'android'],
  ['iPad (desktop UA)', { ...phone(IPAD_UA, 820, 1180), isMobile: false }, 'ios'],
  ['desktop', { viewport: { width: 1440, height: 900 } }, null],
  ['narrow desktop window', { viewport: { width: 390, height: 844 } }, null],
];

async function open(options, path, respond) {
  const ctx = await browser.newContext({ ...options, locale: 'ru-RU' });
  await ctx.route('https://m.egov.kz/**', (r) => r.fulfill({ contentType: 'text/html', body: '<title>eGov stub</title>' }));
  const page = await ctx.newPage();
  if (respond) await page.route('**/egovmobile/deeplink', respond);
  if (options.userAgent === IPAD_UA) await page.addInitScript(() => Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }));
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('requestfailed', (q) => errors.push(`${q.url()} ${q.failure()?.errorText}`));
  await page.goto(base + path, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  await page.evaluate(() => window.bootstrap.Modal.getOrCreateInstance(document.getElementById('egovSignModal')).show());
  await page.waitForFunction(() => ['ready', 'error', 'no-app'].includes(document.getElementById('egovSignModal').dataset.egov), null, { timeout: 8000 });
  await page.waitForTimeout(700);
  return { ctx, page, errors };
}

const state = (page) => page.evaluate(() => {
  const m = document.getElementById('egovSignModal');
  const shown = (s) => { const e = m.querySelector(s); return Boolean(e && e.getClientRects().length); };
  const b = m.querySelector('[data-egov-app]').getBoundingClientRect();
  const box = m.querySelector('.modal-content').getBoundingClientRect();
  return {
    button: shown('[data-egov-app]'), qr: shown('#egov-qr-container'), href: m.querySelector('[data-egov-app]').getAttribute('href'),
    ios: shown('[data-store="ios"]'), android: shown('[data-store="android"]'), retry: shown('[data-egov-retry]'),
    buttonOnScreen: b.width > 0 && b.top >= 0 && b.bottom <= innerHeight, buttonHeight: Math.round(b.height),
    fits: box.left >= 0 && box.right <= innerWidth && document.documentElement.scrollWidth <= document.documentElement.clientWidth,
  };
});

const runCase = async ([name, options, os]) => {
  for (const path of ['/', '/tariffs']) {
    const id = `${name} ${path}`;
    const { ctx, page, errors } = await open(options, path);
    let s = await state(page);
    if (os) {
      check(`${id}: app button instead of QR, on screen`, s.button && !s.qr && s.buttonOnScreen && s.buttonHeight >= 44 && s.fits, JSON.stringify(s));
      check(`${id}: button uses the server's official link unchanged`, s.href === LINK, s.href);
      check(`${id}: store link for this platform only`, s.ios === (os === 'ios') && s.android === (os === 'android'));
      if (path === '/' && name === 'iPhone 13') await page.screenshot({ path: `${shotDir}/m-egov-app.png` });
      const [popup] = await Promise.all([ctx.waitForEvent('page'), page.locator('#egovSignModal [data-egov-app]').click()]);
      await popup.waitForLoadState();
      check(`${id}: tap opens the link, DocSign stays with the modal open`, popup.url() === LINK && page.url() === base + path && (await state(page)).button, popup.url());
      await popup.close();
      await page.locator('#egovSignModal [data-egov-qr-toggle]').click();
      s = await state(page);
      check(`${id}: QR for another device on request`, s.qr && s.fits);
      await page.locator('#egovSignModal .btn-close').click();
      await page.waitForTimeout(700);
      check(`${id}: QR hidden again after closing`, await page.evaluate(() => !document.getElementById('egovSignModal').classList.contains('is-qr-open')));
    } else {
      check(`${id}: QR as before, no app button`, s.qr && !s.button && !s.ios && !s.android && s.fits, JSON.stringify(s));
    }
    check(`${id}: no page errors`, errors.length === 0, errors.join(' | '));
    await ctx.close();
  }
};
// Two devices at a time: enough to be quick without overloading the preview server.
const queue = [...cases];
await Promise.all([0, 1].map(async () => { while (queue.length) await runCase(queue.shift()); }));

// Fallbacks
{
  const { ctx, page } = await open(devices['iPhone 13'], '/', (r) => r.fulfill({ status: 500, body: 'x' }));
  let s = await state(page);
  check('phone, server error: message with retry, no dead button', s.retry && !s.button && !s.href, JSON.stringify(s));
  await page.unroute('**/egovmobile/deeplink');
  await page.locator('#egovSignModal [data-egov-retry]').click();
  await page.waitForFunction(() => document.getElementById('egovSignModal').dataset.egov === 'ready', null, { timeout: 8000 });
  s = await state(page);
  check('phone, retry restores the button', s.button && s.href === LINK && !s.qr);
  await ctx.close();
}
{
  const { ctx, page } = await open(devices['Pixel 7'], '/', (r) => r.fulfill({ json: { deeplink: 'https://example.com/?link=https://docsign.kz/mgovSign' } }));
  const s = await state(page);
  check('phone, unexpected link host: never put into the button, QR shown', !s.button && !s.href && s.qr, JSON.stringify(s));
  await ctx.close();
}

await browser.close();
const failed = results.filter((r) => !r.ok).length;
fs.writeFileSync(resultsPath, JSON.stringify(results, null, 2));
console.log(`SUMMARY: ${results.length - failed}/${results.length} passed`);
process.exit(failed ? 1 : 0);
