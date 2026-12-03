import fs from 'node:fs';
import path from 'node:path';
import { q, isSeeded, saveUpload } from './db.js';
import { hashPassword } from './auth.js';
import { UPLOAD_DIR } from './config.js';

const now = new Date();
const iso = (d) => d.toISOString();
const daysAgo = (n, hour = 8, minute = 0) => {
  const d = new Date(now);
  d.setDate(d.getDate() - n);
  d.setHours(hour, minute, 0, 0);
  return d;
};
const dayKey = (d) => d.toISOString().slice(0, 10);
const periodKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

function pdfBuffer(lines) {
  const content = lines
    .map((line, i) => `BT /F1 ${i === 0 ? 16 : 11} Tf 56 ${780 - i * 24} Td (${line.replace(/[()\\]/g, '\\$&')}) Tj ET`)
    .join('\n');
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
  ];
  let out = '%PDF-1.4\n';
  const offsets = [0];
  objs.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objs.length; i += 1) out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(out);
}

function demoPdf(name, title, lines) {
  const file = path.join(UPLOAD_DIR, name);
  if (!fs.existsSync(file)) fs.writeFileSync(file, pdfBuffer([title, ...lines]));
  return {
    name,
    original_name: `${title.replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase()}.pdf`,
    size: fs.statSync(file).size,
    type: 'application/pdf',
    url: `/api/files/${encodeURIComponent(name)}`,
  };
}

function normalizeFacilityType(type) {
  const value = String(type || '').toLowerCase();
  return value === 'sumberenergi' ? 'sumber_energi' : value;
}

// Data referensi diambil dari API fasilitas SIKPSN untuk Kab. Bengkalis.
// Sumber: GET /api/app/waste-entries/facilities
const productionFacilities = JSON.parse(
  fs.readFileSync(new URL('./facilities.production.json', import.meta.url), 'utf8'),
);
const productionMeta = productionFacilities.meta || {};
const FACILITIES = productionFacilities.data.map((facility) => [
  String(facility.id ?? facility.id_fasilitas),
  String(facility.nama_fasilitas || facility.name || '').trim(),
  normalizeFacilityType(facility.facility_type || facility.type),
  String(facility.address || '').trim(),
  productionMeta.city_name || 'Kab. Bengkalis',
  'Riau',
]);
FACILITIES.push(['lainnya', 'Lainnya', 'lainnya', '', '', '']);

const USERS = [
  {
    id: 'usr-rina',
    email: 'operator@sikpsn.go.id',
    password: 'sikpsn123',
    name: 'Rina Nurhayati',
    role: 'Operator Fasilitas',
    facilityId: '85210',
  },
  {
    id: 'usr-agus',
    email: 'tps3r@sikpsn.go.id',
    password: 'sikpsn123',
    name: 'Agus Setiawan',
    role: 'Operator Fasilitas',
    facilityId: '85206',
  },
];

function breakdown(values) {
  return values;
}

function sum(obj) {
  return Object.values(obj).reduce((a, b) => a + (Number(b) || 0), 0);
}

