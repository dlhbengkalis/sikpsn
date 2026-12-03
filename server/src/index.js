import express from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  PORT, HOST, WEB_DIST, UPLOAD_DIR, MAX_FILE_BYTES, FACILITY_TYPE_LABELS, BREAKDOWN_KEYS, SESSION_COOKIE,
  IS_PROD, ENABLE_LIVE,
} from './config.js';
import { q, saveUpload, fileMeta } from './db.js';
import { seedDatabase } from './seed.js';
import {
  hashPassword, verifyPassword, createSession, destroySession, getSessionUser, publicUser,
} from './auth.js';
import {
  productionLogin, saveLiveSession, getLiveSession, dropLiveSession, liveBootstrap,
  liveDashboard, liveEntries, liveEntry, liveCreateEntry,
} from './live.js';

seedDatabase();

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '2mb' }));
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: 10 },
});

const ALLOWED_EXT = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.webp']);
const ALLOWED_MIME = new Set(['application/pdf', 'image/png', 'image/jpeg', 'image/webp']);

function fail(status, message) {
  const err = new Error(message);
  err.status = status;
  throw err;
}

function facilityById(id) {
  return q.get('SELECT * FROM facilities WHERE id = ?', id);
}

function facilityOut(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    type_label: FACILITY_TYPE_LABELS[row.type] || row.type,
    address: row.address,
    city: row.city,
    province: row.province,
  };
}

function currentPeriod() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function tpaStatusFor(facilityId) {
  const facility = facilityById(facilityId);
  const isTpa = facility?.type === 'tpa';
  const period = currentPeriod();
  const gas = q.get('SELECT * FROM gas_metan WHERE facility_id = ? AND period = ?', facilityId, period);
  return {
    is_tpa: isTpa,
    inputs_enabled: isTpa ? Boolean(gas) : true,
    period,
    gas_metan_id: gas?.id || null,
    updated_at: gas?.updated_at || null,
    message: isTpa && !gas
      ? 'Perbarui data Pemanfaatan Gas Metan bulan ini untuk membuka input.'
      : null,
  };
}

