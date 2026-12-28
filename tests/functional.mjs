import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Configure via environment variables:
//   CHROME_PATH  - path to Chrome/Chromium (default: Playwright browser if omitted)
//   PREVIEW_URL  - base URL of the preview server (default: http://127.0.0.1:4173)
//   SHOT_DIR     - where to save screenshots (default: ../screenshots)
const exe = process.env.CHROME_PATH || undefined;
const outDir = process.env.SHOT_DIR || path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..', 'screenshots');
const resultsPath = process.env.RESULTS_PATH || fileURLToPath(new URL('./functional-results.json', import.meta.url));
const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4173';
const browser = await chromium.launch({ executablePath: exe, headless: true });

const results = [];
function check(name, cond, detail = '') {
  results.push({ name, ok: Boolean(cond), detail });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -- ' + detail : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(page, fn, arg, timeout = 8000) {
  try {
    await page.waitForFunction(fn, arg, { timeout, polling: 100 });
    return true;
  } catch {
    return false;
  }
}

async function autoScroll(page) {
  await page.evaluate(async () => {
    const html = document.documentElement;
    const prev = html.style.scrollBehavior;
    html.style.scrollBehavior = 'auto';
    const max = html.scrollHeight - window.innerHeight;
    for (let y = 0; y <= max; y += Math.floor(window.innerHeight * 0.5)) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 130));
    }
    window.scrollTo(0, max);
    await new Promise((r) => setTimeout(r, 450));
    html.style.scrollBehavior = prev;
    window.scrollTo(0, 0);
    await new Promise((r) => setTimeout(r, 400));
  });
}

