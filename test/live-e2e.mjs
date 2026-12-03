import http from 'node:http';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MOCK_PORT = 4211;
const APP_PORT = 4111;
const BASE = `http://127.0.0.1:${APP_PORT}`;
const MOCK = `http://127.0.0.1:${MOCK_PORT}`;
let lastPost = null;

const entry = {
  id: 501,
  sampah_masuk: '12.5',
  sampah_keluar: null,
  total_pemilahan: '6.25',
  unit_type: 'M3',
  timestamp: '2026-12-03T01:00:00.000Z',
  submitted_date: '2026-12-03 08:00:00',
  facility_from_id: 9002,
  facility_from_name: 'TPS3R Uji',
  facility_from_type: 'tps3r',
  facility_to_id: null,
  facility_to_name: null,
  vehicle: { id: 1, license_number: 'D 1 AB', type: 'Truk', volume: '6' },
  breakdown: { plastik_pet: 1.2, lainnya_sisa_makanan: 5.05 },
};

const mock = http.createServer((req, res) => {
  const url = new URL(req.url, MOCK);
  const json = (body, headers = {}) => {
    res.writeHead(200, { 'content-type': 'application/json', ...headers });
    res.end(JSON.stringify(body));
  };
  if (url.pathname === '/api/login') return json({ message: 'Login successful' }, { 'set-cookie': 'auth_session=mock-token; Path=/; HttpOnly' });
  if (!(req.headers.cookie || '').includes('auth_session=')) {
    res.writeHead(401, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ error: 'Unauthorized' }));
  }
  if (url.pathname === '/api/validate-session') return json({ authenticated: true, user: { id: 123, email: 'operator@mock.go.id' } });
  if (url.pathname === '/api/users/info') return json({
    user: { id: 123, name: 'Operator Mock', email: 'operator@mock.go.id', user_type: 'USER', status: 'ACTIVE' },
    facility: { id: 9001, type: 'tpa' },
    location: { province: { name: 'Riau' }, city: { name: 'Kab. Bengkalis' } },
  });
  if (url.pathname === '/api/app/waste-entries/facilities') return json({
    success: true,
    data: [
      { id: 9001, name: 'TPA Uji', type: 'tpa', address: 'Jl. Uji', city_code: '14.03' },
      { id: 9002, name: 'TPS3R Uji', type: 'tps3r', address: 'Jl. Sumber', city_code: '14.03' },
      { id: 9003, name: 'RDF Uji', type: 'sumberenergi', address: 'Jl. Tujuan', city_code: '14.03' },
    ],
    meta: { city_code: '14.03', city_name: 'Kab. Bengkalis', total_facilities: 3 },
  });
  if (url.pathname === '/api/vehicles') return json([
    { id: 1, license_number: 'D 1 AB', type: 'Truk', volume: '6' },
    { id: 2, license_number: 'D 2 CD', type: 'Arm Roll', volume: '12' },
  ]);
  if (url.pathname === '/api/app/tpa/status') return json({ inputs_enabled: true });
  if (url.pathname === '/api/app/waste-entries' && req.method === 'GET') return json({
    success: true,
    data: [entry],
    pagination: { total: 1, page: 1, limit: 8, totalPages: 1, hasNextPage: false, hasPrevPage: false },
  });
  if (url.pathname === '/api/app/waste-entries' && req.method === 'POST') {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      lastPost = JSON.parse(raw);
      json({ success: true, data: { ...entry, ...lastPost, id: 777 } });
    });
    return;
  }
  if (url.pathname.startsWith('/api/app/waste-entries/')) return json({ success: true, data: entry });
  res.writeHead(404, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ error: 'mock not found' }));
});

await new Promise((resolve) => mock.listen(MOCK_PORT, '127.0.0.1', resolve));
const app = spawn(process.execPath, ['server/src/index.js'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(APP_PORT), SIKPSN_BASE_URL: MOCK },
  stdio: 'ignore',
});

async function waitForServer() {
  for (let i = 0; i < 40; i += 1) {
    try { if ((await fetch(`${BASE}/api/health`)).ok) return; } catch { /* wait */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Server uji tidak siap.');
}

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 960 }, locale: 'id-ID', timezoneId: 'Asia/Jakarta' });
const page = await context.newPage();
let checks = 0;
const ok = (cond, msg) => { if (!cond) throw new Error(`GAGAL: ${msg}`); checks += 1; console.log(`[OK] ${msg}`); };

try {
  await waitForServer();
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
  await page.getByRole('tab', { name: /SIKPSN Produksi/i }).click();
  await page.locator('#email').fill('operator@mock.go.id');
  await page.locator('#password').fill('mock');
  await page.getByRole('button', { name: /Masuk ke SIKPSN/i }).click();
  await page.waitForURL(`${BASE}/`, { timeout: 20000 });
  await page.getByText('Mode produksi SIKPSN').first().waitFor();
  ok(await page.getByText('Produksi', { exact: true }).first().isVisible(), 'Badge mode produksi tampil');
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(ROOT, 'screenshots', '17-live-dashboard-mock.png'), fullPage: true });
  ok(await page.getByText('Ringkasan agregat bulan ini belum tersedia').isVisible(), 'Catatan statistik produksi tampil');

  await page.goto(`${BASE}/input/masuk`, { waitUntil: 'networkidle' });
  await page.locator('#amount').fill('3.5');
  await page.getByRole('button', { name: /Pilih kendaraan pengangkut/i }).click();
  await page.getByRole('button', { name: /D 1 AB/i }).click();
  await page.getByRole('button', { name: /Pilih sumber sampah/i }).click();
  await page.getByRole('button', { name: /TPS3R Uji/i }).click();
  await page.getByRole('button', { name: /Masukkan hasil pemilahan/i }).click();
  await page.locator('.breakdown-row').filter({ hasText: /^PET/ }).locator('input').fill('1,2');
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(ROOT, 'screenshots', '18-live-form-mock.png'), fullPage: true });
  await page.getByRole('button', { name: /Simpan Data/i }).click();
  await page.waitForURL(`${BASE}/data`, { timeout: 20000 });
  await page.getByText('Menampilkan data langsung dari SIKPSN produksi').waitFor();
  ok(lastPost && lastPost.facility_id === 9001 && lastPost.waste_amount === 3.5, 'Form live mengirim payload produksi');
  ok(lastPost.facility_from_id === 9002 && lastPost.form_version === 'v2', 'Payload live memuat sumber dan rincian');
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(ROOT, 'screenshots', '19-live-data-mock.png'), fullPage: false });

  await page.goto(`${BASE}/tpa`, { waitUntil: 'networkidle' });
  ok(await page.getByText('Modul TPA produksi belum diaktifkan').isVisible(), 'Modul TPA live menampilkan batasan');

  await page.goto(`${BASE}/profil`, { waitUntil: 'networkidle' });
  ok(await page.getByText('Terhubung ke SIKPSN produksi', { exact: true }).first().isVisible(), 'Profil menandai mode produksi');

  console.log(`\n${checks} pemeriksaan UI live (mock) lulus.`);
} finally {
  await browser.close();
  app.kill();
  await new Promise((resolve) => mock.close(resolve));
}
