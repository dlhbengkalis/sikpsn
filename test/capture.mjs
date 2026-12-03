import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:4100';
const DIR = path.join(ROOT, 'screenshots');
fs.mkdirSync(DIR, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, locale: 'id-ID', timezoneId: 'Asia/Jakarta' });
const page = await context.newPage();

async function shot(name, fullPage = true, delay = 700) {
  await page.waitForTimeout(delay);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(200);
  await page.mouse.move(0, 0);
  await page.screenshot({ path: path.join(DIR, `${name}.png`), fullPage });
  console.log(`→ ${name}.png`);
}

try {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await shot('01-login-desktop');
  await page.getByRole('tab', { name: /SIKPSN Produksi/i }).click();
  await shot('16-login-produksi', false, 350);
  await page.getByRole('tab', { name: /Demo lokal/i }).click();

  await page.getByRole('button', { name: /TPA Bantan/i }).click();
  await page.getByRole('button', { name: /^Masuk$/ }).click();
  await page.waitForURL(`${BASE}/`);
  await page.getByText('Selamat datang kembali').waitFor();
  await shot('02-dashboard-desktop');

  await page.goto(`${BASE}/input/masuk`, { waitUntil: 'networkidle' });
  await shot('03-form-masuk');

  await page.locator('#amount').fill('17.5');
  await page.getByRole('button', { name: /Pilih kendaraan pengangkut/i }).click();
  await page.getByRole('button', { name: /D 8123 AB/i }).click();
  await page.getByRole('button', { name: /Pilih sumber sampah/i }).click();
  await page.getByRole('button', { name: /TPS 3R Balai Makam/i }).click();
  await page.getByRole('button', { name: /Masukkan hasil pemilahan/i }).click();
  await page.locator('.breakdown-row').filter({ hasText: 'Sisa Makanan' }).locator('input').fill('3,5');
  await page.locator('.breakdown-row').filter({ hasText: /^PET/ }).locator('input').fill('1,2');
  await page.locator('#notes').fill('Contoh pengisian: setoran pagi dari TPS 3R Balai Makam.');
  await shot('04-form-masuk-terisi');

  await page.goto(`${BASE}/data`, { waitUntil: 'networkidle' });
  await page.getByText('Data Input').first().waitFor();
  await shot('05-data-list');

  await page.locator('.entry-card').filter({ hasText: '24,8' }).first().click();
  await page.getByText('Detail Data').first().waitFor();
  await shot('06-detail-data');

  await page.goto(`${BASE}/tpa`, { waitUntil: 'networkidle' });
  await page.getByText('Input TPA terbuka').waitFor();
  await shot('07-data-tpa');

  await page.getByRole('tab', { name: /Gas Metan/i }).click();
  await shot('08-tpa-gas-metan', true, 300);

  await page.getByRole('tab', { name: /Uji Lab/i }).click();
  await shot('09-tpa-uji-lab', true, 300);

  await page.getByRole('tab', { name: /Gas Metan/i }).click();
  await page.getByRole('button', { name: /Tambah Data/i }).click();
  await page.locator('.modal').waitFor();
  await shot('10-modal-gas-metan', false, 350);
  await page.getByRole('button', { name: /^Batal$/ }).click();

  await page.goto(`${BASE}/profil`, { waitUntil: 'networkidle' });
  await shot('11-profil');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await page.getByText('Selamat datang kembali').waitFor();
  await shot('12-dashboard-mobile', false, 350);
  await page.goto(`${BASE}/input/masuk`, { waitUntil: 'networkidle' });
  await shot('13-form-mobile', false, 350);
  await page.goto(`${BASE}/data`, { waitUntil: 'networkidle' });
  await shot('14-data-mobile', false, 350);
  await page.goto(`${BASE}/tpa`, { waitUntil: 'networkidle' });
  await shot('15-tpa-mobile', false, 350);
  console.log('Screenshot final selesai.');
} finally {
  await browser.close();
}
