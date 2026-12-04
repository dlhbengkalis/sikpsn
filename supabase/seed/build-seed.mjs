// Membuat supabase/seed/seed.sql dari server/src/facilities.production.json + data demo (setara server/src/seed.js).
// Jalankan: node supabase/seed/build-seed.mjs [path-facilities.json]
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const facFile = process.argv[2] || path.join(here, '../../server/src/facilities.production.json');
const prod = JSON.parse(fs.readFileSync(facFile, 'utf8'));

const s = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const n = (v) => (v === null || v === undefined ? 'null' : String(v));
const j = (v) => (v === null || v === undefined ? 'null' : `${s(JSON.stringify(v))}::jsonb`);
const hash = (pw) => {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${crypto.scryptSync(pw, salt, 64).toString('hex')}`;
};
// Waktu relatif dihitung di database agar data demo selalu "terbaru" saat seed dijalankan.
const ago = (days, h = 8, m = 0) => `(date_trunc('day', now() at time zone 'Asia/Jakarta') - interval '${days} day' + interval '${h} hour ${m} minute') at time zone 'Asia/Jakarta'`;
const dayAgo = (days) => `(now() at time zone 'Asia/Jakarta')::date - ${days}`;

const out = [];
out.push('-- dibuat otomatis oleh build-seed.mjs; aman dijalankan ulang (reset data demo)');
out.push('begin;');
out.push('delete from sikpsn.sessions; delete from sikpsn.live_sessions; delete from sikpsn.uji_lab; delete from sikpsn.gas_metan; delete from sikpsn.penutupan; delete from sikpsn.waste_entries; delete from sikpsn.vehicles; delete from sikpsn.users; delete from sikpsn.facilities;');

const norm = (t) => { const v = String(t || '').toLowerCase(); return v === 'sumberenergi' ? 'sumber_energi' : v; };
const facRows = prod.data.map((f) => `(${s(String(f.id ?? f.id_fasilitas))}, ${s(String(f.nama_fasilitas || f.name || '').trim())}, ${s(norm(f.facility_type || f.type))}, ${s(String(f.address || '').trim())}, ${s(prod.meta?.city_name || 'Kab. Bengkalis')}, 'Riau')`);
facRows.push("('lainnya', 'Lainnya', 'lainnya', '', '', '')");
out.push(`insert into sikpsn.facilities (id, name, type, address, city, province) values\n  ${facRows.join(',\n  ')};`);

out.push(`insert into sikpsn.users (id, email, password_hash, name, role, facility_id) values
  ('usr-rina', 'operator@sikpsn.go.id', ${s(hash('sikpsn123'))}, 'Rina Nurhayati', 'Operator Fasilitas', '85210'),
  ('usr-agus', 'tps3r@sikpsn.go.id', ${s(hash('sikpsn123'))}, 'Agus Setiawan', 'Operator Fasilitas', '85206');`);

out.push(`insert into sikpsn.vehicles (id, user_id, license_number, type, capacity, city_code) values
  ('veh-1', 'usr-rina', 'BM 8123 AB', 'Truk Compactor', '6 M³', 'Bengkalis'),
  ('veh-2', 'usr-rina', 'BM 8456 CD', 'Arm Roll', '12 M³', 'Bengkalis'),
  ('veh-3', 'usr-rina', 'BM 8790 EF', 'Pick-up', '2 M³', 'Bengkalis'),
  ('veh-4', 'usr-agus', 'BM 9012 GH', 'Truk Terbuka', '4 M³', 'Bengkalis');`);

const b1 = { daur_ulang_kaca: 0.4, daur_ulang_kain_tekstil: 0.2, daur_ulang_logam: 0.35, daur_ulang_karet_kulit: 0.1, daur_ulang_lainnya: 0.15, kerajinan_kaca: 0.1, kerajinan_kain_tekstil: 0.12, kerajinan_logam: 0.08, kerajinan_karet_kulit: 0.05, kerajinan_lainnya: 0.06, plastik_pet: 1.1, plastik_hdpe: 0.8, plastik_ldpe: 0.6, plastik_pp: 0.7, plastik_ps: 0.25, plastik_pvc: 0.15, plastik_fleksibel: 0.9, plastik_lainnya: 0.3, kertas_kardus: 1.4, kertas_karton: 0.8, kertas_hvs: 0.5, kertas_ubc: 0.3, kertas_lainnya: 0.25, lainnya_pakan_ternak: 1.2, lainnya_sisa_makanan: 4.6, lainnya_ranting_daun: 2.3, lainnya_residu: 1.1 };
const b2 = { daur_ulang_kaca: 0.3, daur_ulang_logam: 0.4, daur_ulang_lainnya: 0.2, kerajinan_kain_tekstil: 0.1, kerajinan_lainnya: 0.1, plastik_pet: 1.3, plastik_hdpe: 0.9, plastik_ldpe: 0.5, plastik_pp: 0.8, plastik_fleksibel: 1.0, kertas_kardus: 1.6, kertas_karton: 0.7, kertas_hvs: 0.4, kertas_ubc: 0.3, lainnya_pakan_ternak: 1.4, lainnya_sisa_makanan: 5.2, lainnya_ranting_daun: 2.6, lainnya_residu: 1.3 };
const b3 = { daur_ulang_kaca: 0.25, daur_ulang_logam: 0.3, daur_ulang_karet_kulit: 0.1, plastik_pet: 0.9, plastik_hdpe: 0.6, plastik_pp: 0.5, plastik_fleksibel: 0.7, kertas_kardus: 1.1, kertas_karton: 0.5, kertas_hvs: 0.3, lainnya_sisa_makanan: 3.4, lainnya_ranting_daun: 1.8, lainnya_residu: 0.8 };
const sum = (o) => Math.round(Object.values(o).reduce((a, b) => a + b, 0) * 1000) / 1000;

const entries = [
  ['ent-1', 'usr-rina', '85210', 'masuk', ago(0, 7, 45), 'veh-1', '85206', null, 'M3', 24.8, b1, 'Setoran pagi dari TPS3R.'],
  ['ent-2', 'usr-rina', '85210', 'keluar', ago(0, 13, 20), 'veh-2', null, '85199', 'M3', 8.2, null, 'Pengiriman residu.'],
  ['ent-3', 'usr-rina', '85210', 'pemilahan', ago(1, 10, 15), null, null, null, 'M3', 6.4, null, 'Pemilahan manual area sortir.'],
  ['ent-4', 'usr-rina', '85210', 'masuk', ago(1, 8, 10), 'veh-2', '85143', null, 'M3', 31.2, b2, null],
  ['ent-5', 'usr-rina', '85210', 'keluar', ago(2, 15, 40), 'veh-1', null, '85199', 'M3', 12.5, null, null],
  ['ent-6', 'usr-rina', '85210', 'masuk', ago(2, 7, 20), 'veh-3', '85159', null, 'M3', 28.6, b3, null],
  ['ent-7', 'usr-rina', '85210', 'pemilahan', ago(3, 11, 5), null, null, null, 'M3', 5.8, null, null],
  ['ent-8', 'usr-rina', '85210', 'masuk', ago(4, 8, 5), 'veh-1', '85206', null, 'M3', 22.4, b1, null],
  ['ent-9', 'usr-rina', '85210', 'keluar', ago(6, 14, 30), 'veh-2', null, '85125', 'M3', 3.75, null, 'Pengiriman bahan baku kompos.'],
  ['ent-10', 'usr-rina', '85210', 'masuk', ago(8, 9, 15), 'veh-2', '85143', null, 'M3', 19.7, b2, null],
  ['ent-11', 'usr-rina', '85210', 'pemilahan', ago(10, 10, 0), null, null, null, 'TON', 2.35, null, null],
  ['ent-12', 'usr-rina', '85210', 'masuk', ago(12, 7, 50), 'veh-1', '85206', null, 'M3', 26.1, b3, null],
  ['ent-t1', 'usr-agus', '85206', 'masuk', ago(0, 8, 30), 'veh-4', '85159', null, 'M3', 9.4, b3, null],
  ['ent-t2', 'usr-agus', '85206', 'pemilahan', ago(1, 13, 15), null, null, null, 'M3', 4.2, null, null],
  ['ent-t3', 'usr-agus', '85206', 'keluar', ago(2, 9, 45), 'veh-4', null, '85210', 'M3', 3.1, null, null],
];
out.push(`insert into sikpsn.waste_entries (id, user_id, facility_id, kind, occurred_at, vehicle_id, source_facility_id, dest_facility_id, unit, amount, sorted_total, breakdown, notes, created_at) values\n  ${entries.map(([id, u, f, k, when, v, src, dst, unit, amt, b, notes]) => `(${s(id)}, ${s(u)}, ${s(f)}, ${s(k)}, ${when}, ${s(v)}, ${s(src)}, ${s(dst)}, ${s(unit)}, ${n(amt)}, ${b ? n(sum(b)) : 'null'}, ${j(b)}, ${s(notes)}, ${when})`).join(',\n  ')};`);

// Lampiran demo: file PDF-nya dibuat & diunggah otomatis oleh Edge Function saat pertama dipakai.
const df = (name, original) => ({ name, original_name: original, size: 0, type: 'application/pdf' });
const pen1 = [df('demo-penutupan-1.pdf', 'berita-acara-penutupan-harian.pdf')];
const pen2 = [df('demo-penutupan-2.pdf', 'berita-acara-penutupan-harian.pdf')];
const lab1 = [df('demo-uji-lab-1.pdf', 'laporan-uji-lab-kualitas-air.pdf')];
const lab2 = [df('demo-uji-lab-2.pdf', 'laporan-uji-lab-kualitas-air.pdf')];
const gas1 = [df('demo-gas-metan.pdf', 'laporan-pemanfaatan-gas-metan.pdf')];

out.push(`insert into sikpsn.penutupan (id, facility_id, user_id, tanggal, luas, files, created_at, updated_at) values
  ('pen-1', '85210', 'usr-rina', ${dayAgo(2)}, 150.5, ${j(pen1)}, ${ago(2)}, ${ago(2)}),
  ('pen-2', '85210', 'usr-rina', ${dayAgo(9)}, 142.0, ${j(pen2)}, ${ago(9)}, ${ago(9)}),
  ('pen-3', '85210', 'usr-rina', ${dayAgo(16)}, 138.75, '[]', ${ago(16)}, ${ago(16)});`);

const period = (monthsBack) => `to_char((now() at time zone 'Asia/Jakarta') - interval '${monthsBack} month', 'YYYY-MM')`;
out.push(`insert into sikpsn.gas_metan (id, facility_id, user_id, period, utilized, notes, files, created_at, updated_at) values
  ('gas-1', '85210', 'usr-rina', ${period(0)}, true, 'Dimanfaatkan untuk pembangkit listrik 5 kW.', ${j(gas1)}, ${ago(1)}, ${ago(1)}),
  ('gas-2', '85210', 'usr-rina', ${period(1)}, true, 'Dimanfaatkan untuk kebutuhan listrik area sortir.', '[]', ${ago(32)}, ${ago(32)}),
  ('gas-3', '85210', 'usr-rina', ${period(2)}, false, 'Tidak dimanfaatkan, kandungan metan di bawah ambang.', '[]', ${ago(63)}, ${ago(63)});`);

out.push(`insert into sikpsn.uji_lab (id, facility_id, user_id, tanggal, files, created_at) values
  ('lab-1', '85210', 'usr-rina', ${dayAgo(7)}, ${j(lab1)}, ${ago(7)}),
  ('lab-2', '85210', 'usr-rina', ${dayAgo(21)}, ${j(lab2)}, ${ago(21)});`);

out.push('commit;');
const target = path.join(here, 'seed.sql');
fs.writeFileSync(target, `${out.join('\n\n')}\n`);
console.log(`Tulis ${target}`);
