// Screenshot suite for DocSign Premium preview.
// Usage:
//   node screenshots.mjs              # all key screenshots
// Env:
//   CHROME_PATH  - path to Chrome/Chromium (optional)
//   PREVIEW_URL  - default http://127.0.0.1:4173
//   SHOT_DIR     - default ../screenshots
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const outDir = process.env.SHOT_DIR || path.resolve(fileURLToPath(new URL('.', import.meta.url)), '..', 'screenshots');
const base = process.env.PREVIEW_URL || 'http://127.0.0.1:4173';
const exe = process.env.CHROME_PATH || undefined;
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ executablePath: exe, headless: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function autoScroll(page) {
  await page.evaluate(async () => {
    const html = document.documentElement;
    const prev = html.style.scrollBehavior;
    html.style.scrollBehavior = 'auto';
    const step = Math.max(260, Math.floor(window.innerHeight * 0.55));
    const max = html.scrollHeight - window.innerHeight;
    for (let y = 0; y <= max; y += step) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 140));
    }
    window.scrollTo(0, max);
    await new Promise((r) => setTimeout(r, 500));
    html.style.scrollBehavior = prev;
    window.scrollTo(0, 0);
    await new Promise((r) => setTimeout(r, 500));
  });
}

async function capture(name, url, width, height, { fullPage = true, scale = 1, sections = [] } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, locale: 'ru-RU' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base + url, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await sleep(2800);
  await page.screenshot({ path: path.join(outDir, `${name}-above.png`) });
  if (fullPage) {
    await autoScroll(page);
    await sleep(450);
    await page.screenshot({ path: path.join(outDir, `${name}-full.png`), fullPage: true });
  }
  for (const [label, sel] of sections) {
    await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; });
    await page.locator(sel).first().scrollIntoViewIfNeeded();
    await sleep(900);
    await page.screenshot({ path: path.join(outDir, `${name}-${label}.png`) });
  }
  console.log(`${name} ${width}x${height}: ${errors.length ? 'ERRORS: ' + errors.join(' | ') : 'ok'}`);
  await ctx.close();
}

const homeSections = [
  ['advantages', '#advantages'], ['how', '#how'], ['features', '#features'],
  ['security', '#security'], ['pricing', '#pricing'], ['faq', '#faq'],
  ['cta', '.cta-final'], ['footer', '.site-footer'],
];

await capture('wide', '/', 1680, 945, { fullPage: false });
await capture('desktop', '/', 1440, 1000, { sections: homeSections });
await capture('tablet', '/', 820, 1180);
await capture('mobile', '/', 390, 844, { scale: 2, sections: [['advantages', '#advantages'], ['how', '#how'], ['features', '#features'], ['security', '#security'], ['pricing', '#pricing'], ['faq', '#faq'], ['cta', '.cta-final'], ['footer', '.site-footer']] });
await capture('tariffs-desktop', '/tariffs', 1440, 1000);
await capture('tariffs-mobile', '/tariffs', 390, 844, { scale: 2 });

await browser.close();