async function openPage(ctx, url, setup) {
  const page = await ctx.newPage();
  if (setup) await setup(page);
  const issues = { console: [], pageerror: [], failed: [], bad: [] };
  page.on('console', (m) => { if (m.type() === 'error') issues.console.push(m.text()); });
  page.on('pageerror', (e) => issues.pageerror.push(e.message));
  page.on('requestfailed', (r) => {
    const u = r.url();
    if (!u.startsWith('wss://127.0.0.1:13579')) issues.failed.push(`${u} ${r.failure()?.errorText}`);
  });
  page.on('response', (r) => { if (r.status() >= 400) issues.bad.push(`${r.status()} ${r.url()}`); });
  await page.goto(base + url, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await sleep(2800);
  return { page, issues };
}

/* ======================================================================
   1. DESKTOP HOME
   ====================================================================== */
console.log('\n--- 1. Desktop home structure & visuals (1440x1000) ---');
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ru-RU' });
  const { page, issues } = await openPage(ctx, '/', async (p) => {
    // Simulate NCALayer accepting the socket and closing it when asked to sign.
    await p.routeWebSocket('wss://127.0.0.1:13579/', (ws) => { ws.onMessage(() => ws.close()); });
  });

  const info = await page.evaluate(() => {
    const ids = ['hero', 'advantages', 'how', 'features', 'security', 'pricing', 'faq'];
    const allIds = Array.from(document.querySelectorAll('[id]')).map((e) => e.id);
    const dupIds = allIds.filter((id, i) => allIds.indexOf(id) !== i);
    const anchorTargets = Array.from(document.querySelectorAll('a[href^="#"]'))
      .map((a) => a.getAttribute('href'))
      .filter((h) => h.length > 1)
      .filter((h) => !document.querySelector(h));
    const h1 = document.querySelector('h1')?.textContent.replace(/\s+/g, ' ').trim() || '';
    return {
      title: document.title,
      lang: document.documentElement.lang,
      sections: ids.map((id) => ({ id, present: Boolean(document.getElementById(id)) })),
      header: Boolean(document.querySelector('header.site-header')),
      footer: Boolean(document.querySelector('footer.site-footer')),
      cta: Boolean(document.querySelector('.cta-final')),
      dupIds,
      anchorTargets,
      h1,
      counts: {
        ecp: document.querySelectorAll('#ecp-login').length,
        egov: document.querySelectorAll('#egov-login').length,
        qr: document.querySelectorAll('#egov-qr-container').length,
        status: document.querySelectorAll('#auth-status').length,
        authModal: document.querySelectorAll('#authModal').length,
        egovModal: document.querySelectorAll('#egovSignModal').length,
        navToggle: document.querySelectorAll('#navToggle').length,
        mobileNav: document.querySelectorAll('#mobileNav').length,
      },
      tabs: document.querySelectorAll('[data-feature-tabs] [role="tab"]').length,
      panels: document.querySelectorAll('.feature-panel').length,
      plans: Array.from(document.querySelectorAll('button[data-plan]')).map((b) => b.dataset.plan),
      heroCta: document.querySelector('.hero-actions .btn--primary')?.textContent.replace(/\s+/g, ' ').trim(),
      heroHow: document.querySelector('.hero-actions .link-play')?.textContent.replace(/\s+/g, ' ').trim(),
      heroReliability: document.querySelector('.hero-reliability')?.textContent.replace(/\s+/g, ' ').trim(),
      heroBenefits: document.querySelectorAll('.hero-benefit').length,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
      fonts: {
        manrope: document.fonts.check('700 16px Manrope'),
        cormorant: document.fonts.check('italic 600 16px "Cormorant Garamond"'),
        loaded: Array.from(document.fonts).filter((f) => f.status === 'loaded').map((f) => `${f.family} ${f.weight} ${f.style}`),
      },
      libs: { gsap: !!window.gsap, st: !!window.ScrollTrigger, bs: !!window.bootstrap, qrcodejs: typeof window.QRCode, qrcodegen: typeof window.qrcode },
      brokenUse: document.querySelectorAll('use[href^="/#"]').length,
      tabState: Array.from(document.querySelectorAll('[data-feature-tabs] [role="tab"]')).map((t) => ({ id: t.id, selected: t.getAttribute('aria-selected') })),
      panelHidden: Array.from(document.querySelectorAll('.feature-panel')).map((p) => ({ id: p.id, hidden: p.hidden })),
      faqFirstOpen: document.querySelector('.faq-item')?.classList.contains('is-open') || document.querySelector('.faq-item')?.getAttribute('aria-expanded'),
    };
  });

  check('title mentions DocSign', info.title.includes('DocSign'), info.title);
  check('lang=ru', info.lang === 'ru');
  check('all 7 anchored sections present', info.sections.every((s) => s.present), JSON.stringify(info.sections));
  check('header, footer, final CTA present', info.header && info.footer && info.cta);
  check('no duplicate ids', info.dupIds.length === 0, info.dupIds.join(','));
  check('all in-page anchors resolve', info.anchorTargets.length === 0, info.anchorTargets.join(','));
  check('hero h1 exact required copy', info.h1 === 'Подписывайте документы. Не выходя из дома.', info.h1);
  check('hero CTA "Войти и подписать"', info.heroCta === 'Войти и подписать', info.heroCta);
  check('hero link "Как это работает"', info.heroHow === 'Как это работает', info.heroHow);
  check('hero reliability block mentions Kazakhstan', /Надёжная электронная подпись.*в Казахстане/.test(info.heroReliability), info.heroReliability);
  check('3 hero glass benefit cards', info.heroBenefits === 3);
  check('unique auth/egov/modal ids', Object.values(info.counts).every((n) => n === 1), JSON.stringify(info.counts));
  check('5 feature tabs & 5 panels', info.tabs === 5 && info.panels === 5, `${info.tabs}/${info.panels}`);
  check('tab initial state correct', info.tabState[0].selected === 'true' && info.panelHidden[0].hidden === false && info.panelHidden.slice(1).every((p) => p.hidden), JSON.stringify(info.panelHidden));
  check('pricing plans data-plan Basic/Standart/Premium', JSON.stringify(info.plans) === JSON.stringify(['Basic', 'Standart', 'Premium']), info.plans.join(','));
  check('no horizontal overflow @1440', info.overflow === 0, String(info.overflow));
  check('local fonts loaded (Manrope+Cormorant)', info.fonts.manrope && info.fonts.cormorant, info.fonts.loaded.join(' | '));
  check('vendor libs available', info.libs.gsap && info.libs.st && info.libs.bs && info.libs.qrcodejs === 'function' && info.libs.qrcodegen === 'function', JSON.stringify(info.libs));
  check('no root-prefixed SVG icon refs on home', info.brokenUse === 0, String(info.brokenUse));

  await autoScroll(page);
  const hiddenReveals = await page.evaluate(() => Array.from(document.querySelectorAll('[data-reveal]'))
    .filter((el) => { const cs = getComputedStyle(el); return cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.95; })
    .map((el) => el.className.slice(0, 50)));
  check('all [data-reveal] visible after scroll', hiddenReveals.length === 0, `${hiddenReveals.length} hidden: ${hiddenReveals.slice(0, 5).join(' ; ')}`);
  check('signature stroke drawn', await page.evaluate(() => {
    const p = document.querySelector('.signature-path');
    return p && parseFloat(getComputedStyle(p).strokeDashoffset) < 2;
  }));
  check('scroll progress bar advanced', await page.evaluate(async () => {
    const html = document.documentElement;
    const prev = html.style.scrollBehavior;
    html.style.scrollBehavior = 'auto';
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    window.scrollTo(0, html.scrollHeight);
    await new Promise((r) => setTimeout(r, 450));
    const t = document.querySelector('[data-scroll-progress]').style.transform;
    window.scrollTo(0, 0);
    await new Promise((r) => setTimeout(r, 250));
    html.style.scrollBehavior = prev;
    return /scaleX\(0\.9\d*\)|scaleX\(1/.test(t);
  }));

  /* ---- FAQ ---- */
  console.log('\n--- 2. FAQ accordion ---');
  await page.locator('#faq').scrollIntoViewIfNeeded();
  await sleep(700);
  const q1 = page.locator('#faq-q-1');
  const q2 = page.locator('#faq-q-2');
  check('FAQ first item open by default', await q1.getAttribute('aria-expanded') === 'true');
  await q2.click();
  await sleep(500);
  check('FAQ Q2 opens on click', await q2.getAttribute('aria-expanded') === 'true');
  check('FAQ Q1 closes (single-open)', await q1.getAttribute('aria-expanded') === 'false');
  const h2 = await page.evaluate(() => document.querySelector('#faq-a-2').getBoundingClientRect().height);
  check('FAQ Q2 answer has height', h2 > 30, String(h2));
  await q2.click();
  await sleep(450);
  const h2b = await page.evaluate(() => document.querySelector('#faq-a-2').getBoundingClientRect().height);
  check('FAQ Q2 collapses on second click', await q2.getAttribute('aria-expanded') === 'false' && h2b < 2, String(h2b));

  /* ---- Tabs ---- */
  console.log('\n--- 3. Feature tabs (mouse + keyboard) ---');
  await page.locator('#features').scrollIntoViewIfNeeded();
  await sleep(500);
  await page.locator('#ftab-2').click();
  await sleep(900);
  let tabs = await page.evaluate(() => ({
    sel: Array.from(document.querySelectorAll('.feature-tab')).map((t) => t.getAttribute('aria-selected')),
    hidden: Array.from(document.querySelectorAll('.feature-panel')).map((p) => p.hidden),
  }));
  check('click tab 2 selects panel 2 only', tabs.sel[1] === 'true' && tabs.hidden[1] === false && tabs.hidden.filter((h) => !h).length === 1, JSON.stringify(tabs));
  await page.screenshot({ path: path.join(outDir, 'd-features-tab2.png') });
  await page.keyboard.press('ArrowRight');
  await sleep(350);
  check('ArrowRight moves to tab 3 + focuses it', await page.evaluate(() => document.activeElement?.id === 'ftab-3' && document.getElementById('fpanel-3').hidden === false));
  await page.keyboard.press('End');
  await sleep(350);
  check('End moves to tab 5', await page.evaluate(() => document.activeElement?.id === 'ftab-5' && document.getElementById('fpanel-5').hidden === false));
  await page.screenshot({ path: path.join(outDir, 'd-features-tab5.png') });
  await page.keyboard.press('Home');
  await sleep(350);
  check('Home moves to tab 1', await page.evaluate(() => document.activeElement?.id === 'ftab-1' && document.getElementById('fpanel-1').hidden === false));
  await page.keyboard.press('ArrowUp');
  await sleep(300);
  check('ArrowUp wraps to tab 5', await page.evaluate(() => document.activeElement?.id === 'ftab-5'));

  /* ---- ECP failure path ---- */
  console.log('\n--- 4. Auth modal + ECP failure (no NCALayer) ---');
  await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; window.scrollTo(0, 0); });
  await sleep(400);
  await page.locator('.header-login').click();
  const authShown = await waitFor(page, () => document.getElementById('authModal').classList.contains('show'), null, 4000);
  check('header "Войти" opens #authModal', authShown);
  await sleep(450);
  await page.screenshot({ path: path.join(outDir, 'd-auth-modal.png') });
  await page.locator('#ecp-login').click();
  const ecpDone = await waitFor(page, () => document.getElementById('auth-status')?.dataset.state === 'error', null, 9000);
  check('ECP without NCALayer shows error state', ecpDone, await page.locator('#auth-status').textContent());
  const ecpInfo = await page.evaluate(() => {
    const status = document.getElementById('auth-status');
    const btn = document.getElementById('ecp-login');
    const toast = document.querySelector('[data-toast], .ds-toast, .toast');
    return {
      text: status.textContent,
      visibleClass: status.classList.contains('is-visible'),
      btnDisabled: btn.disabled,
      btnText: btn.textContent.replace(/\s+/g, ' ').trim(),
      toastText: toast ? toast.textContent.replace(/\s+/g, ' ').trim() : null,
    };
  });
  check('error message is user-friendly Russian', /Не удалось войти через ЭЦП/.test(ecpInfo.text) && ecpInfo.visibleClass, ecpInfo.text);
  check('ECP button restored after failure', !ecpInfo.btnDisabled && /Войти с помощью ЭЦП/.test(ecpInfo.btnText), ecpInfo.btnText);
  check('error toast displayed', Boolean(ecpInfo.toastText && /Не удалось войти/.test(ecpInfo.toastText)), ecpInfo.toastText);
  await page.screenshot({ path: path.join(outDir, 'd-auth-ecp-error.png') });
  await page.locator('#authModal .btn-close').click();
  const authHidden = await waitFor(page, () => !document.getElementById('authModal').classList.contains('show'), null, 4000);
  check('auth modal closes', authHidden);
  await sleep(400);

  /* ---- eGov handoff + QR ---- */
  console.log('\n--- 5. eGov Mobile handoff + QR ---');
  await page.locator('.hero-actions .btn--primary').click();
  await waitFor(page, () => document.getElementById('authModal').classList.contains('show'), null, 4000);
  await sleep(400);
  const statusReset = await page.evaluate(() => document.getElementById('auth-status').textContent.trim());
  check('auth error status reset when modal reopened', statusReset === '', JSON.stringify(statusReset));
  const deeplinkResp = page.waitForResponse((r) => r.url().includes('/egovmobile/deeplink'));
  await page.locator('#egov-login').click();
  const dl = await deeplinkResp;
  check('GET /egovmobile/deeplink requested on #egov-login', dl.status() === 200, String(dl.status()));
  const egovShown = await waitFor(page, () => document.getElementById('egovSignModal').classList.contains('show') && !document.getElementById('authModal').classList.contains('show'), null, 5000);
  check('handoff: authModal closes, egovSignModal opens', egovShown);
  const qrReady = await waitFor(page, () => document.getElementById('egov-qr-container')?.dataset.state === 'ready', null, 6000);
  const qrInfo = await page.evaluate(() => {
    const c = document.getElementById('egov-qr-container');
    const canvas = c.querySelector('canvas');
    const img = c.querySelector('img');
    return { state: c.dataset.state, canvas: canvas ? [canvas.width, canvas.height] : null, img: img ? img.src.slice(0, 22) : null, html: c.innerHTML.slice(0, 80) };
  });
  check('QR rendered in #egov-qr-container', qrReady && (qrInfo.canvas || qrInfo.img), JSON.stringify(qrInfo));
  await sleep(500);
  await page.screenshot({ path: path.join(outDir, 'd-egov-modal.png') });
  await page.locator('#egovSignModal .btn-close').click();
  await waitFor(page, () => !document.getElementById('egovSignModal').classList.contains('show'), null, 4000);
  await sleep(400);

  /* ---- Auth service module against preview API ---- */
  console.log('\n--- 6. Auth service module: POST /get + POST /check ---');
  const api = await page.evaluate(async () => {
    try {
      const mod = await import('/static/js/auth_service.js');
      const nonce = await mod.fetchNonce();
      const userId = await mod.sign('preview-signature', nonce);
      return { nonce: typeof nonce === 'string' && nonce.length > 10, userId };
    } catch (e) { return { error: String(e) }; }
  });
  check('fetchNonce() gets nonce from POST /get', api.nonce === true, JSON.stringify(api));
  check('sign(sig, nonce) returns user_id from POST /check', api.userId === 4242, JSON.stringify(api));

  /* ---- Tariff 401 -> confirm (dismiss, accept redirect) ---- */
  console.log('\n--- 7. Pricing button -> 401 -> confirm ---');
  await page.locator('#pricing').scrollIntoViewIfNeeded();
  await sleep(700);
  const dialogs = [];
  page.on('dialog', async (d) => {
    dialogs.push({ type: d.type(), message: d.message() });
    if (dialogs.length === 1) await d.dismiss(); else await d.accept();
  });
  const planBtn = page.locator('#pricing button[data-plan="Standart"]');
  await planBtn.click();
  await sleep(900);
  check('tariff click triggers confirm() (dismiss path)', dialogs.length === 1 && dialogs[0].type === 'confirm' && /необходимо войти в аккаунт/.test(dialogs[0].message), JSON.stringify(dialogs[0]));
  const restored = await page.evaluate(() => {
    const b = document.querySelector('#pricing button[data-plan="Standart"]');
    return { disabled: b.disabled, busy: b.getAttribute('aria-busy'), text: b.textContent.replace(/\s+/g, ' ').trim() };
  });
  check('plan button restored after dismiss', !restored.disabled && !restored.busy && /Выбрать тариф/.test(restored.text), JSON.stringify(restored));
  check('stays on / after dismiss', new URL(page.url()).pathname === '/');
  await page.screenshot({ path: path.join(outDir, 'd-pricing-full.png') });
  await planBtn.click();
  await page.waitForURL((u) => u.pathname === '/', { timeout: 6000 }).catch(() => {});
  await sleep(1200);
  check('accept confirm redirects to auth page /', dialogs.length === 2 && new URL(page.url()).pathname === '/', JSON.stringify(dialogs[1]));

  /* ---- Console / network ---- */
  const unexpectedConsole = issues.console.filter((t) => !/Ошибка аутентификации|WebSocket|ERR_CONNECTION_REFUSED|127\.0\.0\.1:13579|status of 401/.test(t));
  check('no unexpected console errors on home (excluding intentional NCALayer failure)', unexpectedConsole.length === 0, unexpectedConsole.join(' | '));
  check('no uncaught page errors on home', issues.pageerror.length === 0, issues.pageerror.join(' | '));
  check('no failed static requests on home', issues.failed.length === 0, issues.failed.join(' | '));
  const badNonApi = issues.bad.filter((b) => !/\/tariffs\/api\/check-auth|401/.test(b));
  check('no unexpected HTTP >=400 on home', badNonApi.length === 0, badNonApi.join(' | '));
  await ctx.close();
}

