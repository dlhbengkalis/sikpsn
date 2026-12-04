// SIKPSN Fasilitas Persampahan — API (Supabase Edge Function "sikpsn-api")
// Porting dari server/src/index.js + auth.js + live.js (Express + SQLite) ke Deno + Postgres + Storage.
// Deploy dengan "Verify JWT" NONAKTIF: fungsi ini memakai sesi sendiri lewat header X-Sikpsn-Session.
//
// Variabel lingkungan otomatis dari Supabase: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_DB_URL.
// Opsional (Edge Function Secrets):
//   ALLOWED_ORIGINS  daftar origin dipisah koma (default: https://sikpsn.dlhbengkalis.id + localhost dev)
//   ENABLE_LIVE      "false" untuk mematikan mode SIKPSN Produksi
//   SIKPSN_BASE_URL  default https://fasilitas-sikpsn.kemenlh.go.id

import postgres from 'npm:postgres@3.4.5';
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import { Buffer } from 'node:buffer';
import crypto from 'node:crypto';

// ---------------------------------------------------------------- konfigurasi
const ENABLE_LIVE = Deno.env.get('ENABLE_LIVE') !== 'false';
const LIVE_BASE = (Deno.env.get('SIKPSN_BASE_URL') || 'https://fasilitas-sikpsn.kemenlh.go.id').replace(/\/$/, '');
const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS')
  || 'https://sikpsn.dlhbengkalis.id,http://127.0.0.1:5273,http://localhost:5273,http://127.0.0.1:4173,http://localhost:4173')
  .split(',').map((s) => s.trim()).filter(Boolean);
const SESSION_DAYS = 7;
const LIVE_TTL_MS = 8 * 60 * 60 * 1000;
const MAX_FILE_BYTES = 1024 * 1024;
const BUCKET = 'sikpsn';
const SIGNED_URL_SECONDS = 60 * 60;

const FACILITY_TYPE_LABELS: Record<string, string> = {
  tpa: 'TPA',
  tps3r: 'TPS3R',
  banksampahunit: 'Bank Sampah Unit',
  banksampahinduk: 'Bank Sampah Induk',
  kawasanberpengelola: 'Kawasan Berpengelola',
  sektorinformal: 'Sektor Informal',
  kompos: 'Rumah Kompos',
  rumahkompos: 'Rumah Kompos',
  sumber_energi: 'Fasilitas Sumber Energi',
  lainnya: 'Lainnya',
};

const V2_KEYS = [
  'daur_ulang_kaca', 'daur_ulang_kain_tekstil', 'daur_ulang_logam', 'daur_ulang_karet_kulit', 'daur_ulang_lainnya',
  'kerajinan_kaca', 'kerajinan_kain_tekstil', 'kerajinan_logam', 'kerajinan_karet_kulit', 'kerajinan_lainnya',
  'plastik_pet', 'plastik_hdpe', 'plastik_ldpe', 'plastik_pp', 'plastik_ps', 'plastik_pvc', 'plastik_fleksibel', 'plastik_lainnya',
  'kertas_kardus', 'kertas_karton', 'kertas_hvs', 'kertas_ubc', 'kertas_lainnya',
  'lainnya_pakan_ternak', 'lainnya_sisa_makanan', 'lainnya_ranting_daun', 'lainnya_residu',
];
const KOMPOS_KEYS = [
  'kompos_bb_pakan_ternak_sisa_makanan', 'kompos_bb_pakan_ternak_kayu_ranting_daun',
  'kompos_bb_kompos_sisa_makanan', 'kompos_bb_kompos_kayu_ranting_daun',
  'kompos_bb_sumber_energi_sisa_makanan', 'kompos_bb_sumber_energi_kayu_ranting_daun',
];
const ENERGI_KEYS = [
  'sumber_energi_bahan_organik_terkelola_sisa_makanan', 'sumber_energi_bahan_organik_terkelola_kayu_ranting_daun',
  'sumber_energi_bahan_anorganik_terkelola_plastik_keras', 'sumber_energi_bahan_anorganik_terkelola_karet_kulit',
  'sumber_energi_bahan_anorganik_terkelola_kertas_karton', 'sumber_energi_bahan_anorganik_terkelola_kain_tekstil',
  'sumber_energi_bahan_anorganik_terkelola_lainnya',
];
const BREAKDOWN_KEYS = [...V2_KEYS, ...KOMPOS_KEYS, ...ENERGI_KEYS];
const KOMPOS_TYPES = ['kompos', 'rumahkompos'];
const ENERGI_TYPES = ['sumber_energi', 'sumberenergi', 'sumber energi'];
const V2_TYPES = ['tpa', 'tps3r', 'banksampahunit', 'banksampahinduk', 'kawasanberpengelola', 'sektorinformal'];

const ALLOWED_EXT = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp']);
const ALLOWED_MIME = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/webp']);

// ---------------------------------------------------------------- koneksi
const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 3, idle_timeout: 20 });
const storage = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
}).storage;

// ---------------------------------------------------------------- utilitas
class HttpError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code = '') {
    super(message);
    this.status = status;
    if (code) this.code = code;
  }
}
const fail = (status: number, message: string, code = ''): never => { throw new HttpError(status, message, code); };

type Json = Record<string, unknown>;
type Ctx = { req: Request; url: URL; params: Record<string, string>; session: Session | null };
type LocalUser = { id: string; email: string; name: string; role: string; facility_id: string };
type LiveData = Json & {
  cookie: string; token: string; user: Json; facility: Json & { id: string; type: string; prod_type?: string };
  facilities: Array<Json & { id: string; type: string; prod_type?: string; name: string }>;
  vehicles: Json[]; tpa_status: Json;
};
type Session = { mode: 'local'; user: LocalUser; tokenHash: string } | { mode: 'live'; live: LiveData; tokenHash: string };

const iso = (v: unknown) => (v instanceof Date ? v.toISOString() : v == null ? null : String(v));
const sha256 = (t: string) => crypto.createHash('sha256').update(t).digest('hex');
const randomToken = () => crypto.randomBytes(32).toString('hex');
const uuid = () => crypto.randomUUID();
const extname = (name: string) => { const m = /\.[^./\\]+$/.exec(name || ''); return m ? m[0].toLowerCase() : ''; };