function insertEntry({ id, userId, facilityId, kind, when, vehicleId, sourceId, destId, unit, amount, breakdownObj, sortedTotal, notes }) {
  q.run(
    `INSERT INTO waste_entries
      (id, user_id, facility_id, kind, occurred_at, vehicle_id, source_facility_id, dest_facility_id, unit, amount, sorted_total, breakdown, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    userId,
    facilityId,
    kind,
    iso(when),
    vehicleId || null,
    sourceId || null,
    destId || null,
    unit || 'M3',
    amount,
    sortedTotal ?? (breakdownObj ? sum(breakdownObj) : null),
    breakdownObj ? JSON.stringify(breakdownObj) : null,
    notes || null,
    iso(when),
  );
}

export function seedDatabase({ force = false } = {}) {
  if (isSeeded() && !force) return false;

  if (force) {
    q.exec(`
      DELETE FROM sessions;
      DELETE FROM uji_lab;
      DELETE FROM gas_metan;
      DELETE FROM penutupan;
      DELETE FROM waste_entries;
      DELETE FROM vehicles;
      DELETE FROM users;
      DELETE FROM facilities;
    `);
  }

  const createdAt = iso(now);
  q.transaction(() => {
    for (const [id, name, type, address, city, province] of FACILITIES) {
      q.run(
        'INSERT INTO facilities (id, name, type, address, city, province, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        id, name, type, address, city, province, createdAt,
      );
    }

    for (const user of USERS) {
      q.run(
        'INSERT INTO users (id, email, password_hash, name, role, facility_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        user.id, user.email, hashPassword(user.password), user.name, user.role, user.facilityId, createdAt,
      );
    }

    const vehicles = [
      ['veh-1', 'usr-rina', 'D 8123 AB', 'Truk Compactor', '6 M³', 'Bandung'],
      ['veh-2', 'usr-rina', 'D 8456 CD', 'Arm Roll', '12 M³', 'Bandung'],
      ['veh-3', 'usr-rina', 'D 8790 EF', 'Pick-up', '2 M³', 'Bandung'],
      ['veh-4', 'usr-agus', 'D 9012 GH', 'Truk Terbuka', '4 M³', 'Bandung'],
    ];
    for (const [id, userId, plate, type, capacity, city] of vehicles) {
      q.run(
        'INSERT INTO vehicles (id, user_id, license_number, type, capacity, city_code, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
        id, userId, plate, type, capacity, city, createdAt,
      );
    }

    const b1 = breakdown({
      daur_ulang_kaca: 0.4, daur_ulang_kain_tekstil: 0.2, daur_ulang_logam: 0.35, daur_ulang_karet_kulit: 0.1, daur_ulang_lainnya: 0.15,
      kerajinan_kaca: 0.1, kerajinan_kain_tekstil: 0.12, kerajinan_logam: 0.08, kerajinan_karet_kulit: 0.05, kerajinan_lainnya: 0.06,
      plastik_pet: 1.1, plastik_hdpe: 0.8, plastik_ldpe: 0.6, plastik_pp: 0.7, plastik_ps: 0.25, plastik_pvc: 0.15, plastik_fleksibel: 0.9, plastik_lainnya: 0.3,
      kertas_kardus: 1.4, kertas_karton: 0.8, kertas_hvs: 0.5, kertas_ubc: 0.3, kertas_lainnya: 0.25,
      lainnya_pakan_ternak: 1.2, lainnya_sisa_makanan: 4.6, lainnya_ranting_daun: 2.3, lainnya_residu: 1.1,
    });
    const b2 = breakdown({
      daur_ulang_kaca: 0.3, daur_ulang_logam: 0.4, daur_ulang_lainnya: 0.2,
      kerajinan_kain_tekstil: 0.1, kerajinan_lainnya: 0.1,
      plastik_pet: 1.3, plastik_hdpe: 0.9, plastik_ldpe: 0.5, plastik_pp: 0.8, plastik_fleksibel: 1.0,
      kertas_kardus: 1.6, kertas_karton: 0.7, kertas_hvs: 0.4, kertas_ubc: 0.3,
      lainnya_pakan_ternak: 1.4, lainnya_sisa_makanan: 5.2, lainnya_ranting_daun: 2.6, lainnya_residu: 1.3,
    });
    const b3 = breakdown({
      daur_ulang_kaca: 0.25, daur_ulang_logam: 0.3, daur_ulang_karet_kulit: 0.1,
      plastik_pet: 0.9, plastik_hdpe: 0.6, plastik_pp: 0.5, plastik_fleksibel: 0.7,
      kertas_kardus: 1.1, kertas_karton: 0.5, kertas_hvs: 0.3,
      lainnya_sisa_makanan: 3.4, lainnya_ranting_daun: 1.8, lainnya_residu: 0.8,
    });

    insertEntry({
      id: 'ent-1', userId: 'usr-rina', facilityId: '85210', kind: 'masuk', when: daysAgo(0, 7, 45),
      vehicleId: 'veh-1', sourceId: '85206', unit: 'M3', amount: 24.8, breakdownObj: b1,
      notes: 'Setoran pagi dari TPS3R Cibiru.',
    });
    insertEntry({
      id: 'ent-2', userId: 'usr-rina', facilityId: '85210', kind: 'keluar', when: daysAgo(0, 13, 20),
      vehicleId: 'veh-2', destId: '85199', unit: 'M3', amount: 8.2,
      notes: 'Pengiriman residu ke fasilitas RDF.',
    });
    insertEntry({
      id: 'ent-3', userId: 'usr-rina', facilityId: '85210', kind: 'pemilahan', when: daysAgo(1, 10, 15),
      vehicleId: null, unit: 'M3', amount: 6.4, notes: 'Pemilahan manual area sortir.',
    });
    insertEntry({
      id: 'ent-4', userId: 'usr-rina', facilityId: '85210', kind: 'masuk', when: daysAgo(1, 8, 10),
      vehicleId: 'veh-2', sourceId: '85143', unit: 'M3', amount: 31.2, breakdownObj: b2,
    });
    insertEntry({
      id: 'ent-5', userId: 'usr-rina', facilityId: '85210', kind: 'keluar', when: daysAgo(2, 15, 40),
      vehicleId: 'veh-1', destId: '85199', unit: 'M3', amount: 12.5,
    });
    insertEntry({
      id: 'ent-6', userId: 'usr-rina', facilityId: '85210', kind: 'masuk', when: daysAgo(2, 7, 20),
      vehicleId: 'veh-3', sourceId: '85159', unit: 'M3', amount: 28.6, breakdownObj: b3,
    });
    insertEntry({
      id: 'ent-7', userId: 'usr-rina', facilityId: '85210', kind: 'pemilahan', when: daysAgo(3, 11, 5),
      unit: 'M3', amount: 5.8,
    });
    insertEntry({
      id: 'ent-8', userId: 'usr-rina', facilityId: '85210', kind: 'masuk', when: daysAgo(4, 8, 5),
      vehicleId: 'veh-1', sourceId: '85206', unit: 'M3', amount: 22.4, breakdownObj: b1,
    });
    insertEntry({
      id: 'ent-9', userId: 'usr-rina', facilityId: '85210', kind: 'keluar', when: daysAgo(6, 14, 30),
      vehicleId: 'veh-2', destId: '85125', unit: 'M3', amount: 3.75,
      notes: 'Pengiriman bahan baku kompos.',
    });
    insertEntry({
      id: 'ent-10', userId: 'usr-rina', facilityId: '85210', kind: 'masuk', when: daysAgo(8, 9, 15),
      vehicleId: 'veh-2', sourceId: '85143', unit: 'M3', amount: 19.7, breakdownObj: b2,
    });
    insertEntry({
      id: 'ent-11', userId: 'usr-rina', facilityId: '85210', kind: 'pemilahan', when: daysAgo(10, 10, 0),
      unit: 'TON', amount: 2.35,
    });
    insertEntry({
      id: 'ent-12', userId: 'usr-rina', facilityId: '85210', kind: 'masuk', when: daysAgo(12, 7, 50),
      vehicleId: 'veh-1', sourceId: '85206', unit: 'M3', amount: 26.1, breakdownObj: b3,
    });

    insertEntry({
      id: 'ent-t1', userId: 'usr-agus', facilityId: '85206', kind: 'masuk', when: daysAgo(0, 8, 30),
      vehicleId: 'veh-4', sourceId: '85159', unit: 'M3', amount: 9.4, breakdownObj: b3,
    });
    insertEntry({
      id: 'ent-t2', userId: 'usr-agus', facilityId: '85206', kind: 'pemilahan', when: daysAgo(1, 13, 15),
      unit: 'M3', amount: 4.2,
    });
    insertEntry({
      id: 'ent-t3', userId: 'usr-agus', facilityId: '85206', kind: 'keluar', when: daysAgo(2, 9, 45),
      vehicleId: 'veh-4', destId: '85210', unit: 'M3', amount: 3.1,
    });

    const file1 = demoPdf('demo-penutupan-1.pdf', 'Berita Acara Penutupan Harian', [
      'TPA Regional Sarimukti',
      'Dokumen ini merupakan lampiran contoh untuk aplikasi web SIKPSN.',
      'Luas area penutupan: 150,5 m2',
      'Petugas: Rina Nurhayati',
    ]);
    const file2 = demoPdf('demo-penutupan-2.pdf', 'Berita Acara Penutupan Harian', [
      'TPA Regional Sarimukti',
      'Dokumen lampiran contoh untuk data penutupan harian.',
      'Luas area penutupan: 142,0 m2',
    ]);
    const file3 = demoPdf('demo-uji-lab-1.pdf', 'Laporan Uji Lab Kualitas Air', [
      'TPA Regional Sarimukti',
      'Parameter: pH, BOD, COD, TSS',
      'Hasil memenuhi baku mutu air limbah.',
    ]);
    const file4 = demoPdf('demo-uji-lab-2.pdf', 'Laporan Uji Lab Kualitas Air', [
      'TPA Regional Sarimukti',
      'Periode pengujian sebelumnya.',
    ]);
    const file5 = demoPdf('demo-gas-metan.pdf', 'Laporan Pemanfaatan Gas Metan', [
      'TPA Regional Sarimukti',
      'Pemanfaatan gas metan untuk pembangkit listrik 5 kW.',
    ]);

    q.run(
      `INSERT INTO penutupan (id, facility_id, user_id, tanggal, luas, files, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      'pen-1', '85210', 'usr-rina', dayKey(daysAgo(2)), 150.5, JSON.stringify([file1]), iso(daysAgo(2)), iso(daysAgo(2)),
    );
    q.run(
      `INSERT INTO penutupan (id, facility_id, user_id, tanggal, luas, files, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      'pen-2', '85210', 'usr-rina', dayKey(daysAgo(9)), 142.0, JSON.stringify([file2]), iso(daysAgo(9)), iso(daysAgo(9)),
    );
    q.run(
      `INSERT INTO penutupan (id, facility_id, user_id, tanggal, luas, files, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      'pen-3', '85210', 'usr-rina', dayKey(daysAgo(16)), 138.75, '[]', iso(daysAgo(16)), iso(daysAgo(16)),
    );

    const currentPeriod = periodKey(now);
    const prev = new Date(now);
    prev.setMonth(prev.getMonth() - 1);
    const prev2 = new Date(now);
    prev2.setMonth(prev2.getMonth() - 2);

    q.run(
      `INSERT INTO gas_metan (id, facility_id, user_id, period, utilized, notes, files, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      'gas-1', '85210', 'usr-rina', currentPeriod, 1,
      'Dimanfaatkan untuk pembangkit listrik 5 kW.', JSON.stringify([file5]), iso(daysAgo(1)), iso(daysAgo(1)),
    );
    q.run(
      `INSERT INTO gas_metan (id, facility_id, user_id, period, utilized, notes, files, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      'gas-2', '85210', 'usr-rina', periodKey(prev), 1,
      'Dimanfaatkan untuk kebutuhan listrik area sortir.', '[]', iso(daysAgo(32)), iso(daysAgo(32)),
    );
    q.run(
      `INSERT INTO gas_metan (id, facility_id, user_id, period, utilized, notes, files, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      'gas-3', '85210', 'usr-rina', periodKey(prev2), 0,
      'Tidak dimanfaatkan, kandungan metan di bawah ambang.', '[]', iso(daysAgo(63)), iso(daysAgo(63)),
    );

    q.run(
      'INSERT INTO uji_lab (id, facility_id, user_id, tanggal, files, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      'lab-1', '85210', 'usr-rina', dayKey(daysAgo(7)), JSON.stringify([file3]), iso(daysAgo(7)),
    );
    q.run(
      'INSERT INTO uji_lab (id, facility_id, user_id, tanggal, files, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      'lab-2', '85210', 'usr-rina', dayKey(daysAgo(21)), JSON.stringify([file4]), iso(daysAgo(21)),
    );
  });

  return true;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isMain) {
  const reset = process.argv.includes('--reset');
  const created = seedDatabase({ force: reset });
  console.log(created ? `Database demo siap${reset ? ' (reset)' : ''}.` : 'Database sudah berisi data. Gunakan --reset untuk menimpa.');
}