/* ======================================================================
   2. TARIFFS PAGE
   ====================================================================== */
console.log('\n--- 8. Tariffs page (1440x1000) ---');
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ru-RU' });
  const { page, issues } = await openPage(ctx, '/tariffs');
  const info = await page.evaluate(() => ({
    title: document.title,
    h1: document.querySelector('h1')?.textContent.replace(/\s+/g, ' ').trim(),
    plans: Array.from(document.querySelectorAll('button[data-plan]')).map((b) => b.dataset.plan),
    amounts: Array.from(document.querySelectorAll('.plan')).map((c) => c.querySelector('.plan__amount')?.textContent),
    limits: Array.from(document.querySelectorAll('.plan__limit')).map((c) => c.textContent.replace(/\s+/g, ' ').trim()),
    soon: Array.from(document.querySelectorAll('.plan__list .plan__soon')).map((s) => s.textContent.trim()),
    popular: document.querySelector('.plan__badge')?.textContent.trim(),
    compareRows: document.querySelectorAll('.compare-table tbody tr').length,
    paySteps: document.querySelectorAll('.pay-step').length,
    faq: document.querySelectorAll('.faq-item').length,
    ecp: document.querySelectorAll('#ecp-login').length,
    egov: document.querySelectorAll('#egov-login').length,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    dupIds: (() => { const a = Array.from(document.querySelectorAll('[id]')).map((e) => e.id); return a.filter((x, i) => a.indexOf(x) !== i); })(),
    anchors: Array.from(document.querySelectorAll('a[href^="#"]')).map((a) => a.getAttribute('href')).filter((h) => h.length > 1).filter((h) => !document.querySelector(h)),
    headerLinks: Array.from(document.querySelectorAll('.main-nav a')).map((a) => a.getAttribute('href')),
    brokenUse: document.querySelectorAll('use[href^="/#"]').length,
    webp: document.querySelectorAll('img').length,
  }));
  check('tariffs title', /Тарифы/.test(info.title) && /DocSign/.test(info.title), info.title);
  check('tariffs h1 mentions tariff', /Выберите тариф/.test(info.h1), info.h1);
  check('tariffs plans Basic/Standart/Premium', JSON.stringify(info.plans) === JSON.stringify(['Basic', 'Standart', 'Premium']), info.plans.join(','));
  check('tariffs prices 1 990 / 3 990 / 7 990', JSON.stringify(info.amounts) === JSON.stringify(['1 990', '3 990', '7 990']), info.amounts.join(' / '));
  check('tariffs limits 10 / 50 / unlimited', /10 документов/.test(info.limits[0]) && /50 документов/.test(info.limits[1]) && /Безлимит/.test(info.limits[2]), info.limits.join(' | '));
  check('templates marked "скоро" x3', info.soon.length === 3 && info.soon.every((s) => s === 'скоро'), info.soon.join(','));
  check('Standart marked "Популярный"', info.popular === 'Популярный', info.popular);
  check('comparison table 4 rows', info.compareRows === 4, String(info.compareRows));
  check('3 payment steps + 4 FAQ items', info.paySteps === 3 && info.faq === 4, `${info.paySteps}/${info.faq}`);
  check('tariffs page has single auth/egov ids', info.ecp === 1 && info.egov === 1);
  check('tariffs no duplicate ids', info.dupIds.length === 0, info.dupIds.join(','));
  check('tariffs in-page anchors resolve', info.anchors.length === 0, info.anchors.join(','));
  check('tariffs nav links point to /#...', info.headerLinks.every((h) => h.startsWith('/#')), info.headerLinks.join(','));
  check('no root-prefixed SVG icon refs on tariffs (incl. nav toggle)', info.brokenUse === 0, String(info.brokenUse));
  check('tariffs no horizontal overflow @1440', info.overflow === 0, String(info.overflow));
  await autoScroll(page);
  const hidden = await page.evaluate(() => Array.from(document.querySelectorAll('[data-reveal]')).filter((el) => {
    const cs = getComputedStyle(el); return cs.visibility === 'hidden' || parseFloat(cs.opacity) < 0.95;
  }).length);
  check('tariffs all [data-reveal] visible after scroll', hidden === 0, String(hidden));

  // FAQ on tariffs
  await page.locator('#tariffs-faq').scrollIntoViewIfNeeded();
  await sleep(500);
  await page.locator('#tfaq-q-2').click();
  await sleep(450);
  check('tariffs FAQ opens Q2', await page.locator('#tfaq-q-2').getAttribute('aria-expanded') === 'true' && await page.locator('#tfaq-q-1').getAttribute('aria-expanded') === 'false');

  // Tariff payment confirm on /tariffs
  await page.locator('#tariffs-plans').scrollIntoViewIfNeeded();
  await sleep(600);
  let msg = '';
  page.once('dialog', async (d) => { msg = d.message(); await d.dismiss(); });
  await page.locator('#tariffs-plans button[data-plan="Premium"]').click();
  await sleep(900);
  check('tariffs plan click -> confirm, stays on /tariffs after dismiss', /необходимо войти/.test(msg) && new URL(page.url()).pathname === '/tariffs', msg);
  await page.screenshot({ path: path.join(outDir, 'tariffs-desktop-above.png') });

  const tariffsConsole = issues.console.filter((t) => !/status of 401/.test(t));
  check('tariffs no console errors (except expected 401 from check-auth)', tariffsConsole.length === 0, tariffsConsole.join(' | '));
  check('tariffs no page errors', issues.pageerror.length === 0, issues.pageerror.join(' | '));
  check('tariffs no failed requests', issues.failed.length === 0, issues.failed.join(' | '));
  const bad = issues.bad.filter((b) => !/401/.test(b));
  check('tariffs no unexpected HTTP >=400', bad.length === 0, bad.join(' | '));
  await ctx.close();
}

