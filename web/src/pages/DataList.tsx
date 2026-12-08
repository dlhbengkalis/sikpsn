import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import type { Entry, PageResult } from '../lib/types';
import { KIND_META, fmtDate, fmtNumber, fmtTime, unitLabel } from '../lib/format';
import { EntryCard } from '../components/EntryCard';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { EmptyState, PageHeader, Spinner } from '../components/ui';

const PAGE_SIZE = 8;
const MAX_PAGES = 100;

const plateKey = (value?: string) => (value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

type AllEntries = { key: string; data: Entry[]; done: boolean; truncated: boolean; error: string };

const PARALLEL = 5;
// Disimpan selama tab terbuka agar pencarian berikutnya langsung tampil.
let saved: { key: string; data: Entry[]; truncated: boolean } | null = null;

export function DataListPage() {
  const navigate = useNavigate();
  const { boot } = useAuth();
  const toast = useToast();
  const live = boot?.mode === 'live';
  const [params, setParams] = useSearchParams();
  const [kind, setKind] = useState(params.get('kind') || '');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [plate, setPlate] = useState('');
  const [all, setAll] = useState<AllEntries | null>(null);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<PageResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [confirm, setConfirm] = useState<Entry | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(search.trim()), 350);
    return () => window.clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [kind, debounced, dateFrom, dateTo, plate]);

  const filtered = Boolean(dateFrom || dateTo || plateKey(plate));

  // Seluruh data diambil di latar belakang begitu halaman dibuka, lalu disaring di
  // browser. Salinan sebelumnya dipakai dulu sambil data terbaru diambil.
  const cacheKey = `${boot?.user.id}|${boot?.facility.id}|${kind}|${debounced}`;
  const allKey = `${cacheKey}|${reloadKey}`;

  useEffect(() => {
    let cancelled = false;
    const old = saved?.key === cacheKey ? saved : null;
    const pages: Entry[][] = [];
    const collected = () => pages.flat();
    setAll({ key: allKey, data: old?.data || [], done: Boolean(old), truncated: Boolean(old?.truncated), error: '' });

    const getPage = async (n: number) => {
      const query = new URLSearchParams({ page: String(n), limit: '50' });
      if (kind) query.set('kind', kind);
      if (debounced) query.set('q', debounced);
      const res = await api.get<PageResult>(`/api/entries?${query.toString()}`);
      pages[n - 1] = res.data;
      return res.total_pages;
    };

    async function loadAll() {
      try {
        const totalPages = await getPage(1);
        const last = Math.min(totalPages, MAX_PAGES);
        for (let n = 2; n <= last && !cancelled; n += PARALLEL) {
          if (!old) setAll({ key: allKey, data: collected(), done: false, truncated: false, error: '' });
          const batch = Array.from({ length: Math.min(PARALLEL, last - n + 1) }, (_, i) => getPage(n + i));
          await Promise.all(batch);
        }
        if (cancelled) return;
        saved = { key: cacheKey, data: collected(), truncated: totalPages > MAX_PAGES };
        setAll({ ...saved, key: allKey, done: true, error: '' });
      } catch (err: any) {
        if (!cancelled && !old) setAll({ key: allKey, data: collected(), done: true, truncated: false, error: err?.message || 'Gagal memuat data.' });
      }
    }
    loadAll();
    return () => { cancelled = true; };
  }, [allKey]);

  useEffect(() => {
    if (filtered) return undefined;
    let cancelled = false;
    setLoading(true);
    setError('');
    const query = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE) });
    if (kind) query.set('kind', kind);
    if (debounced) query.set('q', debounced);
    api.get<PageResult>(`/api/entries?${query.toString()}`)
      .then((data) => { if (!cancelled) setResult(data); })
      .catch((err) => { if (!cancelled) setError(err?.message || 'Gagal memuat data.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [page, kind, debounced, reloadKey, filtered]);

  const current = all?.key === allKey ? all : null;
  const from = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : -Infinity;
  const to = dateTo ? new Date(`${dateTo}T23:59:59.999`).getTime() : Infinity;
  const wanted = plateKey(plate);
  const matches = filtered
    ? (current?.data || [])
      .filter((entry) => {
        const time = new Date(entry.occurred_at).getTime();
        return time >= from && time <= to && (!wanted || plateKey(entry.vehicle?.license_number).includes(wanted));
      })
      .sort((a, b) => b.occurred_at.localeCompare(a.occurred_at))
    : [];
  const totalPages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const shownPage = Math.min(page, totalPages);
  const view: PageResult | null = filtered
    ? {
      data: matches.slice((shownPage - 1) * PAGE_SIZE, shownPage * PAGE_SIZE),
      page: shownPage,
      limit: PAGE_SIZE,
      total: matches.length,
      total_pages: totalPages,
    }
    : result;
  const searching = filtered && !current?.done;
  const busy = filtered ? searching && matches.length === 0 : loading;
  const failure = filtered ? current?.error || '' : error;

  function changeKind(next: string) {
    setKind(next);
    const nextParams = new URLSearchParams(params);
    if (next) nextParams.set('kind', next); else nextParams.delete('kind');
    setParams(nextParams, { replace: true });
  }

  function askDelete(entry: Entry) {
    setDeleteError('');
    setConfirm(entry);
  }

  async function handleDelete() {
    if (!confirm) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await api.delete(`/api/entries/${encodeURIComponent(confirm.id)}`);
      saved = null;
      toast.showToast('Data berhasil dihapus.', 'success');
      setConfirm(null);
      if (view && view.data.length === 1 && view.page > 1) setPage(view.page - 1);
      setReloadKey((k) => k + 1);
    } catch (err: any) {
      setDeleteError(err?.message || 'Gagal menghapus data.');
    } finally {
      setDeleting(false);
    }
  }

  const confirmMeta = confirm ? KIND_META[confirm.kind] : null;

  return (
    <div className="page-stack">
      <PageHeader
        title="Data Input"
        subtitle="Seluruh riwayat pencatatan sampah fasilitas Anda."
        actions={(
          <button type="button" className="btn btn-primary" onClick={() => navigate('/input/masuk')}>
            <Icon name="add" size={18} />
            Input Baru
          </button>
        )}
      />

      {live ? (
        <div className="live-list-note">
          <Icon name="information-circle-outline" size={16} />
          <span>Menampilkan data langsung dari SIKPSN produksi. Pencarian tanggal dan nomor polisi dapat memerlukan waktu beberapa saat.</span>
        </div>
      ) : (
        <div className="list-toolbar">
          <div className="segmented segmented-scroll">
            {[
              { value: '', label: 'Semua' },
              { value: 'masuk', label: 'Masuk' },
              { value: 'pemilahan', label: 'Pemilahan' },
              { value: 'keluar', label: 'Keluar' },
            ].map((item) => (
              <button
                key={item.value}
                type="button"
                className={kind === item.value ? 'active' : ''}
                onClick={() => changeKind(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="search-box list-search">
            <Icon name="search" size={18} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari kendaraan atau catatan…"
              aria-label="Cari data"
            />
            {search && (
              <button type="button" className="icon-button subtle" onClick={() => setSearch('')} aria-label="Hapus pencarian">
                <Icon name="close-circle" size={18} />
              </button>
            )}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 10 }}>
        {[
          { label: 'Dari tanggal', type: 'date', value: dateFrom, set: setDateFrom },
          { label: 'Sampai tanggal', type: 'date', value: dateTo, set: setDateTo },
          { label: 'Nomor polisi (BM)', type: 'text', value: plate, set: setPlate },
        ].map((field) => (
          <label key={field.label} style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: '1 1 160px', maxWidth: 230, fontSize: 11, fontWeight: 700 }}>
            {field.label}
            <input
              type={field.type}
              className="input"
              value={field.value}
              list={field.type === 'text' ? 'plate-options' : undefined}
              placeholder={field.type === 'text' ? 'Mis. BM 8012' : undefined}
              onChange={(event) => field.set(event.target.value)}
            />
          </label>
        ))}
        <datalist id="plate-options">
          {boot?.vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.license_number} />)}
        </datalist>
        {filtered && (
          <button type="button" className="btn btn-ghost" onClick={() => { setDateFrom(''); setDateTo(''); setPlate(''); }}>
            <Icon name="close-circle" size={16} /> Reset
          </button>
        )}
      </div>

      {filtered && current?.truncated && (
        <div className="local-data-note">Pencarian hanya mencakup 5.000 catatan pertama dari SIKPSN.</div>
      )}

      <div className="list-meta">
        <span>
          {busy ? 'Mencari…' : `${view?.total ?? 0} catatan`}
          {searching && !busy ? ` · masih mencari (${current?.data.length ?? 0} data diperiksa)…` : ''}
          {kind && !busy ? ` · ${KIND_META[kind as keyof typeof KIND_META]?.label}` : ''}
        </span>
        {view && view.total > 0 && (
          <span>Halaman {view.page} dari {view.total_pages}</span>
        )}
      </div>

      {failure ? (
        <div className="error-panel">
          <Icon name="alert-circle-outline" size={24} />
          <div><strong>Gagal memuat data</strong><p>{failure}</p></div>
          <button type="button" className="btn btn-primary" onClick={() => setReloadKey((k) => k + 1)}>Coba lagi</button>
        </div>
      ) : busy ? (
        <Spinner label="Memuat data input…" />
      ) : !view || view.data.length === 0 ? (
        <EmptyState
          icon="file-tray-outline"
          title="Tidak ada data"
          description={search || kind || filtered ? 'Coba ubah filter atau kata kunci pencarian.' : 'Belum ada pencatatan. Mulai dengan input sampah masuk.'}
          action={<button type="button" className="btn btn-primary" onClick={() => navigate('/input/masuk')}>Input Sampah Masuk</button>}
        />
      ) : (
        <div className="entry-list">
          {view.data.map((entry) => <EntryCard key={entry.id} entry={entry} onDelete={askDelete} />)}
        </div>
      )}

      {view && view.total_pages > 1 && (
        <div className="pagination">
          <button
            type="button"
            className="btn btn-ghost"
            disabled={view.page <= 1}
            onClick={() => setPage(Math.max(1, view.page - 1))}
          >
            <Icon name="chevron-back" size={16} /> Sebelumnya
          </button>
          <div className="pagination-pages">
            {Array.from({ length: view.total_pages }, (_, i) => i + 1)
              .filter((p) => Math.abs(p - view.page) <= 1 || p === 1 || p === view.total_pages)
              .map((p, index, arr) => (
                <span key={p} className="pagination-slot">
                  {index > 0 && arr[index - 1] !== p - 1 && <span className="pagination-gap">…</span>}
                  <button
                    type="button"
                    className={`page-button ${p === view.page ? 'active' : ''}`}
                    onClick={() => setPage(p)}
                  >
                    {p}
                  </button>
                </span>
              ))}
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            disabled={view.page >= view.total_pages}
            onClick={() => setPage(Math.min(view.total_pages, view.page + 1))}
          >
            Selanjutnya <Icon name="chevron-forward" size={16} />
          </button>
        </div>
      )}

      <Modal
        open={Boolean(confirm)}
        onClose={() => { if (!deleting) setConfirm(null); }}
        title="Hapus data input"
        subtitle={live
          ? 'Data akan dihapus dari SIKPSN produksi (sistem nasional) dan tidak dapat dikembalikan.'
          : 'Data yang dihapus tidak dapat dikembalikan.'}
        size="sm"
        footer={(
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirm(null)} disabled={deleting}>Batal</button>
            <button type="button" className="btn btn-danger" onClick={handleDelete} disabled={deleting}>
              {deleting ? <span className="spinner spinner-sm" /> : <Icon name="trash-outline" size={18} />}
              {deleting ? 'Menghapus…' : 'Hapus'}
            </button>
          </>
        )}
      >
        {confirm && confirmMeta && (
          <div className="confirm-body">
            <span className="confirm-icon"><Icon name="trash-outline" size={26} /></span>
            <p>
              <strong style={{ color: confirmMeta.color }}>{confirmMeta.short}</strong>
              {' · '}{fmtNumber(confirm.amount)} {unitLabel(confirm.unit)}
              <br />
              {fmtDate(confirm.occurred_at)} pukul {fmtTime(confirm.occurred_at)}
              {confirm.vehicle ? ` · ${confirm.vehicle.license_number}` : ''}
            </p>
            {deleteError && (
              <div className="form-alert" role="alert">
                <Icon name="alert-circle" size={18} />
                <span>{deleteError}</span>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
