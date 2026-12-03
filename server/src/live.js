import crypto from 'node:crypto';
import { FACILITY_TYPE_LABELS, SESSION_COOKIE } from './config.js';
import { parseCookies } from './auth.js';

const BASE = (process.env.SIKPSN_BASE_URL || 'https://fasilitas-sikpsn.kemenlh.go.id').replace(/\/$/, '');
const LIVE_TTL_MS = 8 * 60 * 60 * 1000;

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
const V2_TYPES = ['tpa', 'tps3r', 'banksampahunit', 'banksampahinduk', 'kawasanberpengelola', 'sektorinformal'];
const KOMPOS_TYPES = ['kompos', 'rumahkompos'];
const ENERGI_TYPES = ['sumber_energi', 'sumberenergi', 'sumber energi'];

const sessions = new Map();

class ProductionError extends Error {
  constructor(status, message, code = '') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function normType(type) {
  const t = String(type || '').toLowerCase().replace(/\s+/g, '_');
  if (t === 'sumberenergi') return 'sumber_energi';
  return t;
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function toId(value) {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : value;
}

function typeLabel(type) {
  return FACILITY_TYPE_LABELS[type] || String(type || 'Fasilitas');
}

function groupKeys(type) {
  const t = normType(type);
  if (KOMPOS_TYPES.includes(t)) return { keys: KOMPOS_KEYS, empty: 0 };
  if (ENERGI_TYPES.includes(t)) return { keys: ENERGI_KEYS, empty: 0 };
  return { keys: V2_KEYS, empty: null };
}

function mapFacility(raw, fallbackLocation = {}) {
  if (!raw) return null;
  const type = normType(raw.type || raw.facility_type || raw.jenis_fasilitas);
  return {
    id: String(raw.id ?? raw.id_fasilitas ?? ''),
    name: String(raw.name || raw.nama_fasilitas || `Fasilitas ${raw.id ?? ''}`).trim(),
    type,
    prod_type: raw.type || raw.facility_type || raw.jenis_fasilitas || type,
    type_label: typeLabel(type),
    address: raw.address || raw.alamat || '',
    city: fallbackLocation.city || raw.city_name || raw.city || '',
    province: fallbackLocation.province || raw.province_name || raw.province || '',
    city_code: raw.city_code || '',
  };
}

function mapVehicle(raw) {
  return {
    id: String(raw.id ?? ''),
    license_number: raw.license_number || raw.nomor_polisi || '',
    type: raw.type || raw.jenis || 'Lainnya',
    capacity: raw.volume || raw.capacity || '',
    city_code: raw.administrasi?.city_code || raw.city_code || '',
  };
}

function parseDate(value) {
  if (!value) return new Date().toISOString();
  const text = String(value);
  const normalized = /^\d{4}-\d{2}-\d{2} \d/.test(text) ? text.replace(' ', 'T') : text;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}

function parseBreakdown(raw) {
  const out = {};
  const allKeys = [...V2_KEYS, ...KOMPOS_KEYS, ...ENERGI_KEYS];
  const sources = [raw?.breakdown, raw?.rincian_pemilahan, raw?.facility_data, raw?.details];
  for (let source of sources) {
    if (typeof source === 'string') {
      try { source = JSON.parse(source); } catch { source = null; }
    }
    if (!source || typeof source !== 'object') continue;
    for (const key of allKeys) {
      const value = source[key];
      if (value === undefined || value === null) continue;
      const n = Number(value);
      if (Number.isFinite(n) && n > 0) out[key] = n;
    }
  }
  for (const key of allKeys) {
    if (raw?.[key] !== undefined && raw?.[key] !== null) {
      const n = Number(raw[key]);
      if (Number.isFinite(n) && n > 0) out[key] = n;
    }
  }
  return out;
}

function mapEntry(raw) {
  const amountMasuk = num(raw.sampah_masuk ?? raw.waste_masuk ?? raw.amount_masuk);
  const amountKeluar = num(raw.sampah_keluar ?? raw.waste_keluar ?? raw.amount_keluar);
  const total = num(raw.total_pemilahan ?? raw.total_pemilahan_sampah ?? raw.sorted_total);
  const hasDestination = raw.facility_to_id || raw.facility_to_name;
  const kind = hasDestination || amountKeluar > 0 ? 'keluar' : amountMasuk > 0 ? 'masuk' : 'pemilahan';
  const amount = kind === 'keluar' ? amountKeluar : kind === 'masuk' ? amountMasuk : total || num(raw.waste_amount);
  const vehicleRaw = raw.vehicle || (raw.license_number ? { license_number: raw.license_number, type: raw.vehicle_type || raw.type, volume: raw.vehicle_volume } : null);
  const source = raw.facility_from_id || raw.facility_from_name
    ? mapFacility({ id: raw.facility_from_id, name: raw.facility_from_name, type: raw.facility_from_type })
    : null;
  const dest = raw.facility_to_id || raw.facility_to_name
    ? mapFacility({ id: raw.facility_to_id, name: raw.facility_to_name, type: raw.facility_to_type })
    : null;
  return {
    id: String(raw.id ?? ''),
    kind,
    occurred_at: parseDate(raw.timestamp || raw.submitted_date || raw.created_at),
    unit: raw.unit_type || raw.unit_measurement || 'M3',
    amount,
    sorted_total: total || null,
    notes: raw.notes || raw.keterangan || '',
    breakdown: parseBreakdown(raw),
    vehicle: vehicleRaw ? {
      id: String(vehicleRaw.id ?? ''),
      license_number: vehicleRaw.license_number || vehicleRaw.nomor_polisi || '',
      type: vehicleRaw.type || vehicleRaw.jenis || '',
      capacity: vehicleRaw.volume || vehicleRaw.capacity || '',
    } : null,
    source_facility: source,
    dest_facility: dest,
    created_at: parseDate(raw.created_at || raw.timestamp || raw.submitted_date),
  };
}

function liveHeaders(session, withAuth = true) {
  const headers = { Accept: 'application/json', Origin: BASE, Cookie: session.cookie };
  if (withAuth) headers.Authorization = `Bearer ${session.token}`;
  return headers;
}

async function liveJson(session, path, options = {}) {
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      ...options,
      headers: { ...liveHeaders(session, options.auth !== false), ...(options.headers || {}) },
      redirect: 'manual',
    });
  } catch {
    throw new ProductionError(502, 'Tidak dapat terhubung ke SIKPSN produksi. Periksa koneksi internet server.');
  }
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!res.ok) {
    if (res.status === 401) {
      dropSessionByToken(session.local_token);
      throw new ProductionError(401, 'Sesi SIKPSN produksi berakhir. Silakan masuk kembali.');
    }
    const firstError = body && typeof body === 'object' && body.errors
      ? Object.values(body.errors).flat?.()[0] || Object.values(body.errors)[0]
      : '';
    const message = (body && typeof body === 'object' && (body.error || body.message))
      || firstError
      || `SIKPSN menolak permintaan (${res.status}).`;
    throw new ProductionError(res.status, String(message));
  }
  return body;
}

