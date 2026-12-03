/**
 * Uji form login produksi lewat server lokal.
 * Membaca kredensial dari .env.live dan tidak mencetak kata sandi.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = process.env.BASE_URL || 'http://127.0.0.1:4100';
const env = Object.fromEntries(
  fs.readFileSync(path.join(ROOT, '.env.live'), 'utf8')
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith('#') && line.includes('='))
    .map((line) => {
      const i = line.indexOf('=');
      return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
    }),
);

const res = await fetch(`${BASE}/api/live/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: env.SIKPSN_EMAIL, password: env.SIKPSN_PASSWORD }),
});
const body = await res.json();
console.log('STATUS', res.status);
console.log('BODY', JSON.stringify({
  mode: body.mode,
  error: body.error,
  code: body.code,
  user: body.user ? { id: body.user.id, role: body.user.role } : undefined,
  facility: body.facility ? { id: body.facility.id, type: body.facility.type } : undefined,
}));

if (res.status === 200) {
  const cookie = (res.headers.getSetCookie?.() || [])[0]?.split(';')[0] || '';
  const boot = await fetch(`${BASE}/api/bootstrap`, { headers: { cookie } });
  const bootBody = await boot.json();
  console.log('BOOTSTRAP', boot.status, JSON.stringify({
    mode: bootBody.mode,
    facility: bootBody.facility,
    vehicles: bootBody.vehicles?.length,
    facilities: bootBody.facilities?.length,
    tpa_status: bootBody.tpa_status,
  }));
}
