import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import type { PageResult } from '../lib/types';
import { KIND_META } from '../lib/format';
import { EntryCard } from '../components/EntryCard';
import { Icon } from '../components/Icon';
import { EmptyState, PageHeader, Segmented, Spinner } from '../components/ui';

export function DataListPage() {
  const navigate = useNavigate();
  const { boot } = useAuth();
  const live = boot?.mode === 'live';
  const [params, setParams] = useSearchParams();
  const [kind, setKind] = useState(params.get('kind') || '');
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<PageResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(search.trim()), 350);
    return () => window.clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [kind, debounced]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    const query = new URLSearchParams({ page: String(page), limit: '8' });
    if (kind) query.set('kind', kind);
    if (debounced) query.set('q', debounced);
    api.get<PageResult>(`/api/entries?${query.toString()}`)
      .then((data) => { if (!cancelled) setResult(data); })
      .catch((err) => { if (!cancelled) setError(err?.message || 'Gagal memuat data.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [page, kind, debounced, reloadKey]);

  function changeKind(next: string) {
    setKind(next);
    const nextParams = new URLSearchParams(params);
    if (next) nextParams.set('kind', next); else nextParams.delete('kind');
    setParams(nextParams, { replace: true });
  }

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
          <span>Menampilkan data langsung dari SIKPSN produksi. Filter jenis dan pencarian lanjutan belum tersedia.</span>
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

      <div className="list-meta">
        <span>
          {loading ? 'Memuat…' : `${result?.total ?? 0} catatan`}
          {kind && !loading ? ` · ${KIND_META[kind as keyof typeof KIND_META]?.label}` : ''}
        </span>
        {result && result.total > 0 && (
          <span>Halaman {result.page} dari {result.total_pages}</span>
        )}
      </div>

      {error ? (
        <div className="error-panel">
          <Icon name="alert-circle-outline" size={24} />
          <div><strong>Gagal memuat data</strong><p>{error}</p></div>
          <button type="button" className="btn btn-primary" onClick={() => setReloadKey((k) => k + 1)}>Coba lagi</button>
        </div>
      ) : loading ? (
        <Spinner label="Memuat data input…" />
      ) : !result || result.data.length === 0 ? (
        <EmptyState
          icon="file-tray-outline"
          title="Tidak ada data"
          description={search || kind ? 'Coba ubah filter atau kata kunci pencarian.' : 'Belum ada pencatatan. Mulai dengan input sampah masuk.'}
          action={<button type="button" className="btn btn-primary" onClick={() => navigate('/input/masuk')}>Input Sampah Masuk</button>}
        />
      ) : (
        <div className="entry-list">
          {result.data.map((entry) => <EntryCard key={entry.id} entry={entry} />)}
        </div>
      )}

      {result && result.total_pages > 1 && (
        <div className="pagination">
          <button
            type="button"
            className="btn btn-ghost"
            disabled={result.page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            <Icon name="chevron-back" size={16} /> Sebelumnya
          </button>
          <div className="pagination-pages">
            {Array.from({ length: result.total_pages }, (_, i) => i + 1)
              .filter((p) => Math.abs(p - result.page) <= 1 || p === 1 || p === result.total_pages)
              .map((p, index, arr) => (
                <span key={p} className="pagination-slot">
                  {index > 0 && arr[index - 1] !== p - 1 && <span className="pagination-gap">…</span>}
                  <button
                    type="button"
                    className={`page-button ${p === result.page ? 'active' : ''}`}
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
            disabled={result.page >= result.total_pages}
            onClick={() => setPage((p) => Math.min(result.total_pages, p + 1))}
          >
            Selanjutnya <Icon name="chevron-forward" size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