function parseFiles(raw) {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function entryOut(row) {
  if (!row) return null;
  return {
    id: row.id,
    kind: row.kind,
    occurred_at: row.occurred_at,
    unit: row.unit,
    amount: row.amount,
    sorted_total: row.sorted_total,
    notes: row.notes || '',
    breakdown: row.breakdown ? JSON.parse(row.breakdown) : {},
    vehicle: row.license_number
      ? { id: row.vehicle_id, license_number: row.license_number, type: row.vehicle_type, capacity: row.vehicle_capacity }
      : null,
    source_facility: row.source_facility_id ? facilityOut(facilityById(row.source_facility_id)) : null,
    dest_facility: row.dest_facility_id ? facilityOut(facilityById(row.dest_facility_id)) : null,
    created_at: row.created_at,
  };
}

const ENTRY_SELECT = `
  SELECT e.*, v.license_number, v.type AS vehicle_type, v.capacity AS vehicle_capacity
    FROM waste_entries e
    LEFT JOIN vehicles v ON v.id = e.vehicle_id
`;

function listEntries(facilityId, { page = 1, limit = 10, kind = '', qtext = '' } = {}) {
  const where = ['e.facility_id = ?'];
  const params = [facilityId];
  if (kind) {
    where.push('e.kind = ?');
    params.push(kind);
  }
  if (qtext) {
    where.push('(COALESCE(e.notes, "") LIKE ? OR COALESCE(v.license_number, "") LIKE ?)');
    params.push(`%${qtext}%`, `%${qtext}%`);
  }
  const clause = `WHERE ${where.join(' AND ')}`;
  const total = q.get(`SELECT COUNT(*) AS n FROM waste_entries e LEFT JOIN vehicles v ON v.id = e.vehicle_id ${clause}`, ...params).n;
  const pageNum = Math.max(1, Number(page) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(limit) || 10));
  const rows = q.all(
    `${ENTRY_SELECT} ${clause} ORDER BY e.occurred_at DESC, e.created_at DESC LIMIT ? OFFSET ?`,
    ...params, pageSize, (pageNum - 1) * pageSize,
  );
  return {
    data: rows.map(entryOut),
    page: pageNum,
    limit: pageSize,
    total,
    total_pages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

function monthStats(facilityId) {
  const start = new Date();
  start.setDate(1);
  start.setHours(0, 0, 0, 0);
  const rows = q.all(
    `SELECT kind, COUNT(*) AS n, COALESCE(SUM(amount), 0) AS total
       FROM waste_entries WHERE facility_id = ? AND occurred_at >= ?
      GROUP BY kind`,
    facilityId, start.toISOString(),
  );
  const out = { masuk: { count: 0, total: 0 }, keluar: { count: 0, total: 0 }, pemilahan: { count: 0, total: 0 } };
  for (const row of rows) out[row.kind] = { count: row.n, total: row.total };
  return out;
}

function validateUploads(files, { pdfOnly = false } = {}) {
  for (const file of files) {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_MIME.has(file.mimetype) || !ALLOWED_EXT.has(ext)) {
      fail(400, `Tipe file "${file.originalname}" tidak didukung. Gunakan PDF, JPG, PNG, atau WEBP.`);
    }
    if (pdfOnly && file.mimetype !== 'application/pdf') {
      fail(400, 'File Uji Lab harus berformat PDF.');
    }
  }
}

function storeFiles(files) {
  return files.map((file) => {
    const name = saveUpload(file.buffer, file.originalname, file.mimetype);
    return fileMeta(name, file.originalname, file.size, file.mimetype);
  });
}

function existingFiles(raw, keepNames = []) {
  return parseFiles(raw).filter((file) => keepNames.includes(file.name));
}

function requireSession(req, res, next) {
  const local = getSessionUser(req);
  if (local) {
    req.session = { mode: 'local', user: local };
    req.user = local;
    return next();
  }
  const live = getLiveSession(req);
  if (live) {
    req.session = { mode: 'live', live };
    req.user = live.user;
    return next();
  }
  return res.status(401).json({ error: 'Sesi Anda telah berakhir. Silakan masuk kembali.' });
}

function localOnly(req, res, next) {
  if (req.session?.mode === 'live') {
    return res.status(501).json({
      error: 'Modul Data TPA produksi belum diaktifkan. Sementara gunakan aplikasi Android atau dashboard SIKPSN.',
      code: 'LIVE_TPA_UNSUPPORTED',
    });
  }
  return next();
}

// ---------------------------------------------------------------- health
app.get('/api/health', (req, res) => {
  res.json({ ok: true, app: 'SIKPSN Fasilitas Persampahan', time: new Date().toISOString() });
});

// ---------------------------------------------------------------- auth
app.post('/api/auth/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!email || !password) fail(400, 'Email dan kata sandi wajib diisi.');
  const user = q.get('SELECT * FROM users WHERE lower(email) = ?', email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    fail(401, 'Email atau kata sandi salah.');
  }
  dropLiveSession(req);
  createSession(res, user.id);
  res.json({ mode: 'local', user: publicUser(user), facility: facilityOut(facilityById(user.facility_id)) });
});

app.post('/api/live/login', async (req, res, next) => {
  try {
    if (!ENABLE_LIVE) {
      return res.status(403).json({ error: 'Mode SIKPSN Produksi dinonaktifkan di server ini. Gunakan akun demo.' });
    }
    const email = String(req.body?.email || '').trim();
    const password = String(req.body?.password || '');
    if (!email || !password) {
      return res.status(400).json({ error: 'Email dan kata sandi SIKPSN wajib diisi.' });
    }
    const live = await productionLogin(email, password);
    const token = saveLiveSession(live);
    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      secure: IS_PROD,
      sameSite: 'lax',
      path: '/',
      maxAge: 8 * 60 * 60 * 1000,
    });
    res.json({ mode: 'live', user: live.user, facility: live.facility, tpa_status: live.tpa_status });
  } catch (error) {
    next(error);
  }
});

