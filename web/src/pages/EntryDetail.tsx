import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import type { Entry } from '../lib/types';
import { KIND_META, fmtDate, fmtLongDate, fmtNumber, fmtTime, unitLabel } from '../lib/format';
import { breakdownRows, tpaSummary } from '../lib/breakdown';
import { Icon } from '../components/Icon';
import { EmptyState, PageHeader, Spinner } from '../components/ui';

export function EntryDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { boot } = useAuth();
  const [entry, setEntry] = useState<Entry | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.get<{ data: Entry }>(`/api/entries/${id}`)
      .then((res) => { if (!cancelled) setEntry(res.data); })
      .catch((err) => { if (!cancelled) setError(err?.message || 'Gagal memuat detail.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [id]);

  const rows = useMemo(() => (entry ? breakdownRows(entry.breakdown || {}) : []), [entry]);
  const grouped = useMemo(() => {
    const map = new Map<string, typeof rows>();
    for (const row of rows) {
      if (!map.has(row.group)) map.set(row.group, []);
      map.get(row.group)!.push(row);
    }
    return Array.from(map.entries());
  }, [rows]);
  const summary = useMemo(() => (entry ? tpaSummary(entry.breakdown || {}) : null), [entry]);

  if (loading) return <Spinner full label="Memuat detail data…" />;
  if (error || !entry) {
    return (
      <div className="page-stack">
        <PageHeader title="Detail Data" backTo="/data" />
        <EmptyState
          icon="alert-circle-outline"
          title={error || 'Data tidak ditemukan'}
          description="Data mungkin sudah dihapus atau bukan milik fasilitas Anda."
          action={<button type="button" className="btn btn-primary" onClick={() => navigate('/data')}>Kembali ke Data</button>}
        />
      </div>
    );
  }

  const meta = KIND_META[entry.kind];
  const secondaryFacility = entry.kind === 'masuk' ? entry.source_facility : entry.kind === 'keluar' ? entry.dest_facility : null;

  return (
    <div className="page-stack detail-page">
      <PageHeader
        title="Detail Data"
        subtitle={`Dicatat ${fmtLongDate(entry.occurred_at)}`}
        backTo="/data"
        actions={(
          <button type="button" className="btn btn-ghost" onClick={() => window.print()}>
            <Icon name="print-outline" size={18} /> Cetak
          </button>
        )}
      />

      <section className="detail-hero">
        <div className="detail-hero-top">
          <span className="kind-pill" style={{ background: meta.soft, color: meta.color }}>
            <Icon name={meta.icon} size={14} /> {meta.label}
          </span>
          <span className="detail-date">{fmtLongDate(entry.occurred_at)} · {fmtTime(entry.occurred_at)}</span>
        </div>
        <div className="detail-hero-main">
          <div>
            <span className="detail-label">Jumlah tercatat</span>
            <strong className="detail-amount">{fmtNumber(entry.amount)} <small>{unitLabel(entry.unit)}</small></strong>
          </div>
          {entry.sorted_total ? (
            <div className="detail-highlight">
              <span><Icon name="albums-outline" size={16} /> Hasil dipilah</span>
              <strong>{fmtNumber(entry.sorted_total)} {unitLabel(entry.unit)}</strong>
            </div>
          ) : (
            <div className="detail-highlight muted">
              <span><Icon name="information-circle-outline" size={16} /> Rincian pemilahan</span>
              <strong>Tidak diisi</strong>
            </div>
          )}
        </div>
        <div className="detail-chips">
          <span><Icon name="car-outline" size={14} />{entry.vehicle ? `${entry.vehicle.license_number} · ${entry.vehicle.type}` : 'Tanpa kendaraan'}</span>
          <span><Icon name={entry.kind === 'masuk' ? 'git-branch-outline' : 'flag-outline'} size={14} />{secondaryFacility?.name || 'Fasilitas tidak dicatat'}</span>
        </div>
      </section>

      <div className="detail-grid">
        <section className="detail-card">
          <header><span className="detail-card-icon"><Icon name="information-circle-outline" size={18} /></span><h2>Informasi umum</h2></header>
          <dl className="detail-list">
            <div><dt>Jenis pencatatan</dt><dd>{meta.label}</dd></div>
            <div><dt>Tanggal & jam</dt><dd>{fmtDate(entry.occurred_at)} · {fmtTime(entry.occurred_at)}</dd></div>
            <div><dt>Unit pengukuran</dt><dd>{unitLabel(entry.unit)}</dd></div>
            <div><dt>Total sampah</dt><dd>{fmtNumber(entry.amount)} {unitLabel(entry.unit)}</dd></div>
            <div><dt>Total dipilah</dt><dd>{entry.sorted_total ? `${fmtNumber(entry.sorted_total)} ${unitLabel(entry.unit)}` : '—'}</dd></div>
            <div><dt>ID pencatatan</dt><dd className="mono">{entry.id.slice(0, 18)}</dd></div>
          </dl>
        </section>

        <section className="detail-card">
          <header><span className="detail-card-icon green"><Icon name="business-outline" size={18} /></span><h2>Fasilitas</h2></header>
          <dl className="detail-list">
            <div><dt>Fasilitas pencatat</dt><dd>{boot?.facility.name || '—'}</dd></div>
            <div><dt>{entry.kind === 'masuk' ? 'Sumber sampah' : entry.kind === 'keluar' ? 'Tujuan pengiriman' : 'Fasilitas terkait'}</dt><dd>{secondaryFacility?.name || '—'}</dd></div>
            {secondaryFacility && <div><dt>Lokasi</dt><dd>{[secondaryFacility.city, secondaryFacility.province].filter(Boolean).join(', ') || '—'}</dd></div>}
          </dl>
        </section>

        <section className="detail-card">
          <header><span className="detail-card-icon orange"><Icon name="car-outline" size={18} /></span><h2>Informasi kendaraan</h2></header>
          {entry.vehicle ? (
            <dl className="detail-list">
              <div><dt>Nomor kendaraan</dt><dd>{entry.vehicle.license_number}</dd></div>
              <div><dt>Jenis</dt><dd>{entry.vehicle.type}</dd></div>
              <div><dt>Kapasitas</dt><dd>{entry.vehicle.capacity || '—'}</dd></div>
            </dl>
          ) : (
            <p className="detail-empty"><Icon name="car-outline" size={18} /> Tanpa kendaraan</p>
          )}
        </section>

        {summary && rows.length > 0 && entry.kind !== 'pemilahan' && boot?.facility.type.toLowerCase() === 'tpa' && (
          <section className="detail-card">
            <header><span className="detail-card-icon purple"><Icon name="server-outline" size={18} /></span><h2>Rincian sampah TPA</h2></header>
            <div className="tpa-summary-grid">
              <div><span>Organik</span><strong>{fmtNumber(summary.organik)}</strong><small>{unitLabel(entry.unit)}</small></div>
              <div><span>Anorganik</span><strong>{fmtNumber(summary.anorganik)}</strong><small>{unitLabel(entry.unit)}</small></div>
              <div><span>Recovery</span><strong>{fmtNumber(summary.recovery)}</strong><small>{unitLabel(entry.unit)}</small></div>
            </div>
          </section>
        )}
      </div>

      {grouped.length > 0 && (
        <section className="detail-card breakdown-detail-card">
          <header><span className="detail-card-icon green"><Icon name="albums-outline" size={18} /></span><h2>Rincian pemilahan</h2><span className="detail-card-total">{fmtNumber(entry.sorted_total)} {unitLabel(entry.unit)}</span></header>
          <div className="breakdown-detail-grid">
            {grouped.map(([group, items]) => (
              <div key={group} className="breakdown-detail-group">
                <h3>{group}</h3>
                <ul>
                  {items.map((item) => (
                    <li key={item.key}><span>{item.label}</span><strong>{fmtNumber(item.value)} {unitLabel(entry.unit)}</strong></li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {entry.notes && (
        <section className="detail-card">
          <header><span className="detail-card-icon"><Icon name="create-outline" size={18} /></span><h2>Catatan</h2></header>
          <p className="detail-notes">{entry.notes}</p>
        </section>
      )}
    </div>
  );
}