export async function productionLogin(email, password) {
  const form = new FormData();
  form.append('email', email);
  form.append('password', password);
  let res;
  try {
    res = await fetch(`${BASE}/api/login`, {
      method: 'POST',
      body: form,
      redirect: 'manual',
      headers: { Accept: 'application/json', Origin: BASE },
    });
  } catch {
    throw new ProductionError(502, 'Tidak dapat menghubungi SIKPSN produksi. Periksa koneksi internet server.');
  }
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  const setCookies = res.headers.getSetCookie?.() || [];
  const cookie = setCookies.map((item) => item.split(';')[0]).join('; ');
  if (!res.ok || !cookie) {
    const firstError = body && typeof body === 'object' && body.errors
      ? Object.values(body.errors).flat?.()[0] || Object.values(body.errors)[0]
      : '';
    const message = (body && typeof body === 'object' && (body.error || body.message))
      || firstError
      || 'Email atau kata sandi SIKPSN salah.';
    throw new ProductionError(401, String(message));
  }
  const token = (cookie.match(/auth_session=([^;]+)/) || [])[1]
    || cookie.replace(/^auth_session=/, '');
  const session = { cookie, token };

  const validate = await liveJson(session, '/api/validate-session');
  if (!validate?.authenticated || !validate?.user?.id) {
    throw new ProductionError(401, 'Login SIKPSN tidak menghasilkan sesi yang valid.');
  }
  const userId = validate.user.id;
  const info = await liveJson(session, `/api/users/info?userId=${encodeURIComponent(userId)}`);
  const facilityRaw = info?.facility || {};
  if (!facilityRaw.id) {
    throw new ProductionError(
      403,
      'Akun ini bukan operator fasilitas. Gunakan akun Pengguna/operator yang terhubung ke satu fasilitas, bukan akun Administrator.',
      'NOT_FACILITY_USER',
    );
  }

  const location = {
    city: info?.location?.city?.name || '',
    province: info?.location?.province?.name || '',
  };
  const facilitiesBody = await liveJson(session, '/api/app/waste-entries/facilities');
  const facilitiesRaw = facilitiesBody?.data || [];
  const currentRaw = facilitiesRaw.find((item) => String(item.id ?? item.id_fasilitas) === String(facilityRaw.id));
  const facility = mapFacility(
    currentRaw || { id: facilityRaw.id, type: facilityRaw.type, name: `Fasilitas ${facilityRaw.id}` },
    location,
  );
  facility.city = location.city || facility.city;
  facility.province = location.province || facility.province;
  const facilities = facilitiesRaw.map((item) => mapFacility(
    item,
    String(item.id ?? item.id_fasilitas) === String(facility.id) ? location : {},
  ));
  if (!facilities.some((item) => item.id === facility.id)) facilities.unshift(facility);

  const vehiclesBody = await liveJson(session, `/api/vehicles?userId=${encodeURIComponent(userId)}`, { auth: false });
  const vehicles = (Array.isArray(vehiclesBody) ? vehiclesBody : vehiclesBody?.data || []).map(mapVehicle);

  let tpaStatus = {
    is_tpa: normType(facilityRaw.type) === 'tpa',
    inputs_enabled: true,
    period: new Date().toISOString().slice(0, 7),
    gas_metan_id: null,
    updated_at: null,
    message: null,
  };
  if (tpaStatus.is_tpa) {
    try {
      const status = await liveJson(session, '/api/app/tpa/status');
      tpaStatus = {
        ...tpaStatus,
        inputs_enabled: Boolean(status?.inputs_enabled),
        period: status?.period || tpaStatus.period,
        message: status?.inputs_enabled ? null : 'Perbarui data Pemanfaatan Gas Metan bulan ini untuk membuka input.',
      };
    } catch {
      // Status TPA tidak selalu tersedia; biarkan input mengikuti validasi server.
    }
  }

  return {
    cookie,
    token,
    userId,
    user: {
      id: String(userId),
      email: validate.user.email || email,
      name: String(info?.user?.name || validate.user.email || email).trim(),
      role: info?.user?.user_type === 'USER' ? 'Operator Fasilitas' : (info?.user?.user_type || 'Operator Fasilitas'),
      facility_id: String(facility.id),
    },
    facility,
    facilities,
    vehicles,
    tpa_status: tpaStatus,
    created_at: new Date().toISOString(),
  };
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function saveLiveSession(data) {
  const localToken = crypto.randomBytes(32).toString('hex');
  // Jangan menimpa data.token: itu token Bearer produksi, bukan token sesi lokal.
  sessions.set(hashToken(localToken), { ...data, local_token: localToken, expires_at: Date.now() + LIVE_TTL_MS });
  return localToken;
}

export function getLiveSession(req) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (!token) return null;
  const key = hashToken(token);
  const session = sessions.get(key);
  if (!session) return null;
  if (session.expires_at < Date.now()) {
    sessions.delete(key);
    return null;
  }
  return session;
}

