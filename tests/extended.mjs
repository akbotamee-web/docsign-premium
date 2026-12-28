import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Extended QA: all feature tabs, compare-table scroll, mocked payment success flows.
// Env: CHROME_PATH, PREVIEW_URL, SHOT_DIR, RESULTS_PATH
const fileDir = path.dirname(fileURLToPath(import.meta.url));
const exe = process.env.CHROME_PATH || undefined;
const outDir = process.env.SHOT_DIR || path.resolve(fileDir, '..', 'screenshots');
const resultsPath = process.env.RESULTS_PATH || path.resolve(fileDir, 'extended-results.json');
const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4173';
fs.mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ executablePath: exe, headless: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
function check(name, ok, detail = '') {
  results.push({ name, ok: Boolean(ok), detail: String(detail) });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`);
}
async function waitFor(page, fn, arg, timeout = 8000) {
  try { await page.waitForFunction(fn, arg, { timeout, polling: 100 }); return true; } catch { return false; }
}

/* ---------------------------------------------------------------- */
console.log('\n--- A. Feature tabs 1-5 content + screenshots ---');
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ru-RU' });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await sleep(2600);
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; document.getElementById('features').scrollIntoView(); });
  await sleep(800);
  const expected = [
    ['ЭЦП и eGov Mobile', 'Входите привычным способом', 'fv-auth'],
    ['QR-подписание', 'одним сканированием', 'fv-qr'],
    ['Загрузка PDF', 'формате PDF', 'fv-pdf'],
    ['Коллективное подписание', 'пяти участников', 'fv-team'],
    ['Облачное хранение', 'в одном месте', 'fv-cloud'],
  ];
  for (let i = 0; i < 5; i++) {
    const tab = page.locator(`#ftab-${i + 1}`);
    await tab.click();
    await sleep(900);
    const info = await page.evaluate((n) => {
      const panel = document.getElementById(`fpanel-${n}`);
      const cs = getComputedStyle(panel);
      const visual = panel.querySelector('.feature-visual');
      const h3 = panel.querySelector('.feature-copy h3')?.textContent.replace(/\s+/g, ' ').trim() || '';
      const list = panel.querySelectorAll('.feature-list li').length;
      const r = panel.getBoundingClientRect();
      return {
        selected: document.getElementById(`ftab-${n}`).getAttribute('aria-selected'),
        tabindex: document.getElementById(`ftab-${n}`).getAttribute('tabindex'),
        others: Array.from(document.querySelectorAll('.feature-tab')).filter((t) => t.id !== `ftab-${n}`).every((t) => t.getAttribute('aria-selected') === 'false' && t.getAttribute('tabindex') === '-1'),
        hidden: panel.hidden, display: cs.display, opacity: parseFloat(cs.opacity), width: Math.round(r.width), visualH: visual ? Math.round(visual.getBoundingClientRect().height) : 0,
        h3, list, visualClass: visual ? visual.className : '',
        copyText: panel.querySelector('.feature-copy')?.textContent.replace(/\s+/g, ' ').trim().slice(0, 120) || '',
      };
    }, i + 1);
    const [tabNeedle, h3Needle, visualClass] = expected[i];
    const tabText = (await tab.textContent()).replace(/\s+/g, ' ').trim();
    check(`tab ${i + 1} "${tabNeedle}" selected & active`, info.selected === 'true' && info.tabindex === '0' && info.others && !info.hidden && info.width > 100, JSON.stringify({ selected: info.selected, hidden: info.hidden, width: info.width }));
    check(`tab ${i + 1} has visual + heading + list`, info.visualClass.includes(visualClass) && info.h3.toLowerCase().includes(h3Needle.toLowerCase()) && info.list >= 3, `h3="${info.h3}" visual="${info.visualClass}" list=${info.list}`);
    check(`tab ${i + 1} label matches "${tabNeedle}"`, tabText.includes(tabNeedle), tabText);
    if (i === 0 || i === 2 || i === 3) {
      await page.screenshot({ path: path.join(outDir, `d-features-tab${i + 1}.png`) });
    }
  }
  check('tabs: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ---------------------------------------------------------------- */
console.log('\n--- B. Mobile compare table scroll ---');
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ru-RU' });
  const page = await ctx.newPage();
  await page.goto(base + '/tariffs', { waitUntil: 'networkidle' });
  await sleep(2200);
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
  const before = await page.evaluate(() => {
    const el = document.querySelector('.compare-scroll');
    el.scrollIntoView({ block: 'center' });
    return { sw: el.scrollWidth, cw: el.clientWidth, left: el.scrollLeft };
  });
  await sleep(500);
  await page.screenshot({ path: path.join(outDir, 'tariffs-mobile-compare-before.png') });
  const after = await page.evaluate(async () => {
    const el = document.querySelector('.compare-scroll');
    el.scrollLeft = el.scrollWidth;
    await new Promise((r) => setTimeout(r, 350));
    const last = el.querySelector('thead th:last-child');
    const r = last.getBoundingClientRect();
    return { left: el.scrollLeft, sw: el.scrollWidth, cw: el.clientWidth, lastVisible: r.left >= 0 && r.right <= window.innerWidth + 1, lastText: last.textContent.replace(/\s+/g, ' ').trim() };
  });
  await sleep(200);
  await page.screenshot({ path: path.join(outDir, 'tariffs-mobile-compare-after.png') });
  check('compare hint is visible on mobile and names the gesture', await page.evaluate(() => {
    const h = document.getElementById('compareHint');
    return h && !h.hidden && getComputedStyle(h).display !== 'none' && /Листайте таблицу вправо/.test(h.textContent);
  }), await page.locator('#compareHint').textContent());
  check('compare table scrolls horizontally on mobile', before.sw > before.cw + 40, JSON.stringify(before));
  check('compare table last column (Premium) reachable by scroll', after.left > 100 && after.lastVisible, JSON.stringify(after));
  check('page itself does not overflow horizontally on /tariffs mobile', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), String(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)));
  await ctx.close();
}

