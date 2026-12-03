import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const env = Object.fromEntries(
  fs.readFileSync(path.join(ROOT, '.env.live'), 'utf8')
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith('#') && line.includes('='))
    .map((line) => {
      const i = line.indexOf('=');
      return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
    }),
);
const base = 'https://fasilitas-sikpsn.kemenlh.go.id';
const form = new FormData();
form.append('email', env.SIKPSN_EMAIL);
form.append('password', env.SIKPSN_PASSWORD);
const login = await fetch(`${base}/api/login`, { method: 'POST', body: form, headers: { Accept: 'application/json', Origin: base } });
const cookie = (login.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');
const token = (cookie.match(/auth_session=([^;]+)/) || [])[1];
const res = await fetch(`${base}/api/app/waste-entries/facilities`, {
  headers: { Accept: 'application/json', Origin: base, Cookie: cookie, Authorization: `Bearer ${token}` },
});
const body = await res.json();
const data = body.data || [];
fs.writeFileSync(path.join(ROOT, 'data', 'production-facilities.json'), JSON.stringify({
  fetched_at: new Date().toISOString(),
  meta: body.meta,
  data,
}, null, 2));
const counts = data.reduce((acc, item) => {
  acc[item.type] = (acc[item.type] || 0) + 1;
  return acc;
}, {});
console.log('status', res.status, 'count', data.length);
console.log('types', counts);
for (const item of data.filter((x) => ['tpa', 'tps3r'].includes(x.type))) {
  console.log(item.type, item.id, item.name, '|', item.address);
}
