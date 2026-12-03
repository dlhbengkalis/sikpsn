/**
 * Probe read-only ke API produksi SIKPSN.
 *
 * 1. Salin .env.live.example menjadi .env.live
 * 2. Isi SIKPSN_EMAIL dan SIKPSN_PASSWORD dengan akun operator resmi
 * 3. Jalankan: npm run live:probe
 *
 * Skrip ini hanya login dan membaca data. Tidak menulis/mengubah data produksi.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const envFile = path.join(ROOT, '.env.live');

function readEnv(file) {
  if (!fs.existsSync(file)) return {};
  const env = {};
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue;
    const idx = line.indexOf('=');
    if (idx === -1) continue;
    env[line.slice(0, idx).trim()] = line.slice(idx + 1).trim();
  }
  return env;
}

const env = readEnv(envFile);
const base = (env.SIKPSN_BASE_URL || 'https://fasilitas-sikpsn.kemenlh.go.id').replace(/\/$/, '');
const email = env.SIKPSN_EMAIL;
const password = env.SIKPSN_PASSWORD;

if (!email || !password || password === 'isi_kata_sandi_di_sini') {
  console.error('Kredensial belum diisi.');
  console.error('Salin .env.live.example menjadi .env.live, lalu isi SIKPSN_EMAIL dan SIKPSN_PASSWORD.');
  console.error('Jangan mengirim kata sandi lewat chat.');
  process.exit(1);
}

function mask(value) {
  if (!value) return '';
  return value.length <= 12 ? '***' : `${value.slice(0, 6)}…${value.slice(-4)}`;
}

function shape(value, depth = 0) {
  if (value === null) return null;
  if (Array.isArray(value)) return value.length ? [shape(value[0], depth + 1)] : [];
  if (typeof value === 'object') {
    if (depth > 3) return '{…}';
    return Object.fromEntries(Object.entries(value).slice(0, 30).map(([k, v]) => [k, shape(v, depth + 1)]));
  }
  return typeof value;
}

async function readJson(res) {
  const text = await res.text();
  try { return JSON.parse(text); } catch { return text.slice(0, 800); }
}

console.log(`Base URL : ${base}`);
console.log(`Email    : ${email.replace(/(.{2}).*(@.*)/, '$1***$2')}`);

// --- login ---------------------------------------------------------------
const form = new FormData();
form.append('email', email);
form.append('password', password);
const login = await fetch(`${base}/api/login`, {
  method: 'POST',
  body: form,
  redirect: 'manual',
  headers: { Accept: 'application/json', Origin: base },
});
const setCookies = login.headers.getSetCookie?.() || [];
const cookie = setCookies.map((item) => item.split(';')[0]).join('; ');
console.log('\n[LOGIN]');
console.log('status        :', login.status);
console.log('location      :', login.headers.get('location'));
console.log('content-type  :', login.headers.get('content-type'));
console.log('set-cookie    :', setCookies.length ? setCookies.map((c) => mask(c.split(';')[0])) : '(tidak ada)');
const loginBody = await readJson(login);
console.log('body          :', typeof loginBody === 'string' ? loginBody : JSON.stringify(shape(loginBody)));

if (!cookie) {
  console.log('\nTidak ada cookie sesi. Login belum berhasil — periksa kredensial.');
  process.exit(2);
}

async function getJson(url, label, bearer = false) {
  const headers = { Accept: 'application/json', Origin: base, Cookie: cookie };
  if (bearer) headers.Authorization = `Bearer ${cookie.replace(/^auth_session=/, '')}`;
  const res = await fetch(url, { headers, redirect: 'manual' });
  const body = await readJson(res);
  console.log(`\n[${label}]`);
  console.log('status :', res.status);
  console.log('body   :', typeof body === 'string' ? body.slice(0, 800) : JSON.stringify(shape(body), null, 2));
  return { res, body };
}

// --- validasi sesi -------------------------------------------------------
const session = await getJson(`${base}/api/validate-session`, 'VALIDATE SESSION', true);
const user = session.body?.user;
if (user?.id) {
  await getJson(`${base}/api/users/info?userId=${encodeURIComponent(user.id)}`, 'USER INFO');
}
await getJson(`${base}/api/app/waste-entries/facilities`, 'FACILITIES', true);
await getJson(`${base}/api/app/waste-entries?limit=3&page=1`, 'WASTE ENTRIES', true);

console.log('\nProbe read-only selesai. Tidak ada data yang ditulis.');
