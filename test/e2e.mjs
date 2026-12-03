import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:4100';
const DIR = path.join(ROOT, 'screenshots');
fs.mkdirSync(DIR, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const errors = [];
let step = 0;
function ok(message) { step += 1; console.log(`[OK ${String(step).padStart(2, '0')}] ${message}`); }
function assert(cond, message) { if (!cond) throw new Error(`GAGAL: ${message}`); }
async function shot(page, name, fullPage = true) {
  await page.waitForTimeout(500);
  if (await page.locator('.toast').count()) await page.waitForTimeout(4200);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(200);
  await page.mouse.move(0, 0);
  await page.screenshot({ path: path.join(DIR, `${name}.png`), fullPage });
  console.log(`  → ${name}.png`);
}

const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, locale: 'id-ID', timezoneId: 'Asia/Jakarta' });
const page = await context.newPage();
page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('401')) errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(e.message));
page.on('requestfailed', (r) => { if (!r.url().includes('favicon')) errors.push(`${r.url()} ${r.failure()?.errorText || ''}`); });

try {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await shot(page, '01-login-desktop');
  ok('Halaman login tampil');

  await page.getByRole('button', { name: /TPA Bantan/i }).click();
  await page.getByRole('button', { name: /^Masuk$/ }).click();
  await page.waitForURL(`${BASE}/`, { timeout: 15000 });
  await page.getByText('Selamat datang kembali').waitFor();
  await shot(page, '02-dashboard-desktop');
  ok('Login demo TPA dan dashboard tampil');

  assert(await page.getByText('Data input terbaru').isVisible(), 'bagian data terbaru tidak tampil');
  assert(await page.getByText('Ringkasan bulan ini').isVisible(), 'ringkasan bulan ini tidak tampil');

  await page.goto(`${BASE}/input/masuk`, { waitUntil: 'networkidle' });
  await shot(page, '03-form-masuk');
  ok('Form input sampah masuk tampil');

  await page.locator('#amount').fill('17.5');
  await page.getByRole('button', { name: /Pilih kendaraan pengangkut/i }).click();
  await page.getByRole('button', { name: /D 8123 AB/i }).click();
  await page.getByRole('button', { name: /Pilih sumber sampah/i }).click();
  await page.getByRole('button', { name: /TPS 3R Balai Makam/i }).click();
  await page.getByRole('button', { name: /Masukkan hasil pemilahan/i }).click();
  await page.locator('.breakdown-row').filter({ hasText: 'Sisa Makanan' }).locator('input').fill('3,5');
  await page.locator('.breakdown-row').filter({ hasText: /^PET/ }).locator('input').fill('1,2');
  await page.locator('#notes').fill('Uji coba input dari versi web.');
  await shot(page, '04-form-masuk-terisi');
  await page.getByRole('button', { name: /Simpan Data/i }).click();
  await page.waitForURL(`${BASE}/data`, { timeout: 15000 });
  ok('Data berhasil disimpan dan diarahkan ke daftar data');
  await shot(page, '05-data-list');

  await page.locator('.entry-card').filter({ hasText: '17,5' }).first().click();
  await page.waitForURL(/\/data\/ent-/, { timeout: 10000 });
  await shot(page, '06-detail-data');
  ok('Halaman detail data tampil');

  await page.goto(`${BASE}/input/pemilahan`, { waitUntil: 'networkidle' });
  await page.locator('#amount').fill('3.4');
  await page.getByRole('button', { name: /Simpan Data/i }).click();
  await page.waitForURL(`${BASE}/data`, { timeout: 15000 });
  await page.getByText('3,4 M³').first().waitFor({ timeout: 10000 });
  assert(await page.locator('.entry-card').filter({ hasText: '3,4' }).count() > 0, 'entri pemilahan muncul di daftar');
  ok('Input pemilahan tersimpan');

  await page.goto(`${BASE}/input/keluar`, { waitUntil: 'networkidle' });
  await page.locator('#amount').fill('4.6');
  await page.getByRole('button', { name: /Pilih tujuan fasilitas/i }).click();
  await page.getByRole('button', { name: /Insinerator Chevron/i }).click();
  await page.getByRole('button', { name: /Simpan Data/i }).click();
  await page.waitForURL(`${BASE}/data`, { timeout: 15000 });
  await page.getByText('4,6 M³').first().waitFor({ timeout: 10000 });
  assert(await page.locator('.entry-card').filter({ hasText: '4,6' }).count() > 0, 'entri keluar muncul di daftar');
  ok('Input sampah keluar tersimpan');

  await page.goto(`${BASE}/tpa`, { waitUntil: 'networkidle' });
  await shot(page, '07-data-tpa');
  ok('Halaman Data TPA tampil');
  assert(await page.getByText('Input TPA terbuka').isVisible(), 'status input TPA tidak terbuka');

  await page.getByRole('tab', { name: /Gas Metan/i }).click();
  await shot(page, '08-tpa-gas-metan');
  await page.getByRole('tab', { name: /Uji Lab/i }).click();
  await shot(page, '09-tpa-uji-lab');
  ok('Tab gas metan dan uji lab tampil');

  await page.getByRole('tab', { name: /Gas Metan/i }).click();
  await page.getByRole('button', { name: /Tambah Data/i }).click();
  await page.locator('.modal').waitFor();
  await shot(page, '10-modal-gas-metan', false);
  await page.getByRole('button', { name: /^Batal$/ }).click();
  ok('Modal form gas metan terbuka dan tertutup');

  await page.goto(`${BASE}/profil`, { waitUntil: 'networkidle' });
  await shot(page, '11-profil');
  ok('Halaman profil tampil');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  await shot(page, '12-dashboard-mobile', false);
  await page.goto(`${BASE}/input/masuk`, { waitUntil: 'networkidle' });
  await shot(page, '13-form-mobile', false);
  await page.goto(`${BASE}/data`, { waitUntil: 'networkidle' });
  await shot(page, '14-data-mobile', false);
  ok('Tampilan mobile dashboard, form, dan data tampil');

  if (errors.length) {
    console.log('\nGALAT KONSOL:');
    for (const error of errors) console.log(' -', error);
    throw new Error(`${errors.length} galat konsol/permintaan`);
  }
  console.log(`\nSemua ${step} pemeriksaan lulus.`);
} finally {
  await browser.close();
}
