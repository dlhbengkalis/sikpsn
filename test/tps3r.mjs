import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:4100';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'id-ID', timezoneId: 'Asia/Jakarta' });
const page = await context.newPage();
let checks = 0;
const ok = (msg) => { checks += 1; console.log(`[OK] ${msg}`); };

await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
await page.getByRole('button', { name: /TPS 3R Balai Makam/i }).click();
await page.getByRole('button', { name: /^Masuk$/ }).click();
await page.waitForURL(`${BASE}/`);
await page.getByText('TPS 3R Balai Makam').first().waitFor();
ok('Login akun TPS3R');

if (await page.getByRole('link', { name: 'Data TPA' }).count()) throw new Error('Menu Data TPA seharusnya tidak ada untuk TPS3R');
ok('Menu Data TPA tidak tampil untuk TPS3R');

await page.goto(`${BASE}/tpa`, { waitUntil: 'networkidle' });
await page.getByText('Bukan fasilitas TPA').waitFor();
ok('Halaman TPA menolak fasilitas non-TPA');

await page.goto(`${BASE}/input/masuk`, { waitUntil: 'networkidle' });
await page.getByRole('button', { name: /Masukkan hasil pemilahan/i }).click();
await page.getByText('Daur Ulang').first().waitFor();
ok('Form input TPS3R memakai rincian pemilahan');

await page.goto(`${BASE}/profil`, { waitUntil: 'networkidle' });
await page.getByText('TPS 3R Balai Makam').first().waitFor();
ok('Profil menampilkan fasilitas TPS3R');

console.log(`\n${checks} pemeriksaan akun TPS3R lulus.`);
await browser.close();