function jakartaNow() {
  // Periode & awal bulan mengikuti WIB (server Supabase berjalan dalam UTC).
  return new Date(Date.now() + 7 * 60 * 60 * 1000);
}
function currentPeriod() {
  const d = jakartaNow();
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function verifyPassword(password: string, stored: string) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return expected.length === candidate.length && crypto.timingSafeEqual(expected, candidate);
}

// ---------------------------------------------------------------- file / storage
type StoredFile = { name: string; original_name: string; size: number; type: string; url?: string };

function pdfBuffer(lines: string[]) {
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
  return new Uint8Array(Buffer.from(out));
}

const DEMO_FILES: Record<string, string[]> = {
  'demo-penutupan-1.pdf': ['Berita Acara Penutupan Harian', 'TPA (data demo)', 'Lampiran contoh untuk aplikasi web SIKPSN.', 'Luas area penutupan: 150,5 m2'],
  'demo-penutupan-2.pdf': ['Berita Acara Penutupan Harian', 'TPA (data demo)', 'Luas area penutupan: 142,0 m2'],
  'demo-uji-lab-1.pdf': ['Laporan Uji Lab Kualitas Air', 'TPA (data demo)', 'Parameter: pH, BOD, COD, TSS'],
  'demo-uji-lab-2.pdf': ['Laporan Uji Lab Kualitas Air', 'TPA (data demo)', 'Periode pengujian sebelumnya.'],
  'demo-gas-metan.pdf': ['Laporan Pemanfaatan Gas Metan', 'TPA (data demo)', 'Pemanfaatan gas metan untuk pembangkit listrik 5 kW.'],
};
let demoFilesReady = false;
async function ensureDemoFiles() {
  if (demoFilesReady) return;
  await Promise.all(Object.entries(DEMO_FILES).map(([name, lines]) => storage.from(BUCKET)
    .upload(name, pdfBuffer(lines), { contentType: 'application/pdf', upsert: false })
    .catch(() => null)));
  demoFilesReady = true;
}

async function withUrls(files: StoredFile[]): Promise<StoredFile[]> {
  if (!files.length) return [];
  if (files.some((f) => f.name.startsWith('demo-'))) await ensureDemoFiles();
  const { data } = await storage.from(BUCKET).createSignedUrls(files.map((f) => f.name), SIGNED_URL_SECONDS);
  const byPath = new Map<string, string>(
    ((data || []) as Array<{ path: string | null; signedUrl: string }>).map((d) => [String(d.path), d.signedUrl]),
  );
  return files.map((f) => ({ ...f, url: byPath.get(f.name) || '' }));
}

function parseFiles(raw: unknown): StoredFile[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw as StoredFile[];
  try { const p = JSON.parse(String(raw)); return Array.isArray(p) ? p : []; } catch { return []; }
}
const stripUrls = (files: StoredFile[]) => files.map(({ url: _u, ...rest }) => rest);

function validateUploads(files: File[], { pdfOnly = false } = {}) {
  for (const file of files) {
    const ext = extname(file.name);
    if (!ALLOWED_MIME.has(file.type) || !ALLOWED_EXT.has(ext)) {
      fail(400, `Tipe file "${file.name}" tidak didukung. Gunakan PDF, JPG, PNG, atau WEBP.`);
    }
    if (file.size > MAX_FILE_BYTES) fail(400, 'Ukuran file melebihi batas 1 MB.');
    if (pdfOnly && file.type !== 'application/pdf') fail(400, 'File Uji Lab harus berformat PDF.');
  }
}