/* ======================================================================
   3. MOBILE HOME + MENU
   ====================================================================== */
console.log('\n--- 9. Mobile (390x844): overflow, menu, modals ---');
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ru-RU' });
  const { page, issues } = await openPage(ctx, '/');
  check('mobile no horizontal overflow', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  check('desktop nav hidden on mobile', await page.evaluate(() => getComputedStyle(document.querySelector('.main-nav')).display === 'none' || !document.querySelector('.main-nav').offsetParent));
  check('nav toggle visible on mobile', await page.locator('#navToggle').isVisible());
  const bodyLockBefore = await page.evaluate(() => getComputedStyle(document.body).overflow);
  await page.locator('#navToggle').click();
  await sleep(450);
  const menu = await page.evaluate(() => ({
    open: document.getElementById('mobileNav').classList.contains('is-open'),
    hidden: document.getElementById('mobileNav').hidden,
    expanded: document.getElementById('navToggle').getAttribute('aria-expanded'),
    bodyOverflow: getComputedStyle(document.body).overflow,
    links: document.querySelectorAll('#mobileNav .mobile-nav__link').length,
  }));
  check('mobile menu opens with 5 links + scroll lock', menu.open && !menu.hidden && menu.expanded === 'true' && menu.links === 5 && menu.bodyOverflow === 'hidden', JSON.stringify(menu) + ' before=' + bodyLockBefore);
  await page.screenshot({ path: path.join(outDir, 'm-menu.png') });
  await page.keyboard.press('Escape');
  await sleep(500);
  check('Escape closes mobile menu', await page.evaluate(() => !document.getElementById('mobileNav').classList.contains('is-open') && document.getElementById('navToggle').getAttribute('aria-expanded') === 'false'));

  await page.locator('#navToggle').click();
  await sleep(350);
  await page.locator('#mobileNav .mobile-nav__link[href="#pricing"]').click();
  const landed = await waitFor(page, () => !document.getElementById('mobileNav').classList.contains('is-open') && Math.abs(document.getElementById('pricing').getBoundingClientRect().top) < 160, null, 5000);
  await sleep(300);
  const menuAfter = await page.evaluate(() => ({
    open: document.getElementById('mobileNav').classList.contains('is-open'),
    navOpen: document.body.classList.contains('nav-open'),
    pricingTop: Math.round(document.getElementById('pricing').getBoundingClientRect().top),
    headerH: Math.round(document.getElementById('siteHeader')?.offsetHeight || document.querySelector('.site-header').offsetHeight),
    hash: location.hash,
  }));
  check('menu link closes menu & scrolls to #pricing', landed && !menuAfter.open && !menuAfter.navOpen && menuAfter.pricingTop >= menuAfter.headerH - 2 && menuAfter.pricingTop <= menuAfter.headerH + 32, JSON.stringify(menuAfter));

  // mobile auth modal
  await page.locator('#navToggle').click();
  await sleep(350);
  await page.locator('#mobileNav [data-bs-target="#authModal"]').click();
  const shown = await waitFor(page, () => document.getElementById('authModal').classList.contains('show'), null, 4000);
  await sleep(500);
  check('mobile menu button opens auth modal and closes menu', shown && await page.evaluate(() => !document.getElementById('mobileNav').classList.contains('is-open') && !document.body.classList.contains('nav-open')));
  await page.screenshot({ path: path.join(outDir, 'm-auth-modal.png') });
  const modalFits = await page.evaluate(() => { const r = document.querySelector('#authModal .modal-content').getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth && r.width > 250; });
  check('auth modal fits mobile viewport', modalFits);
  await page.locator('#authModal .btn-close').click();
  await waitFor(page, () => !document.getElementById('authModal').classList.contains('show'), null, 4000);
  await sleep(500);

  // mobile eGov modal
  await page.locator('.hero-actions .btn--primary').scrollIntoViewIfNeeded();
  await sleep(300);
  await page.locator('.hero-actions .btn--primary').click();
  await waitFor(page, () => document.getElementById('authModal').classList.contains('show'), null, 4000);
  await sleep(400);
  await page.locator('#egov-login').click();
  const ok = await waitFor(page, () => document.getElementById('egovSignModal').classList.contains('show') && document.getElementById('egov-qr-container')?.dataset.state === 'ready', null, 6000);
  await sleep(500);
  const fit = await page.evaluate(() => { const r = document.querySelector('#egovSignModal .modal-content').getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth && r.height <= window.innerHeight; });
  check('mobile eGov QR modal opens and fits viewport', ok && fit, JSON.stringify(await page.evaluate(() => { const r = document.querySelector('#egovSignModal .modal-content').getBoundingClientRect(); return [r.left, r.right, r.height, innerHeight]; })));
  await page.screenshot({ path: path.join(outDir, 'm-egov-modal.png') });

  // check all sections no overflow individually
  const wideEls = await page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    const isClipped = (el) => {
      let p = el.parentElement;
      while (p && p !== document.body) {
        const s = getComputedStyle(p);
        if (/(hidden|clip)/.test(s.overflow + ' ' + s.overflowX + ' ' + s.overflowY)) return true;
        p = p.parentElement;
      }
      return false;
    };
    return Array.from(document.querySelectorAll('body *')).filter((el) => {
      if (el.closest('.modal, .svg-sprite, .mobile-nav') || isClipped(el)) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && (r.right > w + 1.5 || r.left < -1.5) && getComputedStyle(el).position !== 'fixed';
    }).slice(0, 8).map((el) => `${el.tagName}.${String(el.className).slice(0, 40)} [${Math.round(el.getBoundingClientRect().left)}..${Math.round(el.getBoundingClientRect().right)}]`);
  });
  check('no element sticks out of mobile viewport', wideEls.length === 0, wideEls.join(' | '));
  check('mobile no unexpected console errors', issues.console.length === 0, issues.console.join(' | '));
  check('mobile no page errors', issues.pageerror.length === 0, issues.pageerror.join(' | '));
  check('mobile no failed requests', issues.failed.length === 0, issues.failed.join(' | '));

  // mobile /tariffs: menu icon must actually render (not an empty button)
  const tp = await ctx.newPage();
  await tp.goto(base + '/tariffs', { waitUntil: 'networkidle' });
  await sleep(900);
  const tariffIcon = await tp.evaluate(() => {
    const t = document.getElementById('navToggle');
    const svg = t.querySelector('.nav-toggle__open');
    const use = svg.querySelector('use');
    const r = svg.getBoundingClientRect();
    const box = svg.getBBox();
    const cs = getComputedStyle(svg);
    return {
      visible: !!t.offsetParent, w: Math.round(r.width), h: Math.round(r.height),
      pathW: Math.round(box.width), pathH: Math.round(box.height),
      stroke: cs.stroke, href: use.getAttribute('href'),
      overflow: document.documentElement.scrollWidth - innerWidth,
    };
  });
  check('mobile /tariffs: nav toggle icon renders + no overflow', tariffIcon.visible && tariffIcon.w >= 20 && tariffIcon.h >= 20 && tariffIcon.pathW >= 10 && tariffIcon.pathH >= 6 && tariffIcon.stroke !== 'none' && tariffIcon.href === '#i-menu' && tariffIcon.overflow === 0, JSON.stringify(tariffIcon));
  await tp.close();
  await ctx.close();
}