export function dropLiveSession(req) {
  const token = parseCookies(req)[SESSION_COOKIE];
  if (token) sessions.delete(hashToken(token));
}

function dropSessionByToken(token) {
  if (token) sessions.delete(hashToken(token));
}

export async function liveBootstrap(session) {
  return {
    mode: 'live',
    user: session.user,
    facility: session.facility,
    facilities: session.facilities,
    vehicles: session.vehicles,
    facility_type_labels: FACILITY_TYPE_LABELS,
    tpa_status: session.tpa_status,
    stats_available: false,
    today: new Date().toISOString(),
  };
}

export async function liveDashboard(session) {
  const body = await liveJson(session, '/api/app/waste-entries?limit=5&page=1');
  return {
    mode: 'live',
    user: session.user,
    facility: session.facility,
    tpa_status: session.tpa_status,
    stats: {
      masuk: { count: 0, total: 0 },
      keluar: { count: 0, total: 0 },
      pemilahan: { count: 0, total: 0 },
    },
    stats_available: false,
    recent: (body?.data || []).map(mapEntry),
  };
}

export async function liveEntries(session, { page = 1, limit = 8 } = {}) {
  const pageNum = Math.max(1, Number(page) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(limit) || 8));
  const body = await liveJson(session, `/api/app/waste-entries?limit=${pageSize}&page=${pageNum}`);
  const pagination = body?.pagination || {};
  return {
    mode: 'live',
    filters_supported: false,
    data: (body?.data || []).map(mapEntry),
    page: pagination.page || pageNum,
    limit: pagination.limit || pageSize,
    total: pagination.total ?? 0,
    total_pages: pagination.totalPages || Math.max(1, Math.ceil((pagination.total || 0) / pageSize)),
  };
}