app.get('/api/auth/me', requireSession, (req, res) => {
  if (req.session.mode === 'live') {
    const live = req.session.live;
    return res.json({ mode: 'live', user: live.user, facility: live.facility, tpa_status: live.tpa_status });
  }
  const user = req.user;
  res.json({ mode: 'local', user: publicUser(user), facility: facilityOut(facilityById(user.facility_id)) });
});

app.post('/api/auth/logout', (req, res) => {
  destroySession(req, res);
  dropLiveSession(req);
  res.clearCookie(SESSION_COOKIE, { path: '/' });
  res.json({ ok: true });
});

// ---------------------------------------------------------------- bootstrap
app.get('/api/bootstrap', requireSession, async (req, res, next) => {
  if (req.session.mode === 'live') {
    try {
      return res.json(await liveBootstrap(req.session.live));
    } catch (error) {
      return next(error);
    }
  }
  const user = req.user;
  const facility = facilityById(user.facility_id);
  const vehicles = q.all('SELECT * FROM vehicles WHERE user_id = ? ORDER BY license_number', user.id);
  const facilities = q.all('SELECT * FROM facilities ORDER BY name').map(facilityOut);
  res.json({
    mode: 'local',
    user: publicUser(user),
    facility: facilityOut(facility),
    facilities,
    vehicles: vehicles.map((v) => ({
      id: v.id, license_number: v.license_number, type: v.type, capacity: v.capacity, city_code: v.city_code,
    })),
    facility_type_labels: FACILITY_TYPE_LABELS,
    tpa_status: tpaStatusFor(user.facility_id),
    stats_available: true,
    today: new Date().toISOString(),
  });
});

// ---------------------------------------------------------------- dashboard
app.get('/api/dashboard', requireSession, async (req, res, next) => {
  if (req.session.mode === 'live') {
    try {
      return res.json(await liveDashboard(req.session.live));
    } catch (error) {
      return next(error);
    }
  }
  const user = req.user;
  const facility = facilityById(user.facility_id);
  const recent = q.all(
    `${ENTRY_SELECT} WHERE e.facility_id = ? ORDER BY e.occurred_at DESC, e.created_at DESC LIMIT 5`,
    user.facility_id,
  ).map(entryOut);
  res.json({
    mode: 'local',
    user: publicUser(user),
    facility: facilityOut(facility),
    tpa_status: tpaStatusFor(user.facility_id),
    stats: monthStats(user.facility_id),
    stats_available: true,
    recent,
  });
});

// ---------------------------------------------------------------- entries
app.get('/api/entries', requireSession, async (req, res, next) => {
  if (req.session.mode === 'live') {
    try {
      return res.json(await liveEntries(req.session.live, {
        page: req.query.page,
        limit: req.query.limit,
      }));
    } catch (error) {
      return next(error);
    }
  }
  res.json({
    mode: 'local',
    filters_supported: true,
    ...listEntries(req.user.facility_id, {
      page: req.query.page,
      limit: req.query.limit,
      kind: String(req.query.kind || ''),
      qtext: String(req.query.q || '').trim(),
    }),
  });
});

app.get('/api/entries/:id', requireSession, async (req, res, next) => {
  if (req.session.mode === 'live') {
    try {
      return res.json({ data: await liveEntry(req.session.live, req.params.id) });
    } catch (error) {
      return next(error);
    }
  }
  const row = q.get(`${ENTRY_SELECT} WHERE e.id = ? AND e.facility_id = ?`, req.params.id, req.user.facility_id);
  if (!row) fail(404, 'Data tidak ditemukan.');
  res.json({ data: entryOut(row) });
});