/* ======================================================================
   4. TABLET
   ====================================================================== */
console.log('\n--- 10. Tablet (820x1180) ---');
{
  const ctx = await browser.newContext({ viewport: { width: 820, height: 1180 }, locale: 'ru-RU' });
  const { page, issues } = await openPage(ctx, '/');
  check('tablet no horizontal overflow', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), String(await page.evaluate(() => document.documentElement.scrollWidth)));
  const grid = await page.evaluate(() => {
    const firstRowCount = (sel) => {
      const els = Array.from(document.querySelectorAll(sel)).filter((e) => e.getBoundingClientRect().height > 0);
      const tops = els.map((e) => e.getBoundingClientRect().top);
      return tops.reduce((max, top) => Math.max(max, tops.filter((t) => Math.abs(t - top) < 40).length), 0);
    };
    return {
      advRow: firstRowCount('.adv-card'),
      stepsRow: firstRowCount('.how-step'),
      plansRow: firstRowCount('.plan'),
      tabsDir: getComputedStyle(document.querySelector('.feature-tabs')).flexDirection,
      navToggleVisible: getComputedStyle(document.getElementById('navToggle')).display !== 'none',
    };
  });
  check('tablet 820: 2-col advantages, stacked steps & plans, horizontal feature tabs', grid.advRow === 2 && grid.stepsRow === 1 && grid.plansRow === 1 && grid.tabsDir === 'row', JSON.stringify(grid));
  check('tablet 820: demo on the left, steps beside it, heading above', await page.evaluate(() => {
    const [copy, media, steps] = ['.how-copy', '.how-media', '.how-steps'].map((q) => document.querySelector(q).getBoundingClientRect());
    return copy.bottom <= media.top + 1 && media.right <= steps.left + 1;
  }));
  await page.setViewportSize({ width: 768, height: 1024 });
  await sleep(500);
  const grid768 = await page.evaluate(() => ({
    steps: getComputedStyle(document.querySelector('.how-step-list')).gridTemplateColumns.split(' ').length,
    plans: getComputedStyle(document.querySelector('.plans')).gridTemplateColumns.split(' ').length,
    overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }));
  check('768px: steps in one column, plans single column, no overflow', grid768.steps === 1 && grid768.plans === 1 && grid768.overflow === 0, JSON.stringify(grid768));
  await autoScroll(page);
  await sleep(400);
  // after resize ScrollTrigger refresh? triggers may be stale; scroll to top/bottom
  check('tablet no console errors', issues.console.length === 0, issues.console.join(' | '));
  check('tablet no page errors', issues.pageerror.length === 0, issues.pageerror.join(' | '));
  await ctx.close();
}