async function storeFiles(files: File[]): Promise<StoredFile[]> {
  const out: StoredFile[] = [];
  for (const file of files) {
    const ext = extname(file.name) || (file.type === 'application/pdf' ? '.pdf' : '.bin');
    const base = (file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9-_]+/g, '-').slice(0, 40)) || 'file';
    const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${base}${ext}`;
    const { error } = await storage.from(BUCKET).upload(name, new Uint8Array(await file.arrayBuffer()), {
      contentType: file.type, upsert: false,
    });
    if (error) fail(500, `Gagal menyimpan file "${file.name}".`);
    out.push({ name, original_name: file.name, size: file.size, type: file.type });
  }
  return out;
}

async function removeFiles(files: StoredFile[]) {
  const names = files.map((f) => f.name).filter((n) => !n.startsWith('demo-'));
  if (names.length) await storage.from(BUCKET).remove(names).catch(() => null);
}

function formFiles(form: FormData, field: string): File[] {
  return form.getAll(field).filter((v): v is File => v instanceof File && v.size > 0);
}

// ---------------------------------------------------------------- data lokal (demo)
type FacilityRow = { id: string; name: string; type: string; address: string | null; city: string | null; province: string | null };
let facilityCache: { at: number; map: Map<string, FacilityRow> } | null = null;
async function facilityMap() {
  if (facilityCache && Date.now() - facilityCache.at < 5 * 60 * 1000) return facilityCache.map;
  const rows = await sql<FacilityRow[]>`select id, name, type, address, city, province from sikpsn.facilities order by name`;
  facilityCache = { at: Date.now(), map: new Map(rows.map((r) => [r.id, r])) };
  return facilityCache.map;
}

function facilityOut(row?: FacilityRow | null) {
  if (!row) return null;
  return {
    id: row.id, name: row.name, type: row.type, type_label: FACILITY_TYPE_LABELS[row.type] || row.type,
    address: row.address, city: row.city, province: row.province,
  };
}

async function tpaStatusFor(facilityId: string) {
  const facility = (await facilityMap()).get(facilityId);
  const isTpa = facility?.type === 'tpa';
  const period = currentPeriod();
  const [gas] = await sql`select id, updated_at from sikpsn.gas_metan where facility_id = ${facilityId} and period = ${period}`;
  return {
    is_tpa: isTpa,
    inputs_enabled: isTpa ? Boolean(gas) : true,
    period,
    gas_metan_id: gas?.id || null,
    updated_at: iso(gas?.updated_at),
    message: isTpa && !gas ? 'Perbarui data Pemanfaatan Gas Metan bulan ini untuk membuka input.' : null,
  };
}

// deno-lint-ignore no-explicit-any
async function entryOut(row: any) {
  if (!row) return null;
  const fac = await facilityMap();
  return {
    id: row.id,
    kind: row.kind,
    occurred_at: iso(row.occurred_at),
    unit: row.unit,
    amount: row.amount,
    sorted_total: row.sorted_total,
    notes: row.notes || '',
    breakdown: row.breakdown || {},
    vehicle: row.license_number
      ? { id: row.vehicle_id, license_number: row.license_number, type: row.vehicle_type, capacity: row.vehicle_capacity }
      : null,
    source_facility: row.source_facility_id ? facilityOut(fac.get(row.source_facility_id)) : null,
    dest_facility: row.dest_facility_id ? facilityOut(fac.get(row.dest_facility_id)) : null,
    created_at: iso(row.created_at),
  };
}

const entrySelect = () => sql`
  select e.*, v.license_number, v.type as vehicle_type, v.capacity as vehicle_capacity
    from sikpsn.waste_entries e
    left join sikpsn.vehicles v on v.id = e.vehicle_id`;

async function listEntries(facilityId: string, { page = '1', limit = '10', kind = '', qtext = '' }) {
  const pageNum = Math.max(1, Number(page) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(limit) || 10));
  const like = `%${qtext}%`;
  const where = sql`where e.facility_id = ${facilityId}
    ${kind ? sql`and e.kind = ${kind}` : sql``}
    ${qtext ? sql`and (coalesce(e.notes, '') ilike ${like} or coalesce(v.license_number, '') ilike ${like})` : sql``}`;
  const [{ n }] = await sql`select count(*)::int as n from sikpsn.waste_entries e left join sikpsn.vehicles v on v.id = e.vehicle_id ${where}`;
  const rows = await sql`${entrySelect()} ${where}
    order by e.occurred_at desc, e.created_at desc limit ${pageSize} offset ${(pageNum - 1) * pageSize}`;
  return {
    data: await Promise.all(rows.map(entryOut)),
    page: pageNum,
    limit: pageSize,
    total: n,
    total_pages: Math.max(1, Math.ceil(n / pageSize)),
  };
}

async function monthStats(facilityId: string) {
  const rows = await sql`
    select kind, count(*)::int as n, coalesce(sum(amount), 0)::float8 as total
      from sikpsn.waste_entries
     where facility_id = ${facilityId}
       and occurred_at >= (date_trunc('month', now() at time zone 'Asia/Jakarta') at time zone 'Asia/Jakarta')
     group by kind`;
  const out: Record<string, { count: number; total: number }> = {
    masuk: { count: 0, total: 0 }, keluar: { count: 0, total: 0 }, pemilahan: { count: 0, total: 0 },
  };
  for (const r of rows) out[r.kind] = { count: r.n, total: r.total };
  return out;
}

const publicUser = (u: LocalUser) => ({ id: u.id, email: u.email, name: u.name, role: u.role, facility_id: u.facility_id });

// ---------------------------------------------------------------- mode produksi (KemenLH)
function normType(type: unknown) {
  const t = String(type || '').toLowerCase().replace(/\s+/g, '_');
  return t === 'sumberenergi' ? 'sumber_energi' : t;
}
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const toId = (v: unknown) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : v;
};
const typeLabel = (t: string) => FACILITY_TYPE_LABELS[t] || String(t || 'Fasilitas');
function groupKeys(type: string) {
  const t = normType(type);
  if (KOMPOS_TYPES.includes(t)) return { keys: KOMPOS_KEYS, empty: 0 };
  if (ENERGI_TYPES.includes(t)) return { keys: ENERGI_KEYS, empty: 0 };
  return { keys: V2_KEYS, empty: null };
}

// deno-lint-ignore no-explicit-any
function mapFacility(raw: any, loc: { city?: string; province?: string } = {}) {
  if (!raw) return null;
  const type = normType(raw.type || raw.facility_type || raw.jenis_fasilitas);
  return {
    id: String(raw.id ?? raw.id_fasilitas ?? ''),
    name: String(raw.name || raw.nama_fasilitas || `Fasilitas ${raw.id ?? ''}`).trim(),
    type,
    prod_type: raw.type || raw.facility_type || raw.jenis_fasilitas || type,
    type_label: typeLabel(type),
    address: raw.address || raw.alamat || '',
    city: loc.city || raw.city_name || raw.city || '',
    province: loc.province || raw.province_name || raw.province || '',
    city_code: raw.city_code || '',
  };
}
// deno-lint-ignore no-explicit-any
const mapVehicle = (raw: any) => ({
  id: String(raw.id ?? ''),
  license_number: raw.license_number || raw.nomor_polisi || '',
  type: raw.type || raw.jenis || 'Lainnya',
  capacity: raw.volume || raw.capacity || '',
  city_code: raw.administrasi?.city_code || raw.city_code || '',
});
function parseDate(value: unknown) {
  if (!value) return new Date().toISOString();
  const text = String(value);
  const d = new Date(/^\d{4}-\d{2}-\d{2} \d/.test(text) ? text.replace(' ', 'T') : text);
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}
// deno-lint-ignore no-explicit-any
function parseBreakdown(raw: any) {
  const out: Record<string, number> = {};
  for (let source of [raw?.breakdown, raw?.rincian_pemilahan, raw?.facility_data, raw?.details]) {
    if (typeof source === 'string') { try { source = JSON.parse(source); } catch { source = null; } }
    if (!source || typeof source !== 'object') continue;
    for (const key of BREAKDOWN_KEYS) {
      const n = Number(source[key]);
      if (source[key] != null && Number.isFinite(n) && n > 0) out[key] = n;
    }
  }
  for (const key of BREAKDOWN_KEYS) {
    const n = Number(raw?.[key]);
    if (raw?.[key] != null && Number.isFinite(n) && n > 0) out[key] = n;
  }
  return out;
}
// deno-lint-ignore no-explicit-any
function mapEntry(raw: any) {
  const masuk = num(raw.sampah_masuk ?? raw.waste_masuk ?? raw.amount_masuk);
  const keluar = num(raw.sampah_keluar ?? raw.waste_keluar ?? raw.amount_keluar);
  const total = num(raw.total_pemilahan ?? raw.total_pemilahan_sampah ?? raw.sorted_total);
  const kind = raw.facility_to_id || raw.facility_to_name || keluar > 0 ? 'keluar' : masuk > 0 ? 'masuk' : 'pemilahan';
  const amount = kind === 'keluar' ? keluar : kind === 'masuk' ? masuk : total || num(raw.waste_amount);
  const v = raw.vehicle || (raw.license_number ? { license_number: raw.license_number, type: raw.vehicle_type || raw.type, volume: raw.vehicle_volume } : null);
  return {
    id: String(raw.id ?? ''),
    kind,
    occurred_at: parseDate(raw.timestamp || raw.submitted_date || raw.created_at),
    unit: raw.unit_type || raw.unit_measurement || 'M3',
    amount,
    sorted_total: total || null,
    notes: raw.notes || raw.keterangan || '',
    breakdown: parseBreakdown(raw),
    vehicle: v ? {
      id: String(v.id ?? ''), license_number: v.license_number || v.nomor_polisi || '',
      type: v.type || v.jenis || '', capacity: v.volume || v.capacity || '',
    } : null,
    source_facility: raw.facility_from_id || raw.facility_from_name
      ? mapFacility({ id: raw.facility_from_id, name: raw.facility_from_name, type: raw.facility_from_type }) : null,
    dest_facility: raw.facility_to_id || raw.facility_to_name
      ? mapFacility({ id: raw.facility_to_id, name: raw.facility_to_name, type: raw.facility_to_type }) : null,
    created_at: parseDate(raw.created_at || raw.timestamp || raw.submitted_date),
  };
}

// deno-lint-ignore no-explicit-any
function prodErrorMessage(body: any, fallback: string) {
  const firstError = body && typeof body === 'object' && body.errors
    ? (Object.values(body.errors) as unknown[]).flat()[0]
    : '';
  return String((body && typeof body === 'object' && (body.error || body.message)) || firstError || fallback);
}

// deno-lint-ignore no-explicit-any
async function liveJson(live: { cookie: string; token: string }, path: string, options: RequestInit & { auth?: boolean } = {}, tokenHash = ''): Promise<any> {
  const headers: Record<string, string> = { Accept: 'application/json', Origin: LIVE_BASE, Cookie: live.cookie };
  if (options.auth !== false) headers.Authorization = `Bearer ${live.token}`;
  let res: Response;
  try {
    res = await fetch(`${LIVE_BASE}${path}`, {
      ...options,
      headers: { ...headers, ...((options.headers as Record<string, string>) || {}) },
      redirect: 'manual',
    });
  } catch {
    throw new HttpError(502, 'Tidak dapat terhubung ke SIKPSN produksi dari server. Coba lagi beberapa saat lagi.');
  }
  const text = await res.text();
  let body: unknown = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!res.ok) {
    if (res.status === 401) {
      if (tokenHash) await sql`delete from sikpsn.live_sessions where token_hash = ${tokenHash}`;
      throw new HttpError(401, 'Sesi SIKPSN produksi berakhir. Silakan masuk kembali.');
    }
    throw new HttpError(res.status, prodErrorMessage(body, `SIKPSN menolak permintaan (${res.status}).`));
  }
  return body;
}

async function productionLogin(email: string, password: string): Promise<LiveData> {
  const form = new FormData();
  form.append('email', email);
  form.append('password', password);
  let res: Response;
  try {
    res = await fetch(`${LIVE_BASE}/api/login`, {
      method: 'POST', body: form, redirect: 'manual', headers: { Accept: 'application/json', Origin: LIVE_BASE },
    });
  } catch {
    throw new HttpError(502, 'Tidak dapat menghubungi SIKPSN produksi dari server. Coba lagi beberapa saat lagi.');
  }
  const text = await res.text();
  let body: unknown = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
  if (!res.ok || !cookie) throw new HttpError(401, prodErrorMessage(body, 'Email atau kata sandi SIKPSN salah.'));
  const token = (cookie.match(/auth_session=([^;]+)/) || [])[1] || cookie.replace(/^auth_session=/, '');
  const live = { cookie, token };

  const validate = await liveJson(live, '/api/validate-session');
  if (!validate?.authenticated || !validate?.user?.id) throw new HttpError(401, 'Login SIKPSN tidak menghasilkan sesi yang valid.');
  const userId = validate.user.id;
  const info = await liveJson(live, `/api/users/info?userId=${encodeURIComponent(userId)}`);
  const facilityRaw = info?.facility || {};
  if (!facilityRaw.id) {
    throw new HttpError(403,
      'Akun ini bukan operator fasilitas. Gunakan akun Pengguna/operator yang terhubung ke satu fasilitas, bukan akun Administrator.',
      'NOT_FACILITY_USER');
  }
  const location = { city: info?.location?.city?.name || '', province: info?.location?.province?.name || '' };
  const facBody = await liveJson(live, '/api/app/waste-entries/facilities');
  // deno-lint-ignore no-explicit-any
  const facRaw: any[] = facBody?.data || [];
  const currentRaw = facRaw.find((i) => String(i.id ?? i.id_fasilitas) === String(facilityRaw.id));
  const facility = mapFacility(currentRaw || { id: facilityRaw.id, type: facilityRaw.type, name: `Fasilitas ${facilityRaw.id}` }, location)!;
  facility.city = location.city || facility.city;
  facility.province = location.province || facility.province;
  const facilities = facRaw.map((i) => mapFacility(i, String(i.id ?? i.id_fasilitas) === facility.id ? location : {})!);
  if (!facilities.some((i) => i.id === facility.id)) facilities.unshift(facility);

  const vehBody = await liveJson(live, `/api/vehicles?userId=${encodeURIComponent(userId)}`, { auth: false });
  const vehicles = (Array.isArray(vehBody) ? vehBody : vehBody?.data || []).map(mapVehicle);

  let tpa: Json = {
    is_tpa: normType(facilityRaw.type) === 'tpa', inputs_enabled: true, period: currentPeriod(),
    gas_metan_id: null, updated_at: null, message: null,
  };
  if (tpa.is_tpa) {
    try {
      const st = await liveJson(live, '/api/app/tpa/status');
      tpa = {
        ...tpa,
        inputs_enabled: Boolean(st?.inputs_enabled),
        period: st?.period || tpa.period,
        message: st?.inputs_enabled ? null : 'Perbarui data Pemanfaatan Gas Metan bulan ini untuk membuka input.',
      };
    } catch { /* status TPA tidak selalu tersedia */ }
  }

  return {
    cookie, token, userId,
    user: {
      id: String(userId),
      email: validate.user.email || email,
      name: String(info?.user?.name || validate.user.email || email).trim(),
      role: info?.user?.user_type === 'USER' ? 'Operator Fasilitas' : (info?.user?.user_type || 'Operator Fasilitas'),
      facility_id: String(facility.id),
    },
    facility, facilities, vehicles, tpa_status: tpa,
    created_at: new Date().toISOString(),
  } as LiveData;
}

// deno-lint-ignore no-explicit-any
async function liveCreateEntry(s: { live: LiveData; tokenHash: string }, body: any) {
  const { live } = s;
  const kind = String(body.kind || '');
  if (!['masuk', 'keluar', 'pemilahan'].includes(kind)) fail(400, 'Jenis input tidak valid.');
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) fail(400, 'Masukkan jumlah sampah yang valid.');
  const unit = ['M3', 'TON', 'KG'].includes(body.unit) ? body.unit : 'M3';
  const facility = live.facility;
  const type = normType(facility.prod_type || facility.type);
  const { keys, empty } = groupKeys(type);
  const breakdown = body.breakdown && typeof body.breakdown === 'object' ? body.breakdown : {};
  const sorted = Number(body.sorted_total);
  const total = Number.isFinite(sorted)
    ? sorted
    : (Object.values(breakdown) as unknown[]).reduce((a: number, b) => a + (Number(b) || 0), 0);

  // deno-lint-ignore no-explicit-any
  const payload: Record<string, any> = {
    vehicle_id: kind === 'pemilahan' || !body.vehicle_id ? null : toId(body.vehicle_id),
    timestamp: new Date(body.occurred_at || Date.now()).toISOString(),
    unit_measurement: unit,
    waste_amount: kind === 'pemilahan' ? 0 : amount,
    facility_id: toId(facility.id),
    facility_type: facility.prod_type || facility.type,
    total_pemilahan: Number(total) || 0,
  };
  const byId = (id: unknown) => live.facilities.find((f) => f.id === String(id));
  if (kind === 'masuk') {
    const src = body.source_facility_id ? byId(body.source_facility_id) : null;
    const other = !body.source_facility_id || body.source_facility_id === 'lainnya';
    payload.sumber_sampah_id = other ? null : toId(body.source_facility_id);
    payload.facility_from_id = other ? null : toId(body.source_facility_id);
    payload.facility_from_type = other ? null : String(src?.prod_type || src?.type || '').toUpperCase() || null;
    payload.facility_from_name = other ? null : (src?.name || null);
  } else if (kind === 'keluar') {
    const dst = body.dest_facility_id ? byId(body.dest_facility_id) : null;
    const other = !body.dest_facility_id || body.dest_facility_id === 'lainnya';
    payload.facility_to_id = other ? null : toId(body.dest_facility_id);
    payload.facility_to_type = other ? 'LAINNYA' : (String(dst?.prod_type || dst?.type || '').toUpperCase() || null);
    payload.facility_to_name = other ? 'Lainnya' : (dst?.name || null);
  }
  if (body.breakdown && Object.keys(breakdown).length) {
    if (V2_TYPES.includes(type)) payload.form_version = 'v2';
    for (const key of keys) {
      const v = Number(breakdown[key]);
      payload[key] = Number.isFinite(v) && v > 0 ? v : empty;
    }
  }
  const result = await liveJson(live, '/api/app/waste-entries', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  }, s.tokenHash);
  return result?.data ? mapEntry(result.data) : { ok: true };
}

// ---------------------------------------------------------------- sesi
async function loadSession(req: Request): Promise<Session | null> {
  const token = req.headers.get('x-sikpsn-session') || '';
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const tokenHash = sha256(token);
  const [local] = await sql`
    select u.id, u.email, u.name, u.role, u.facility_id, s.expires_at
      from sikpsn.sessions s join sikpsn.users u on u.id = s.user_id
     where s.token_hash = ${tokenHash}`;
  if (local) {
    if (new Date(local.expires_at).getTime() < Date.now()) {
      await sql`delete from sikpsn.sessions where token_hash = ${tokenHash}`;
      return null;
    }
    return { mode: 'local', tokenHash, user: { id: local.id, email: local.email, name: local.name, role: local.role, facility_id: local.facility_id } };
  }
  const [live] = await sql`select data, expires_at from sikpsn.live_sessions where token_hash = ${tokenHash}`;
  if (live) {
    if (new Date(live.expires_at).getTime() < Date.now()) {
      await sql`delete from sikpsn.live_sessions where token_hash = ${tokenHash}`;
      return null;
    }
    return { mode: 'live', tokenHash, live: live.data as LiveData };
  }
  return null;
}

function requireSession(ctx: Ctx): Session {
  if (!ctx.session) fail(401, 'Sesi Anda telah berakhir. Silakan masuk kembali.');
  return ctx.session!;
}
function requireLocal(ctx: Ctx) {
  const s = requireSession(ctx);
  if (s.mode === 'live') {
    fail(501, 'Modul Data TPA produksi belum diaktifkan. Sementara gunakan aplikasi Android atau dashboard SIKPSN.', 'LIVE_TPA_UNSUPPORTED');
  }
  return (s as Extract<Session, { mode: 'local' }>).user;
}

// ---------------------------------------------------------------- route
type Handler = (ctx: Ctx) => Promise<Response | Json>;
const routes: Array<{ method: string; pattern: RegExp; keys: string[]; handler: Handler }> = [];
function route(method: string, path: string, handler: Handler) {
  const keys: string[] = [];
  const pattern = new RegExp(`^${path.replace(/:([a-z_]+)/g, (_, k) => { keys.push(k); return '([^/]+)'; })}$`);
  routes.push({ method, pattern, keys, handler });
}
const status = (code: number, body: Json) => ({ __status: code, body });

route('GET', '/api/health', async () => {
  await sql`select 1`;
  return { ok: true, app: 'SIKPSN Fasilitas Persampahan', live_enabled: ENABLE_LIVE, time: new Date().toISOString() };
});

route('POST', '/api/auth/login', async ({ req }) => {
  // deno-lint-ignore no-explicit-any
  const body: any = await req.json().catch(() => ({}));
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  if (!email || !password) fail(400, 'Email dan kata sandi wajib diisi.');
  const [user] = await sql`select * from sikpsn.users where lower(email) = ${email}`;
  if (!user || !verifyPassword(password, user.password_hash)) fail(401, 'Email atau kata sandi salah.');
  const token = randomToken();
  await sql`insert into sikpsn.sessions (token_hash, user_id, expires_at)
            values (${sha256(token)}, ${user.id}, now() + ${`${SESSION_DAYS} days`}::interval)`;
  await sql`delete from sikpsn.sessions where expires_at < now()`;
  return {
    mode: 'local', session_token: token, user: publicUser(user as LocalUser),
    facility: facilityOut((await facilityMap()).get(user.facility_id)),
  };
});

route('POST', '/api/live/login', async ({ req }) => {
  if (!ENABLE_LIVE) fail(403, 'Mode SIKPSN Produksi dinonaktifkan di server ini. Gunakan akun demo.');
  // deno-lint-ignore no-explicit-any
  const body: any = await req.json().catch(() => ({}));
  const email = String(body.email || '').trim();
  const password = String(body.password || '');
  if (!email || !password) fail(400, 'Email dan kata sandi SIKPSN wajib diisi.');
  const live = await productionLogin(email, password);
  const token = randomToken();
  await sql`insert into sikpsn.live_sessions (token_hash, data, expires_at)
            values (${sha256(token)}, ${sql.json(live as never)}, ${new Date(Date.now() + LIVE_TTL_MS)})`;
  await sql`delete from sikpsn.live_sessions where expires_at < now()`;
  return { mode: 'live', session_token: token, user: live.user, facility: live.facility, tpa_status: live.tpa_status };
});

route('GET', '/api/auth/me', async (ctx) => {
  const s = requireSession(ctx);
  if (s.mode === 'live') return { mode: 'live', user: s.live.user, facility: s.live.facility, tpa_status: s.live.tpa_status };
  return { mode: 'local', user: publicUser(s.user), facility: facilityOut((await facilityMap()).get(s.user.facility_id)) };
});

route('POST', '/api/auth/logout', async ({ session }) => {
  if (session) {
    await sql`delete from sikpsn.sessions where token_hash = ${session.tokenHash}`;
    await sql`delete from sikpsn.live_sessions where token_hash = ${session.tokenHash}`;
  }
  return { ok: true };
});

route('GET', '/api/bootstrap', async (ctx) => {
  const s = requireSession(ctx);
  if (s.mode === 'live') {
    const l = s.live;
    return {
      mode: 'live', user: l.user, facility: l.facility, facilities: l.facilities, vehicles: l.vehicles,
      facility_type_labels: FACILITY_TYPE_LABELS, tpa_status: l.tpa_status, stats_available: false,
      today: new Date().toISOString(),
    };
  }
  const user = s.user;
  const fac = await facilityMap();
  const vehicles = await sql`select id, license_number, type, capacity, city_code from sikpsn.vehicles where user_id = ${user.id} order by license_number`;
  return {
    mode: 'local',
    user: publicUser(user),
    facility: facilityOut(fac.get(user.facility_id)),
    facilities: [...fac.values()].map(facilityOut),
    vehicles: [...vehicles],
    facility_type_labels: FACILITY_TYPE_LABELS,
    tpa_status: await tpaStatusFor(user.facility_id),
    stats_available: true,
    today: new Date().toISOString(),
  };
});

route('GET', '/api/dashboard', async (ctx) => {
  const s = requireSession(ctx);
  if (s.mode === 'live') {
    const body = await liveJson(s.live, '/api/app/waste-entries?limit=5&page=1', {}, s.tokenHash);
    return {
      mode: 'live', user: s.live.user, facility: s.live.facility, tpa_status: s.live.tpa_status,
      stats: { masuk: { count: 0, total: 0 }, keluar: { count: 0, total: 0 }, pemilahan: { count: 0, total: 0 } },
      stats_available: false,
      recent: (body?.data || []).map(mapEntry),
    };
  }
  const user = s.user;
  const rows = await sql`${entrySelect()} where e.facility_id = ${user.facility_id}
    order by e.occurred_at desc, e.created_at desc limit 5`;
  return {
    mode: 'local',
    user: publicUser(user),
    facility: facilityOut((await facilityMap()).get(user.facility_id)),
    tpa_status: await tpaStatusFor(user.facility_id),
    stats: await monthStats(user.facility_id),
    stats_available: true,
    recent: await Promise.all(rows.map(entryOut)),
  };
});

route('GET', '/api/entries', async (ctx) => {
  const s = requireSession(ctx);
  const qp = ctx.url.searchParams;
  if (s.mode === 'live') {
    const pageNum = Math.max(1, Number(qp.get('page')) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(qp.get('limit')) || 8));
    const body = await liveJson(s.live, `/api/app/waste-entries?limit=${pageSize}&page=${pageNum}`, {}, s.tokenHash);
    const p = body?.pagination || {};
    return {
      mode: 'live', filters_supported: false,
      data: (body?.data || []).map(mapEntry),
      page: p.page || pageNum, limit: p.limit || pageSize, total: p.total ?? 0,
      total_pages: p.totalPages || Math.max(1, Math.ceil((p.total || 0) / pageSize)),
    };
  }
  return {
    mode: 'local', filters_supported: true,
    ...(await listEntries(s.user.facility_id, {
      page: qp.get('page') || '1', limit: qp.get('limit') || '10',
      kind: ['masuk', 'keluar', 'pemilahan'].includes(qp.get('kind') || '') ? qp.get('kind')! : '',
      qtext: (qp.get('q') || '').trim(),
    })),
  };
});

route('GET', '/api/entries/:id', async (ctx) => {
  const s = requireSession(ctx);
  const id = ctx.params.id;
  if (s.mode === 'live') {
    try {
      const body = await liveJson(s.live, `/api/app/waste-entries/${encodeURIComponent(id)}`, {}, s.tokenHash);
      return { data: mapEntry(body?.data || body) };
    } catch (error) {
      if ((error as HttpError).status !== 404) throw error;
      const body = await liveJson(s.live, '/api/app/waste-entries?limit=50&page=1', {}, s.tokenHash);
      const found = (body?.data || []).map(mapEntry).find((e: { id: string }) => e.id === String(id));
      if (!found) fail(404, 'Data tidak ditemukan di SIKPSN.');
      return { data: found };
    }
  }
  const [row] = await sql`${entrySelect()} where e.id = ${id} and e.facility_id = ${s.user.facility_id}`;
  if (!row) fail(404, 'Data tidak ditemukan.');
  return { data: await entryOut(row) };
});

route('POST', '/api/entries', async (ctx) => {
  const s = requireSession(ctx);
  // deno-lint-ignore no-explicit-any
  const body: any = await ctx.req.json().catch(() => ({}));
  if (s.mode === 'live') return status(201, { data: await liveCreateEntry(s, body), mode: 'live' });

  const user = s.user;
  const kind = String(body.kind || '');
  if (!['masuk', 'keluar', 'pemilahan'].includes(kind)) fail(400, 'Jenis input tidak valid.');
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) fail(400, 'Masukkan jumlah sampah yang valid.');
  const occurredAt = body.occurred_at ? new Date(body.occurred_at) : new Date();
  if (Number.isNaN(occurredAt.getTime())) fail(400, 'Tanggal dan waktu tidak valid.');
  const unit = ['M3', 'TON', 'KG'].includes(body.unit) ? body.unit : 'M3';

  const vehicleId = body.vehicle_id ? String(body.vehicle_id) : null;
  if (vehicleId) {
    const [v] = await sql`select id from sikpsn.vehicles where id = ${vehicleId} and user_id = ${user.id}`;
    if (!v) fail(400, 'Kendaraan tidak valid.');
  }
  const fac = await facilityMap();
  const sourceId = body.source_facility_id ? String(body.source_facility_id) : null;
  const destId = body.dest_facility_id ? String(body.dest_facility_id) : null;
  if (kind === 'keluar' && !destId) fail(400, 'Harap pilih tujuan fasilitas.');
  if (sourceId && !fac.has(sourceId)) fail(400, 'Sumber fasilitas tidak valid.');
  if (destId && !fac.has(destId)) fail(400, 'Tujuan fasilitas tidak valid.');

  const breakdown: Record<string, number> = {};
  let sortedTotal: number | null = null;
  if (body.breakdown && typeof body.breakdown === 'object') {
    for (const key of BREAKDOWN_KEYS) {
      const v = Number(body.breakdown[key]);
      if (Number.isFinite(v) && v > 0) breakdown[key] = v;
    }
    sortedTotal = Number(body.sorted_total);
    if (!Number.isFinite(sortedTotal)) sortedTotal = Object.values(breakdown).reduce((a, b) => a + b, 0);
    if (sortedTotal <= 0) sortedTotal = null;
  }

  const st = await tpaStatusFor(user.facility_id);
  if (st.is_tpa && !st.inputs_enabled) fail(423, 'Input terkunci. Perbarui data Pemanfaatan Gas Metan bulan ini terlebih dahulu.');

  const id = `ent-${uuid()}`;
  await sql`insert into sikpsn.waste_entries
    (id, user_id, facility_id, kind, occurred_at, vehicle_id, source_facility_id, dest_facility_id, unit, amount, sorted_total, breakdown, notes)
    values (${id}, ${user.id}, ${user.facility_id}, ${kind}, ${occurredAt}, ${vehicleId}, ${sourceId}, ${destId}, ${unit},
            ${amount}, ${sortedTotal}, ${Object.keys(breakdown).length ? sql.json(breakdown) : null}, ${String(body.notes || '').slice(0, 500)})`;
  const [row] = await sql`${entrySelect()} where e.id = ${id}`;
  return status(201, { data: await entryOut(row) });
});

// ---------------------------------------------------------------- TPA
route('GET', '/api/tpa/status', async (ctx) => {
  const s = requireSession(ctx);
  if (s.mode === 'live') return { data: s.live.tpa_status };
  return { data: await tpaStatusFor(s.user.facility_id) };
});

const parseLuas = (raw: FormDataEntryValue | null) => {
  if (raw === null || raw === '') return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) fail(400, 'Luas penutupan tidak valid.');
  return n;
};

route('GET', '/api/tpa/penutupan', async (ctx) => {
  const user = requireLocal(ctx);
  const rows = await sql`select id, tanggal::text as tanggal, luas, files, created_at, updated_at
    from sikpsn.penutupan where facility_id = ${user.facility_id} order by tanggal desc, created_at desc`;
  return {
    data: await Promise.all(rows.map(async (r) => ({
      id: r.id, tanggal: r.tanggal, luas: r.luas, files: await withUrls(parseFiles(r.files)),
      created_at: iso(r.created_at), updated_at: iso(r.updated_at),
    }))),
  };
});

route('POST', '/api/tpa/penutupan', async (ctx) => {
  const user = requireLocal(ctx);
  const form = await ctx.req.formData();
  const tanggal = String(form.get('tanggal') || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) fail(400, 'Tanggal wajib diisi.');
  const luas = parseLuas(form.get('luas'));
  const files = formFiles(form, 'files');
  if (files.length > 10) fail(400, 'Maksimal 10 file.');
  validateUploads(files);
  const stored = await storeFiles(files);
  const id = `pen-${uuid()}`;
  await sql`insert into sikpsn.penutupan (id, facility_id, user_id, tanggal, luas, files)
            values (${id}, ${user.facility_id}, ${user.id}, ${tanggal}, ${luas}, ${sql.json(stored as never)})`;
  return status(201, { data: { id, tanggal, luas, files: await withUrls(stored) } });
});

route('PUT', '/api/tpa/penutupan/:id', async (ctx) => {
  const user = requireLocal(ctx);
  const [row] = await sql`select id, tanggal::text as tanggal, files from sikpsn.penutupan
    where id = ${ctx.params.id} and facility_id = ${user.facility_id}`;
  if (!row) fail(404, 'Data penutupan tidak ditemukan.');
  const form = await ctx.req.formData();
  const tanggal = String(form.get('tanggal') || row.tanggal);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) fail(400, 'Tanggal wajib diisi.');
  const luas = parseLuas(form.get('luas'));
  let keep: string[] = [];
  try { keep = JSON.parse(String(form.get('keep_files') || '[]')); } catch { keep = []; }
  const files = formFiles(form, 'files');
  validateUploads(files);
  const current = parseFiles(row.files);
  const kept = current.filter((f) => keep.includes(f.name));
  if (kept.length + files.length > 10) fail(400, 'Maksimal 10 file.');
  const merged = stripUrls([...kept, ...(await storeFiles(files))]);
  await sql`update sikpsn.penutupan set tanggal = ${tanggal}, luas = ${luas}, files = ${sql.json(merged as never)}, updated_at = now()
            where id = ${row.id}`;
  await removeFiles(current.filter((f) => !keep.includes(f.name)));
  return { data: { id: row.id, tanggal, luas, files: await withUrls(merged) } };
});

route('DELETE', '/api/tpa/penutupan/:id', async (ctx) => {
  const user = requireLocal(ctx);
  const rows = await sql`delete from sikpsn.penutupan where id = ${ctx.params.id} and facility_id = ${user.facility_id} returning files`;
  if (!rows.length) fail(404, 'Data penutupan tidak ditemukan.');
  await removeFiles(parseFiles(rows[0].files));
  return { ok: true };
});

route('GET', '/api/tpa/gas-metan', async (ctx) => {
  const user = requireLocal(ctx);
  const rows = await sql`select * from sikpsn.gas_metan where facility_id = ${user.facility_id} order by period desc`;
  return {
    data: await Promise.all(rows.map(async (r) => ({
      id: r.id, period: r.period, utilized: Boolean(r.utilized), notes: r.notes || '',
      files: await withUrls(parseFiles(r.files)), created_at: iso(r.created_at), updated_at: iso(r.updated_at),
    }))),
  };
});

route('POST', '/api/tpa/gas-metan', async (ctx) => {
  const user = requireLocal(ctx);
  const form = await ctx.req.formData();
  const period = String(form.get('period') || '');
  if (!/^\d{4}-\d{2}$/.test(period)) fail(400, 'Periode wajib dipilih.');
  const utilized = ['1', 'true'].includes(String(form.get('utilized')));
  const notes = String(form.get('notes') || '').slice(0, 500);
  const files = formFiles(form, 'files');
  if (files.length > 10) fail(400, 'Maksimal 10 file.');
  validateUploads(files);
  const stored = await storeFiles(files);
  const [existing] = await sql`select id, files from sikpsn.gas_metan where facility_id = ${user.facility_id} and period = ${period}`;
  if (existing) {
    const all = stripUrls([...parseFiles(existing.files), ...stored]);
    await sql`update sikpsn.gas_metan set utilized = ${utilized}, notes = ${notes}, files = ${sql.json(all as never)}, updated_at = now()
              where id = ${existing.id}`;
    return { data: { id: existing.id, period, utilized, notes, files: await withUrls(all) } };
  }
  const id = `gas-${uuid()}`;
  await sql`insert into sikpsn.gas_metan (id, facility_id, user_id, period, utilized, notes, files)
            values (${id}, ${user.facility_id}, ${user.id}, ${period}, ${utilized}, ${notes}, ${sql.json(stored as never)})`;
  return status(201, { data: { id, period, utilized, notes, files: await withUrls(stored) } });
});

route('DELETE', '/api/tpa/gas-metan/:id', async (ctx) => {
  const user = requireLocal(ctx);
  const rows = await sql`delete from sikpsn.gas_metan where id = ${ctx.params.id} and facility_id = ${user.facility_id} returning files`;
  if (!rows.length) fail(404, 'Data gas metan tidak ditemukan.');
  await removeFiles(parseFiles(rows[0].files));
  return { ok: true };
});

route('GET', '/api/tpa/uji-lab', async (ctx) => {
  const user = requireLocal(ctx);
  const rows = await sql`select id, tanggal::text as tanggal, files, created_at from sikpsn.uji_lab
    where facility_id = ${user.facility_id} order by tanggal desc, created_at desc`;
  return {
    data: await Promise.all(rows.map(async (r) => ({
      id: r.id, tanggal: r.tanggal, files: await withUrls(parseFiles(r.files)), created_at: iso(r.created_at),
    }))),
  };
});

route('POST', '/api/tpa/uji-lab', async (ctx) => {
  const user = requireLocal(ctx);
  const form = await ctx.req.formData();
  const tanggal = String(form.get('tanggal') || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) fail(400, 'Tanggal wajib diisi.');
  const files = formFiles(form, 'file');
  if (files.length !== 1) fail(400, 'Lampirkan tepat 1 file PDF.');
  validateUploads(files, { pdfOnly: true });
  const stored = await storeFiles(files);
  const id = `lab-${uuid()}`;
  await sql`insert into sikpsn.uji_lab (id, facility_id, user_id, tanggal, files)
            values (${id}, ${user.facility_id}, ${user.id}, ${tanggal}, ${sql.json(stored as never)})`;
  return status(201, { data: { id, tanggal, files: await withUrls(stored) } });
});

route('DELETE', '/api/tpa/uji-lab/:id', async (ctx) => {
  const user = requireLocal(ctx);
  const rows = await sql`delete from sikpsn.uji_lab where id = ${ctx.params.id} and facility_id = ${user.facility_id} returning files`;
  if (!rows.length) fail(404, 'Data uji lab tidak ditemukan.');
  await removeFiles(parseFiles(rows[0].files));
  return { ok: true };
});

// ---------------------------------------------------------------- server
function corsHeaders(req: Request) {
  const origin = req.headers.get('origin') || '';
  const allow = ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    'Access-Control-Allow-Origin': allow,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'content-type, x-sikpsn-session, authorization, apikey, x-client-info',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(req: Request, code: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status: code,
    headers: {
      ...corsHeaders(req),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(req) });
  const url = new URL(req.url);
  // Path dari gateway: /sikpsn-api/api/... → ambil mulai "/api/"
  const idx = url.pathname.indexOf('/api/');
  const path = idx >= 0 ? url.pathname.slice(idx).replace(/\/+$/, '') : '';
  try {
    for (const r of routes) {
      if (r.method !== req.method) continue;
      const m = r.pattern.exec(path);
      if (!m) continue;
      const params: Record<string, string> = {};
      r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
      const session = await loadSession(req);
      const out = await r.handler({ req, url, params, session });
      if (out instanceof Response) return out;
      // deno-lint-ignore no-explicit-any
      const o = out as any;
      return o && o.__status ? json(req, o.__status, o.body) : json(req, 200, out);
    }
    return json(req, 404, { error: 'Endpoint tidak ditemukan.' });
  } catch (err) {
    const e = err as HttpError;
    const code = e.status || 500;
    if (code >= 500) console.error(err);
    return json(req, code, {
      error: code >= 500 && !e.status ? 'Terjadi kesalahan pada server.' : (e.message || 'Terjadi kesalahan pada server.'),
      ...(e.code ? { code: e.code } : {}),
    });
  }
});