app.post('/api/entries', requireSession, async (req, res, next) => {
  if (req.session.mode === 'live') {
    try {
      const data = await liveCreateEntry(req.session.live, req.body || {});
      return res.status(201).json({ data, mode: 'live' });
    } catch (error) {
      return next(error);
    }
  }
  const body = req.body || {};
  const kind = String(body.kind || '');
  if (!['masuk', 'keluar', 'pemilahan'].includes(kind)) fail(400, 'Jenis input tidak valid.');
  const amount = Number(body.amount);
  if (!Number.isFinite(amount) || amount <= 0) fail(400, 'Masukkan jumlah sampah yang valid.');
  const occurredAt = body.occurred_at ? new Date(body.occurred_at) : new Date();
  if (Number.isNaN(occurredAt.getTime())) fail(400, 'Tanggal dan waktu tidak valid.');
  const unit = ['M3', 'TON', 'KG'].includes(body.unit) ? body.unit : 'M3';

  const vehicleId = body.vehicle_id || null;
  if (vehicleId) {
    const v = q.get('SELECT id FROM vehicles WHERE id = ? AND user_id = ?', vehicleId, req.user.id);
    if (!v) fail(400, 'Kendaraan tidak valid.');
  }
  const destId = body.dest_facility_id || null;
  if (kind === 'keluar' && !destId) fail(400, 'Harap pilih tujuan fasilitas.');

  const breakdown = {};
  let sortedTotal = null;
  if (body.breakdown && typeof body.breakdown === 'object') {
    for (const key of BREAKDOWN_KEYS) {
      const value = Number(body.breakdown[key]);
      if (Number.isFinite(value) && value > 0) breakdown[key] = value;
    }
    sortedTotal = Number(body.sorted_total);
    if (!Number.isFinite(sortedTotal)) {
      sortedTotal = Object.values(breakdown).reduce((a, b) => a + b, 0);
    }
    if (sortedTotal <= 0) sortedTotal = null;
  }

  const status = tpaStatusFor(req.user.facility_id);
  if (status.is_tpa && !status.inputs_enabled) {
    fail(423, 'Input terkunci. Perbarui data Pemanfaatan Gas Metan bulan ini terlebih dahulu.');
  }

  const id = `ent-${crypto.randomUUID()}`;
  q.run(
    `INSERT INTO waste_entries
      (id, user_id, facility_id, kind, occurred_at, vehicle_id, source_facility_id, dest_facility_id, unit, amount, sorted_total, breakdown, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    req.user.id,
    req.user.facility_id,
    kind,
    occurredAt.toISOString(),
    vehicleId,
    body.source_facility_id || null,
    destId,
    unit,
    amount,
    sortedTotal,
    Object.keys(breakdown).length ? JSON.stringify(breakdown) : null,
    String(body.notes || '').slice(0, 500),
    new Date().toISOString(),
  );
  const row = q.get(`${ENTRY_SELECT} WHERE e.id = ?`, id);
  res.status(201).json({ data: entryOut(row) });
});

// ---------------------------------------------------------------- TPA
app.get('/api/tpa/status', requireSession, (req, res) => {
  if (req.session.mode === 'live') return res.json({ data: req.session.live.tpa_status });
  res.json({ data: tpaStatusFor(req.user.facility_id) });
});

app.get('/api/tpa/penutupan', requireSession, localOnly, (req, res) => {
  const rows = q.all('SELECT * FROM penutupan WHERE facility_id = ? ORDER BY tanggal DESC, created_at DESC', req.user.facility_id);
  res.json({
    data: rows.map((r) => ({
      id: r.id, tanggal: r.tanggal, luas: r.luas, files: parseFiles(r.files), created_at: r.created_at, updated_at: r.updated_at,
    })),
  });
});

app.post('/api/tpa/penutupan', requireSession, localOnly, upload.array('files', 10), (req, res) => {
  const tanggal = String(req.body.tanggal || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) fail(400, 'Tanggal wajib diisi.');
  const luas = req.body.luas === '' || req.body.luas === undefined ? null : Number(req.body.luas);
  if (luas !== null && (!Number.isFinite(luas) || luas < 0)) fail(400, 'Luas penutupan tidak valid.');
  const files = req.files || [];
  validateUploads(files);
  if (files.length > 10) fail(400, 'Maksimal 10 file.');
  const stored = storeFiles(files);
  const id = `pen-${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  q.run(
    `INSERT INTO penutupan (id, facility_id, user_id, tanggal, luas, files, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    id, req.user.facility_id, req.user.id, tanggal, luas, JSON.stringify(stored), now, now,
  );
  res.status(201).json({ data: { id, tanggal, luas, files: stored } });
});

app.put('/api/tpa/penutupan/:id', requireSession, localOnly, upload.array('files', 10), (req, res) => {
  const row = q.get('SELECT * FROM penutupan WHERE id = ? AND facility_id = ?', req.params.id, req.user.facility_id);
  if (!row) fail(404, 'Data penutupan tidak ditemukan.');
  const tanggal = String(req.body.tanggal || row.tanggal);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) fail(400, 'Tanggal wajib diisi.');
  const luas = req.body.luas === '' || req.body.luas === undefined ? null : Number(req.body.luas);
  if (luas !== null && (!Number.isFinite(luas) || luas < 0)) fail(400, 'Luas penutupan tidak valid.');
  let keep = [];
  try { keep = JSON.parse(req.body.keep_files || '[]'); } catch { keep = []; }
  const files = req.files || [];
  validateUploads(files);
  const merged = [...existingFiles(row.files, keep), ...storeFiles(files)];
  if (merged.length > 10) fail(400, 'Maksimal 10 file.');
  q.run(
    'UPDATE penutupan SET tanggal = ?, luas = ?, files = ?, updated_at = ? WHERE id = ?',
    tanggal, luas, JSON.stringify(merged), new Date().toISOString(), row.id,
  );
  res.json({ data: { id: row.id, tanggal, luas, files: merged } });
});

app.delete('/api/tpa/penutupan/:id', requireSession, localOnly, (req, res) => {
  const result = q.run('DELETE FROM penutupan WHERE id = ? AND facility_id = ?', req.params.id, req.user.facility_id);
  if (!result.changes) fail(404, 'Data penutupan tidak ditemukan.');
  res.json({ ok: true });
});

app.get('/api/tpa/gas-metan', requireSession, localOnly, (req, res) => {
  const rows = q.all('SELECT * FROM gas_metan WHERE facility_id = ? ORDER BY period DESC', req.user.facility_id);
  res.json({
    data: rows.map((r) => ({
      id: r.id, period: r.period, utilized: Boolean(r.utilized), notes: r.notes || '', files: parseFiles(r.files),
      created_at: r.created_at, updated_at: r.updated_at,
    })),
  });
});

app.post('/api/tpa/gas-metan', requireSession, localOnly, upload.array('files', 10), (req, res) => {
  const period = String(req.body.period || '');
  if (!/^\d{4}-\d{2}$/.test(period)) fail(400, 'Periode wajib dipilih.');
  const utilized = String(req.body.utilized) === '1' || String(req.body.utilized) === 'true' ? 1 : 0;
  const notes = String(req.body.notes || '').slice(0, 500);
  const files = req.files || [];
  validateUploads(files);
  const stored = storeFiles(files);
  const existing = q.get('SELECT * FROM gas_metan WHERE facility_id = ? AND period = ?', req.user.facility_id, period);
  const now = new Date().toISOString();
  if (existing) {
    const current = parseFiles(existing.files);
    q.run(
      'UPDATE gas_metan SET utilized = ?, notes = ?, files = ?, updated_at = ? WHERE id = ?',
      utilized, notes, JSON.stringify([...current, ...stored]), now, existing.id,
    );
    return res.json({ data: { id: existing.id, period, utilized: Boolean(utilized), notes, files: [...current, ...stored] } });
  }
  const id = `gas-${crypto.randomUUID()}`;
  q.run(
    `INSERT INTO gas_metan (id, facility_id, user_id, period, utilized, notes, files, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id, req.user.facility_id, req.user.id, period, utilized, notes, JSON.stringify(stored), now, now,
  );
  res.status(201).json({ data: { id, period, utilized: Boolean(utilized), notes, files: stored } });
});

app.delete('/api/tpa/gas-metan/:id', requireSession, localOnly, (req, res) => {
  const result = q.run('DELETE FROM gas_metan WHERE id = ? AND facility_id = ?', req.params.id, req.user.facility_id);
  if (!result.changes) fail(404, 'Data gas metan tidak ditemukan.');
  res.json({ ok: true });
});

app.get('/api/tpa/uji-lab', requireSession, localOnly, (req, res) => {
  const rows = q.all('SELECT * FROM uji_lab WHERE facility_id = ? ORDER BY tanggal DESC, created_at DESC', req.user.facility_id);
  res.json({
    data: rows.map((r) => ({ id: r.id, tanggal: r.tanggal, files: parseFiles(r.files), created_at: r.created_at })),
  });
});

app.post('/api/tpa/uji-lab', requireSession, localOnly, upload.single('file'), (req, res) => {
  const tanggal = String(req.body.tanggal || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) fail(400, 'Tanggal wajib diisi.');
  if (!req.file) fail(400, 'Lampirkan tepat 1 file PDF.');
  validateUploads([req.file], { pdfOnly: true });
  const stored = storeFiles([req.file]);
  const id = `lab-${crypto.randomUUID()}`;
  q.run(
    'INSERT INTO uji_lab (id, facility_id, user_id, tanggal, files, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    id, req.user.facility_id, req.user.id, tanggal, JSON.stringify(stored), new Date().toISOString(),
  );
  res.status(201).json({ data: { id, tanggal, files: stored } });
});

app.delete('/api/tpa/uji-lab/:id', requireSession, localOnly, (req, res) => {
  const result = q.run('DELETE FROM uji_lab WHERE id = ? AND facility_id = ?', req.params.id, req.user.facility_id);
  if (!result.changes) fail(404, 'Data uji lab tidak ditemukan.');
  res.json({ ok: true });
});

// ---------------------------------------------------------------- files
app.get('/api/files/:name', requireSession, localOnly, (req, res) => {
  const name = path.basename(req.params.name);
  const full = path.join(UPLOAD_DIR, name);
  if (!name || !fs.existsSync(full) || !fs.statSync(full).isFile()) fail(404, 'File tidak ditemukan.');
  res.sendFile(full);
});

// ---------------------------------------------------------------- static web
if (fs.existsSync(WEB_DIST)) {
  app.use(express.static(WEB_DIST, { index: false, maxAge: '1h' }));
  app.get(/^(?!\/api\/).*/, (req, res) => {
    res.sendFile(path.join(WEB_DIST, 'index.html'));
  });
}

app.use((req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
  res.status(404).send('Not found');
});

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof multer.MulterError) {
    const msg = err.code === 'LIMIT_FILE_SIZE'
      ? 'Ukuran file melebihi batas 1 MB.'
      : err.code === 'LIMIT_FILE_COUNT'
        ? 'Jumlah file melebihi batas.'
        : 'Gagal mengunggah file.';
    return res.status(400).json({ error: msg });
  }
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({
    error: err.message || 'Terjadi kesalahan pada server.',
    ...(err.code ? { code: err.code } : {}),
  });
});

app.listen(PORT, HOST, () => {
  console.log(`SIKPSN web berjalan di http://${HOST}:${PORT}`);
});