export async function liveEntry(session, id) {
  try {
    const body = await liveJson(session, `/api/app/waste-entries/${encodeURIComponent(id)}`);
    return mapEntry(body?.data || body);
  } catch (error) {
    if (error.status !== 404) throw error;
    const list = await liveEntries(session, { page: 1, limit: 50 });
    const found = list.data.find((item) => item.id === String(id));
    if (!found) throw new ProductionError(404, 'Data tidak ditemukan di SIKPSN.');
    return found;
  }
}

export async function liveCreateEntry(session, body) {
  const kind = String(body.kind || '');
  if (!['masuk', 'keluar', 'pemilahan'].includes(kind)) {
    throw new ProductionError(400, 'Jenis input tidak valid.');
  }
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new ProductionError(400, 'Masukkan jumlah sampah yang valid.');
  }
  const unit = ['M3', 'TON', 'KG'].includes(body.unit) ? body.unit : 'M3';
  const facility = session.facility;
  const type = normType(facility.prod_type || facility.type);
  const { keys, empty } = groupKeys(type);
  const breakdown = body.breakdown && typeof body.breakdown === 'object' ? body.breakdown : {};
  const sorted = Number(body.sorted_total);
  const total = Number.isFinite(sorted) ? sorted : Object.values(breakdown).reduce((a, b) => a + (Number(b) || 0), 0);

  const payload = {
    vehicle_id: kind === 'pemilahan' || !body.vehicle_id ? null : toId(body.vehicle_id),
    timestamp: new Date(body.occurred_at || Date.now()).toISOString(),
    unit_measurement: unit,
    waste_amount: kind === 'pemilahan' ? 0 : Number(amount),
    facility_id: toId(facility.id),
    facility_type: facility.prod_type || facility.type,
    total_pemilahan: Number(total) || 0,
  };

  const facilityById = (id) => session.facilities.find((item) => item.id === String(id));
  if (kind === 'masuk') {
    const source = body.source_facility_id ? facilityById(body.source_facility_id) : null;
    const isOther = !body.source_facility_id || body.source_facility_id === 'lainnya';
    payload.sumber_sampah_id = isOther ? null : toId(body.source_facility_id);
    payload.facility_from_id = isOther ? null : toId(body.source_facility_id);
    payload.facility_from_type = isOther ? null : String(source?.prod_type || source?.type || '').toUpperCase() || null;
    payload.facility_from_name = isOther ? null : (source?.name || null);
  } else if (kind === 'keluar') {
    const dest = body.dest_facility_id ? facilityById(body.dest_facility_id) : null;
    const isOther = !body.dest_facility_id || body.dest_facility_id === 'lainnya';
    payload.facility_to_id = isOther ? null : toId(body.dest_facility_id);
    payload.facility_to_type = isOther ? 'LAINNYA' : (String(dest?.prod_type || dest?.type || '').toUpperCase() || null);
    payload.facility_to_name = isOther ? 'Lainnya' : (dest?.name || null);
  }

  if (body.breakdown && Object.keys(breakdown).length) {
    if (type === 'tpa' || type === 'tps3r' || type === 'banksampahunit' || type === 'banksampahinduk' || type === 'kawasanberpengelola' || type === 'sektorinformal') {
      payload.form_version = 'v2';
    }
    for (const key of keys) {
      const value = Number(breakdown[key]);
      payload[key] = Number.isFinite(value) && value > 0 ? value : empty;
    }
  }

  const result = await liveJson(session, '/api/app/waste-entries', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return result?.data ? mapEntry(result.data) : { ok: true };
}

export function liveUnsupportedTpa() {
  throw new ProductionError(
    501,
    'Modul Data TPA produksi belum diaktifkan. Untuk sementara gunakan aplikasi Android atau dashboard SIKPSN untuk penutupan harian, gas metan, dan uji lab.',
  );
}

export { ProductionError, BASE as PRODUCTION_BASE };