/* ======================================================================
   5. REDUCED MOTION
   ====================================================================== */
console.log('\n--- 11. prefers-reduced-motion ---');
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', locale: 'ru-RU' });
  const { page, issues } = await openPage(ctx, '/');
  const rm = await page.evaluate(() => {
    const hero = document.querySelector('.hero-anim');
    const stage = document.querySelector('.hero-stage');
    const cs = getComputedStyle(hero);
    return {
      cls: document.documentElement.className,
      motionReady: document.documentElement.classList.contains('motion-ready'),
      heroOpacity: cs.opacity,
      stageOpacity: getComputedStyle(stage).opacity,
      scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior,
      animDuration: getComputedStyle(document.querySelector('.art-seal') || stage).animationDuration,
    };
  });
  check('reduced-motion class applied', /reduced-motion/.test(rm.cls) && /reduced-motion/.test(await page.evaluate(() => document.documentElement.className)), JSON.stringify(rm));
  check('reduced-motion: hero copy & stage immediately visible', parseFloat(rm.heroOpacity) === 1 && parseFloat(rm.stageOpacity) === 1, `${rm.heroOpacity}/${rm.stageOpacity}`);
  check('reduced-motion: smooth scroll disabled', rm.scrollBehavior === 'auto', rm.scrollBehavior);
  check('reduced-motion: reveal items not hidden', await page.evaluate(() => Array.from(document.querySelectorAll('[data-reveal]')).filter((el) => { const c = getComputedStyle(el); return c.visibility === 'hidden' || parseFloat(c.opacity) < 0.95 || c.transform !== 'none'; }).length === 0));
  check('reduced-motion: signing demo frozen on the signed frame', await page.evaluate(() => {
    const op = (q) => +getComputedStyle(document.querySelector(q)).opacity;
    return !window.DocSignHow && op('.demo-scene--done') === 1 && op('.demo-scene--upload') === 0 && op('.demo-bay__empty') === 0;
  }));
  check('reduced-motion: gsap intro not run (no motion-ready)', !rm.motionReady);
  await page.screenshot({ path: path.join(outDir, 'd-reduced-motion-above.png') });
  // modals still work under reduced motion
  await page.locator('.header-login').click();
  check('reduced-motion: auth modal opens', await waitFor(page, () => document.getElementById('authModal').classList.contains('show'), null, 4000));
  check('reduced-motion: no console errors', issues.console.length === 0, issues.console.join(' | '));
  check('reduced-motion: no page errors', issues.pageerror.length === 0, issues.pageerror.join(' | '));
  await ctx.close();
}

