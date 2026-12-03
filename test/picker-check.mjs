import { chromium } from 'playwright';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = 'http://127.0.0.1:4100';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, locale: 'id-ID', timezoneId: 'Asia/Jakarta' });
const page = await context.newPage();
try {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /TPA Bantan/i }).click();
  await page.getByRole('button', { name: /^Masuk$/ }).click();
  await page.waitForURL(`${BASE}/`);
  await page.goto(`${BASE}/input/masuk`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /Pilih sumber sampah/i }).click();
  await page.locator('.modal').waitFor();
  console.log('ALL ITEMS', await page.locator('.picker-item').count());
  console.log('FILTERS', await page.locator('.picker-filters button').allTextContents());
  await page.locator('.picker-filters button').filter({ hasText: 'TPA' }).click();
  await page.waitForTimeout(300);
  const tpaItems = await page.locator('.picker-item').allTextContents();
  console.log('TPA ITEMS', tpaItems.map((s) => s.replace(/\s+/g, ' ').trim()));
  const search = page.locator('.modal .search-box input');
  await search.fill('Bukit Batu');
  await page.waitForTimeout(400);
  const items = await page.locator('.picker-item').allTextContents();
  console.log('MATCHES', items.map((s) => s.replace(/\s+/g, ' ').trim()));
  await page.screenshot({ path: path.join(ROOT, 'screenshots', 'picker-bukit-batu.png'), fullPage: false });
  await page.getByRole('button', { name: /TPA Bukit Batu/i }).click();
  console.log('SELECTED', (await page.locator('.select-button').nth(1).innerText()).trim());
} finally {
  await browser.close();
}
