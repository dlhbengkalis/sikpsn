/**
 * Uji adapter mode produksi memakai server mock, bukan SIKPSN asli.
 * Memvalidasi login, bootstrap, daftar, detail, dan payload POST.
 */
import http from 'node:http';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MOCK_PORT = 4210;
const APP_PORT = 4110;
const BASE = `http://127.0.0.1:${APP_PORT}`;
const MOCK = `http://127.0.0.1:${MOCK_PORT}`;
let checks = 0;
let lastPost = null;

function ok(cond, message) {
  if (!cond) throw new Error(`GAGAL: ${message}`);
  checks += 1;
  console.log(`[OK] ${message}`);
}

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
  notes: 'Data mock',
};

const mock = http.createServer((req, res) => {
  const url = new URL(req.url, MOCK);
  const json = (body, headers = {}) => {
    res.writeHead(200, { 'content-type': 'application/json', ...headers });
    res.end(JSON.stringify(body));
  };
  const cookie = req.headers.cookie || '';
  if (url.pathname === '/api/login') {
    return json({ message: 'Login successful' }, { 'set-cookie': 'auth_session=mock-token; Path=/; HttpOnly' });
  }
  if (!cookie.includes('auth_session=')) {
    res.writeHead(401, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ error: 'Unauthorized' }));
  }
  if (url.pathname === '/api/validate-session') return json({ authenticated: true, user: { id: 123, email: 'operator@mock.go.id' } });
  if (url.pathname === '/api/users/info') {
    return json({
      user: { id: 123, name: 'Operator Mock', email: 'operator@mock.go.id', user_type: 'USER', status: 'ACTIVE' },
      facility: { id: 9001, type: 'tpa' },
      location: { province: { code: '14', name: 'Riau' }, city: { code: '14.03', name: 'Kab. Bengkalis' } },
    });
  }
  if (url.pathname === '/api/app/waste-entries/facilities') {
    return json({
      success: true,
      data: [
        { id: 9001, name: 'TPA Uji', type: 'tpa', address: 'Jl. Uji', city_code: '14.03' },
        { id: 9002, name: 'TPS3R Uji', type: 'tps3r', address: 'Jl. Sumber', city_code: '14.03' },
        { id: 9003, name: 'RDF Uji', type: 'sumberenergi', address: 'Jl. Tujuan', city_code: '14.03' },
      ],
      meta: { city_code: '14.03', city_name: 'Kab. Bengkalis', total_facilities: 3 },
    });
  }
  if (url.pathname === '/api/vehicles') {
    return json([
      { id: 1, license_number: 'D 1 AB', type: 'Truk', volume: '6', administrasi: { city_code: '14.03' } },
      { id: 2, license_number: 'D 2 CD', type: 'Arm Roll', volume: '12', administrasi: { city_code: '14.03' } },
    ]);
  }
  if (url.pathname === '/api/app/tpa/status') return json({ inputs_enabled: true });
  if (url.pathname === '/api/app/waste-entries' && req.method === 'GET') {
    return json({
      success: true,
      data: [entry],
      pagination: { total: 1, page: 1, limit: 5, totalPages: 1, hasNextPage: false, hasPrevPage: false },
    });
  }
  if (url.pathname === '/api/app/waste-entries' && req.method === 'POST') {
    let raw = '';
    req.on('data', (chunk) => { raw += chunk; });
    req.on('end', () => {
      lastPost = JSON.parse(raw);
      return json({ success: true, data: { ...entry, ...lastPost, id: 777 } });
    });
    return;
  }
  if (url.pathname.startsWith('/api/app/waste-entries/')) {
    return json({ success: true, data: entry });
  }
  res.writeHead(404, { 'content-type': 'application/json' });
  res.end(JSON.stringify({ error: 'mock not found' }));
});

await new Promise((resolve) => mock.listen(MOCK_PORT, '127.0.0.1', resolve));
console.log(`Mock produksi di ${MOCK}`);

const app = spawn(process.execPath, ['server/src/index.js'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(APP_PORT), SIKPSN_BASE_URL: MOCK },
  stdio: 'ignore',
});

async function waitForServer() {
  for (let i = 0; i < 40; i += 1) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch { /* tunggu */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Server uji tidak siap.');
}

try {
  await waitForServer();
  const login = await fetch(`${BASE}/api/live/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'operator@mock.go.id', password: 'mock' }),
  });
  const loginBody = await login.json();
  ok(login.status === 200 && loginBody.mode === 'live', 'Login mode live berhasil');
  const cookie = (login.headers.getSetCookie?.() || [])[0]?.split(';')[0] || '';
  ok(cookie.startsWith('sikpsn_session='), 'Cookie sesi live dibuat');

  const bootRes = await fetch(`${BASE}/api/bootstrap`, { headers: { cookie } });
  const boot = await bootRes.json();
  ok(boot.mode === 'live' && boot.facility.id === '9001', 'Bootstrap live memuat fasilitas operator');
  ok(boot.facilities.length === 3 && boot.vehicles.length === 2, 'Fasilitas dan kendaraan produksi termuat');
  ok(boot.tpa_status.inputs_enabled === true, 'Status TPA produksi terbaca');

  const dashRes = await fetch(`${BASE}/api/dashboard`, { headers: { cookie } });
  const dash = await dashRes.json();
  ok(dash.recent.length === 1 && dash.recent[0].amount === 12.5, 'Dashboard memetakan sampah masuk');
  ok(dash.recent[0].kind === 'masuk' && dash.recent[0].sorted_total === 6.25, 'Jenis dan total pemilahan benar');

  const listRes = await fetch(`${BASE}/api/entries?page=1&limit=8`, { headers: { cookie } });
  const list = await listRes.json();
  ok(list.total === 1 && list.data[0].id === '501', 'Daftar entri produksi termuat');

  const detailRes = await fetch(`${BASE}/api/entries/501`, { headers: { cookie } });
  const detail = await detailRes.json();
  ok(detail.data.breakdown.plastik_pet === 1.2, 'Detail produksi memuat rincian pemilahan');

  const postRes = await fetch(`${BASE}/api/entries`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie },
    body: JSON.stringify({
      kind: 'masuk',
      occurred_at: '2026-12-03T02:00:00.000Z',
      vehicle_id: '1',
      source_facility_id: '9002',
      unit: 'M3',
      amount: 3.5,
      breakdown: { plastik_pet: 1.2 },
      sorted_total: 1.2,
    }),
  });
  ok(postRes.status === 201, 'POST entri live diterima');
  ok(lastPost.facility_id === 9001 && lastPost.facility_type === 'tpa', 'Payload menyertakan fasilitas pencatat');
  ok(lastPost.sumber_sampah_id === 9002 && lastPost.facility_from_type === 'TPS3R', 'Payload menyertakan sumber sampah');
  ok(lastPost.waste_amount === 3.5 && lastPost.total_pemilahan === 1.2, 'Payload menyertakan jumlah dan total pemilahan');
  ok(lastPost.form_version === 'v2' && lastPost.plastik_pet === 1.2, 'Payload menyertakan rincian v2');
  ok(lastPost.timestamp === '2026-12-03T02:00:00.000Z', 'Timestamp payload memakai ISO UTC');

  const tpaRes = await fetch(`${BASE}/api/tpa/penutupan`, { headers: { cookie } });
  ok(tpaRes.status === 501, 'Modul TPA produksi ditolak dengan pesan terkontrol');

  console.log(`\n${checks} pemeriksaan adapter live (mock) lulus.`);
} finally {
  app.kill();
  await new Promise((resolve) => mock.close(resolve));
}