/* ======================================================================
   6. NO-JS / GSAP-FAIL FALLBACK (simulate gsap missing)
   ====================================================================== */
console.log('\n--- 12. Fallback without GSAP (block vendor scripts) ---');
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ru-RU' });
  const page = await ctx.newPage();
  await page.route('**/gsap.min.js', (r) => r.abort());
  await page.route('**/ScrollTrigger.min.js', (r) => r.abort());
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
  await sleep(1000);
  const fbInitial = await page.evaluate(() => ({
    cls: document.documentElement.className,
    hiddenHero: Array.from(document.querySelectorAll('.hero-anim')).filter((el) => parseFloat(getComputedStyle(el).opacity) < 0.99).length,
    revealFallback: document.documentElement.classList.contains('reveal-fallback'),
  }));
  await autoScroll(page);
  await sleep(500);
  const fb = await page.evaluate(() => ({
    cls: document.documentElement.className,
    hiddenHero: Array.from(document.querySelectorAll('.hero-anim')).filter((el) => parseFloat(getComputedStyle(el).opacity) < 0.99).length,
    hiddenReveal: Array.from(document.querySelectorAll('[data-reveal]')).filter((el) => parseFloat(getComputedStyle(el).opacity) < 0.99).length,
    tabsWork: (() => { document.getElementById('ftab-3').click(); return !document.getElementById('fpanel-3').hidden; })(),
  }));
  check('no-GSAP fallback applied (reveal-fallback)', fbInitial.revealFallback, fb.cls);
  check('no-GSAP: hero + reveals visible (after scroll)', fb.hiddenHero === 0 && fb.hiddenReveal === 0, JSON.stringify(fb));
  check('no-GSAP: feature tabs still work', fb.tabsWork);
  check('no-GSAP: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ======================================================================
   13. ECP SUCCESS FLOW WITH MOCKED NCALAYER WEBSOCKET
   ====================================================================== */
console.log('\n--- 13. ECP success flow (mock NCALayer WebSocket) ---');
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ru-RU' });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  let signRequest = null;
  await page.routeWebSocket('wss://127.0.0.1:13579/', (ws) => {
    ws.onMessage((message) => {
      try {
        const msg = JSON.parse(message.toString());
        if (msg.method === 'sign') {
          signRequest = msg;
          ws.send(JSON.stringify({ body: { result: ['MOCK-CMS-SIGNATURE'] } }));
        }
      } catch (e) { /* ignore */ }
    });
  });
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  await sleep(2700);
  await page.locator('.header-login').click();
  await waitFor(page, () => document.getElementById('authModal').classList.contains('show'), null, 4000);
  await sleep(350);
  const checkResp = page.waitForResponse((r) => r.url().includes('/check') && r.request().method() === 'POST', { timeout: 8000 });
  const getResp = page.waitForResponse((r) => r.url().endsWith('/get') && r.request().method() === 'POST', { timeout: 8000 });
  await page.locator('#ecp-login').click();
  const gr = await getResp.catch(() => null);
  const cr = await checkResp.catch(() => null);
  await page.waitForURL('**/user/dashboard?user_id=4242', { timeout: 8000 }).catch(() => {});
  await sleep(600);
  check('full ECP flow: POST /get issued', gr && gr.status() === 200, gr ? String(gr.status()) : 'no request');
  check('full ECP flow: sign message contains nonce + CMS params', signRequest && signRequest.module === 'kz.gov.pki.knca.basics' && signRequest.method === 'sign' && typeof signRequest.args?.data === 'string' && signRequest.args.data.length > 10, JSON.stringify({ module: signRequest?.module, method: signRequest?.method, dataLen: signRequest?.args?.data?.length }));
  check('full ECP flow: POST /check issued with signature + nonce', cr && cr.status() === 200 && cr.request().postDataJSON().signature === 'MOCK-CMS-SIGNATURE' && Boolean(cr.request().postDataJSON().nonce), cr ? cr.request().postData() : 'no request');
  check('full ECP flow: redirected to /user/dashboard?user_id=4242', new URL(page.url()).pathname === '/user/dashboard' && new URL(page.url()).searchParams.get('user_id') === '4242', page.url());
  const dash = await page.evaluate(() => ({ h1: document.querySelector('h1')?.textContent || '', text: document.body.textContent.includes('/user/dashboard') }));
  check('dashboard demo page rendered after auth', /Вход выполнен/.test(dash.h1), dash.h1);
  check('ECP success flow: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* ======================================================================
   SUMMARY
   ====================================================================== */
const failed = results.filter((r) => !r.ok);
console.log(`\n================ SUMMARY: ${results.length - failed.length}/${results.length} passed ================`);
if (failed.length) {
  console.log('FAILED:');
  failed.forEach((f) => console.log(' - ' + f.name + (f.detail ? ' :: ' + f.detail : '')));
}
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(resultsPath, JSON.stringify({ date: new Date().toISOString(), passed: results.length - failed.length, total: results.length, results }, null, 2));
await browser.close();
process.exit(failed.length ? 1 : 0);
