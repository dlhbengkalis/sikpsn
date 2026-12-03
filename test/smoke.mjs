import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:4100';
let cookie = '';
let checks = 0;

function assert(cond, message) {
  if (!cond) throw new Error(`GAGAL: ${message}`);
  checks += 1;
  console.log(`[OK] ${message}`);
}

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { ...(options.headers || {}), ...(cookie ? { cookie } : {}) },
  });
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  return { res, body, status: res.status, headers: res.headers };
}

const health = await request('/api/health');
assert(health.status === 200 && health.body.ok === true, 'Health check merespons');

const unauth = await request('/api/bootstrap');
assert(unauth.status === 401, 'Bootstrap tanpa sesi ditolak (401)');

const login = await request('/api/auth/login', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ email: 'operator@sikpsn.go.id', password: 'sikpsn123' }),
});
assert(login.status === 200 && login.body.user?.email === 'operator@sikpsn.go.id', 'Login operator TPA berhasil');
const setCookies = login.headers.getSetCookie?.() || [];
assert(setCookies.length > 0, 'Cookie sesi dikirim server');
cookie = setCookies[0].split(';')[0];

const bootstrap = await request('/api/bootstrap');
assert(bootstrap.status === 200, 'Bootstrap dengan sesi berhasil');
assert(bootstrap.body.facility.type === 'tpa', 'Fasilitas demo bertipe TPA');
assert(bootstrap.body.vehicles.length > 0, 'Daftar kendaraan tersedia');
assert(bootstrap.body.tpa_status.inputs_enabled === true, 'Status input TPA terbuka');

const entryPayload = {
  kind: 'masuk',
  occurred_at: new Date().toISOString(),
  vehicle_id: bootstrap.body.vehicles[0].id,
  source_facility_id: '85206',
  unit: 'M3',
  amount: 9.25,
  breakdown: { daur_ulang_logam: 0.5, plastik_pet: 1.1, lainnya_sisa_makanan: 2.4 },
  notes: 'Uji API otomatis.',
};
const created = await request('/api/entries', {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(entryPayload),
});
assert(created.status === 201 && created.body.data.amount === 9.25, 'Membuat entri sampah masuk');
assert(created.body.data.sorted_total === 4, 'Total pemilahan dihitung otomatis');
const entryId = created.body.data.id;

const detail = await request(`/api/entries/${entryId}`);
assert(detail.status === 200 && detail.body.data.breakdown.plastik_pet === 1.1, 'Detail entri memuat rincian pemilahan');

const list = await request('/api/entries?page=1&limit=5');
assert(list.status === 200 && list.body.total >= 1 && list.body.data.length === 5, 'Daftar entri dengan paginasi');

const pdf = fs.readFileSync(path.join(ROOT, 'data', 'uploads', 'demo-uji-lab-1.pdf'));
const form = new FormData();
form.append('tanggal', new Date().toISOString().slice(0, 10));
form.append('luas', '123.5');
form.append('files', new Blob([pdf], { type: 'application/pdf' }), 'berita-acara-uji.pdf');
const penutupan = await request('/api/tpa/penutupan', { method: 'POST', body: form });
assert(penutupan.status === 201 && penutupan.body.data.files.length === 1, 'Unggah penutupan harian dengan lampiran');
const penId = penutupan.body.data.id;

const penList = await request('/api/tpa/penutupan');
assert(penList.status === 200 && penList.body.data.some((p) => p.id === penId), 'Penutupan muncul di daftar');

const editForm = new FormData();
editForm.append('tanggal', new Date().toISOString().slice(0, 10));
editForm.append('luas', '130');
editForm.append('keep_files', JSON.stringify(penutupan.body.data.files.map((f) => f.name)));
const edit = await request(`/api/tpa/penutupan/${penId}`, { method: 'PUT', body: editForm });
assert(edit.status === 200 && edit.body.data.luas === 130, 'Edit penutupan harian berhasil');

const delPen = await request(`/api/tpa/penutupan/${penId}`, { method: 'DELETE' });
assert(delPen.status === 200, 'Hapus penutupan harian berhasil');

const gasForm = new FormData();
gasForm.append('period', '2026-09');
gasForm.append('utilized', '0');
gasForm.append('notes', 'Uji API gas metan.');
const gas = await request('/api/tpa/gas-metan', { method: 'POST', body: gasForm });
assert(gas.status === 200 || gas.status === 201, 'Simpan data gas metan');
const gasList = await request('/api/tpa/gas-metan');
assert(gasList.status === 200 && gasList.body.data.some((g) => g.period === '2026-09'), 'Gas metan muncul di daftar');
const gasId = gasList.body.data.find((g) => g.period === '2026-09').id;
const delGas = await request(`/api/tpa/gas-metan/${gasId}`, { method: 'DELETE' });
assert(delGas.status === 200, 'Hapus gas metan berhasil');

const labForm = new FormData();
labForm.append('tanggal', new Date().toISOString().slice(0, 10));
labForm.append('file', new Blob([pdf], { type: 'application/pdf' }), 'uji-lab.pdf');
const lab = await request('/api/tpa/uji-lab', { method: 'POST', body: labForm });
assert(lab.status === 201 && lab.body.data.files.length === 1, 'Unggah uji lab PDF');
const labId = lab.body.data.id;
const labList = await request('/api/tpa/uji-lab');
assert(labList.status === 200 && labList.body.data.some((l) => l.id === labId), 'Uji lab muncul di daftar');
const delLab = await request(`/api/tpa/uji-lab/${labId}`, { method: 'DELETE' });
assert(delLab.status === 200, 'Hapus uji lab berhasil');

const badLab = new FormData();
badLab.append('tanggal', new Date().toISOString().slice(0, 10));
badLab.append('file', new Blob([Buffer.from('bukan pdf')], { type: 'text/plain' }), 'salah.txt');
const badLabRes = await request('/api/tpa/uji-lab', { method: 'POST', body: badLab });
assert(badLabRes.status === 400, 'Uji lab menolak file non-PDF');

const logout = await request('/api/auth/logout', { method: 'POST' });
assert(logout.status === 200, 'Logout berhasil');
const afterLogout = await request('/api/auth/me');
assert(afterLogout.status === 401, 'Sesi tidak valid setelah logout');

console.log(`\n${checks} pemeriksaan API lulus.`);