/* ---------------------------------------------------------------- */
console.log('\n--- C. Desktop payment flow (mocked API + Kaspi status) ---');
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ru-RU' });
  const page = await ctx.newPage();
  const calls = { checkAuth: [], create: [], checkord: [], update: [] };
  let checkCount = 0;
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.route('**/tariffs/api/check-auth', async (route) => {
    calls.checkAuth.push(route.request().method());
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user_id: 4242 }) });
  });
  await page.route('**/tariffs/api/create-payment', async (route) => {
    calls.create.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ order_id: 777001 }) });
  });
  await page.route('https://nscomp.kz/checkord/777001', async (route) => {
    checkCount += 1;
    calls.checkord.push(checkCount);
    // keep QR modal visible long enough to capture it
    await sleep(2800);
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'true' });
  });
  await page.route('**/tariffs/api/update-subscription', async (route) => {
    calls.update.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
  });

  await page.goto(base + '/tariffs', { waitUntil: 'networkidle' });
  await sleep(2600);
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; document.getElementById('tariffs-plans').scrollIntoView(); });
  await sleep(700);

  await page.locator('#tariffs-plans button[data-plan="Standart"]').click();
  const modalShown = await waitFor(page, () => document.getElementById('paymentModal')?.classList.contains('show') && document.querySelector('#qrCodeContainer img'), null, 6000);
  await sleep(650);
  const modal = await page.evaluate(() => {
    const m = document.getElementById('paymentModal');
    const img = document.querySelector('#qrCodeContainer img');
    const content = m?.querySelector('.modal-content')?.getBoundingClientRect();
    return {
      shown: m?.classList.contains('show'),
      title: m?.querySelector('.modal-title')?.textContent.trim(),
      lead: m?.querySelector('.payment-lead')?.textContent.replace(/\s+/g, ' ').trim(),
      imgAlt: img?.alt, imgW: img?.naturalWidth, imgH: img?.naturalHeight,
      imgShown: img ? Math.round(img.getBoundingClientRect().width) : 0,
      timer: document.getElementById('paymentTimer')?.textContent,
      fits: content ? content.left >= 0 && content.right <= innerWidth && content.top >= 0 && content.bottom <= innerHeight : false,
    };
  });
  await page.screenshot({ path: path.join(outDir, 'd-payment-modal.png') });
  check('payment QR modal opens after create-payment', modalShown && modal.shown, JSON.stringify(modal));
  check('payment modal: title, Kaspi lead, QR 200px, timer, fits viewport', modal.title === 'Оплата тарифа' && /Kaspi\.kz/.test(modal.lead) && modal.imgAlt?.includes('Kaspi.kz') && modal.imgW > 0 && modal.imgShown === 200 && /^(2:00|1:[0-5]\d)$/.test(modal.timer) && modal.fits, JSON.stringify(modal));

  const gotUpdate = await page.waitForResponse((r) => r.url().includes('/tariffs/api/update-subscription'), { timeout: 12000 }).catch(() => null);
  const updatedBody = gotUpdate ? gotUpdate.request().postDataJSON() : null;
  const toast = await page.evaluate(() => document.querySelector('.toast-host .toast')?.textContent.replace(/\s+/g, ' ').trim() || '');
  await page.waitForURL('**/user/dashboard**', { timeout: 8000 }).catch(() => {});
  await sleep(400);
  const final = await page.evaluate(() => ({ path: location.pathname, paid: localStorage.getItem('payment_completed'), h1: document.querySelector('h1')?.textContent || '' }));

  check('create-payment POST body correct', calls.create.length === 1 && calls.create[0].user_id === 4242 && calls.create[0].tariff_plan === 'Standart', JSON.stringify(calls.create));
  check('checkord polled for order 777001', calls.checkord.length >= 1, JSON.stringify(calls.checkord));
  check('update-subscription POST body has order_id 777001', gotUpdate && gotUpdate.status() === 200 && updatedBody?.order_id === 777001, JSON.stringify(updatedBody));
  check('success toast shown', /Оплата прошла успешно/.test(toast), toast);
  check('redirected to /user/dashboard + payment_completed flag', final.path === '/user/dashboard' && final.paid === 'true', JSON.stringify(final));
  check('payment flow: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ---------------------------------------------------------------- */
console.log('\n--- D. Mobile payment flow -> Kaspi redirect ---');
{
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ru-RU',
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
  });
  const page = await ctx.newPage();
  let kaspiUrl = '';
  await page.route('**/tariffs/api/check-auth', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user_id: 4242 }) }));
  await page.route('**/tariffs/api/create-payment', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ order_id: 555123 }) }));
  await page.route('https://kaspi.kz/**', async (r) => {
    kaspiUrl = r.request().url();
    await r.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: '<!doctype html><title>Kaspi Pay stub</title><h1>Kaspi Pay (QA stub)</h1>' });
  });
  await page.goto(base + '/tariffs', { waitUntil: 'networkidle' });
  await sleep(2000);
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; document.getElementById('tariffs-plans').scrollIntoView(); });
  await sleep(600);
  await page.locator('#tariffs-plans button[data-plan="Basic"]').click();
  await page.waitForURL('https://kaspi.kz/**', { timeout: 8000 }).catch(() => {});
  await sleep(700);
  check('mobile: redirects to Kaspi with service_id and order id', /^https:\/\/kaspi\.kz\/pay\/NSCompany\?service_id=6692&10661=555123$/.test(kaspiUrl), kaspiUrl || page.url());
  check('mobile: arrives on Kaspi stub', page.url().startsWith('https://kaspi.kz/'), page.url());
  await ctx.close();
}

/* ---------------------------------------------------------------- */
console.log('\n--- E. Payment error handling (create-payment 500) ---');
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ru-RU' });
  const page = await ctx.newPage();
  await page.route('**/tariffs/api/check-auth', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user_id: 4242 }) }));
  await page.route('**/tariffs/api/create-payment', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ detail: 'boom' }) }));
  await page.goto(base + '/tariffs', { waitUntil: 'networkidle' });
  await sleep(2200);
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; document.getElementById('tariffs-plans').scrollIntoView(); });
  await sleep(500);
  const btn = page.locator('#tariffs-plans button[data-plan="Premium"]');
  await btn.click();
  await sleep(900);
  const state = await page.evaluate(() => ({
    toast: document.querySelector('.toast-host .toast')?.textContent.replace(/\s+/g, ' ').trim() || '',
    disabled: document.querySelector('#tariffs-plans button[data-plan="Premium"]').disabled,
    busy: document.querySelector('#tariffs-plans button[data-plan="Premium"]').getAttribute('aria-busy'),
    modalShown: !!document.getElementById('paymentModal')?.classList.contains('show'),
  }));
  check('create-payment 500: error toast shown', /Ошибка при создании счёта/.test(state.toast), state.toast);
  check('create-payment 500: button restored, no QR modal', !state.disabled && !state.busy && !state.modalShown, JSON.stringify(state));
  await ctx.close();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n================ EXTENDED SUMMARY: ${results.length - failed.length}/${results.length} passed ================`);
if (failed.length) { console.log('FAILED:'); failed.forEach((f) => console.log(' - ' + f.name + (f.detail ? ' :: ' + f.detail : ''))); }
fs.writeFileSync(resultsPath, JSON.stringify({ date: new Date().toISOString(), passed: results.length - failed.length, total: results.length, results }, null, 2));
await browser.close();
process.exit(failed.length ? 1 : 0);
