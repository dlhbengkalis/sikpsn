import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { api } from '../lib/api';
import type { DashboardData } from '../lib/types';
import { KIND_META, fmtDate, fmtLongDate, fmtNumber, unitLabel } from '../lib/format';
import { EntryCard } from '../components/EntryCard';
import { Icon } from '../components/Icon';
import { EmptyState, FacilityHero, PageHeader, Spinner, StatCard } from '../components/ui';

export function DashboardPage() {
  const { boot } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const result = await api.get<DashboardData>('/api/dashboard');
      setData(result);
    } catch (err: any) {
      setError(err?.message || 'Gagal memuat dashboard.');
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (!boot) return <Spinner full />;
  if (!data) {
    return (
      <div className="page-stack">
        <PageHeader title="Dashboard" subtitle="Ringkasan aktivitas fasilitas Anda." />
        {error ? (
          <div className="error-panel">
            <Icon name="alert-circle-outline" size={24} />
            <div><strong>Dashboard belum dapat dimuat</strong><p>{error}</p></div>
            <button type="button" className="btn btn-primary" onClick={load}>Coba lagi</button>
          </div>
        ) : <Spinner label="Memuat dashboard…" />}
      </div>
    );
  }

  const { user, facility, stats, recent, tpa_status } = data;
  const live = data.mode === 'live' || boot.mode === 'live';
  const statsAvailable = data.stats_available !== false;
  const isTpa = facility.type.toLowerCase() === 'tpa';
  const locked = isTpa && !tpa_status.inputs_enabled;
  const firstName = user.name.split(' ')[0];

  const actions = [
    {
      to: '/input/masuk', icon: 'trash-outline', title: 'Sampah Masuk', desc: 'Catat setoran sampah harian',
      tone: 'blue', disabled: locked,
    },
    {
      to: '/input/pemilahan', icon: 'albums-outline', title: 'Pemilahan', desc: 'Input hasil pemilahan',
      tone: 'green', disabled: locked,
    },
    {
      to: '/input/keluar', icon: 'exit-outline', title: 'Sampah Keluar', desc: 'Catat pengiriman keluar',
      tone: 'orange', disabled: locked,
    },
    isTpa && !live
      ? { to: '/tpa', icon: 'server-outline', title: 'Data TPA', desc: 'Penutupan, gas metan, uji lab', tone: 'purple', disabled: false }
      : { to: '/data', icon: 'list-outline', title: 'Data Input', desc: 'Lihat seluruh riwayat', tone: 'purple', disabled: false },
  ];

  return (
    <div className="page-stack">
      <PageHeader
        title="Dashboard"
        subtitle="Ringkasan aktivitas fasilitas Anda hari ini."
        actions={(
          <button type="button" className="btn btn-primary" onClick={() => navigate('/input/masuk')} disabled={locked}>
            <Icon name="add" size={18} />
            Input Baru
          </button>
        )}
      />

      <section className="welcome-panel">
        <div className="welcome-main">
          <span className="welcome-eyebrow">{live ? 'Mode produksi SIKPSN' : 'Selamat datang kembali'}</span>
          <h2>Halo, {firstName}!</h2>
          <p>
            {live
              ? 'Anda terhubung ke SIKPSN produksi. Input yang disimpan akan langsung dikirim ke sistem nasional.'
              : 'Berikut ringkasan pencatatan sampah fasilitas Anda. Semua data tersimpan otomatis di server.'}
          </p>
          <div className="welcome-facility">
            <span className="welcome-facility-icon"><Icon name="business" size={18} /></span>
            <div>
              <strong>{facility.name}</strong>
              <span>{[facility.city, facility.province].filter(Boolean).join(', ')}</span>
            </div>
            <span className="facility-type-badge">{facility.type_label}</span>
          </div>
        </div>
        <div className="welcome-side">
          <div className="date-tile">
            <span>{fmtDate(new Date(), { weekday: 'long' })}</span>
            <strong>{new Date().getDate()}</strong>
            <small>{fmtDate(new Date(), { month: 'long', year: 'numeric' })}</small>
          </div>
          <div className="welcome-role">
            <span className="avatar">{user.name.split(' ').map((n) => n[0]).slice(0, 2).join('')}</span>
            <div>
              <strong>{user.name}</strong>
              <small>{user.role}</small>
            </div>
          </div>
        </div>
        <div className="welcome-art" aria-hidden="true">
          <Icon name="leaf" size={180} />
        </div>
      </section>

      {locked && (
        <button type="button" className="lock-banner" onClick={() => navigate('/tpa')}>
          <span className="lock-banner-icon"><Icon name="lock-closed" size={20} /></span>
          <span className="lock-banner-copy">
            <strong>Input terkunci</strong>
            <small>{tpa_status.message}</small>
          </span>
          <span className="lock-banner-action">Buka Data TPA <Icon name="arrow-forward" size={15} /></span>
        </button>
      )}

      <section>
        <div className="section-head">
          <div><h2>Aksi cepat</h2><p>Mulai pencatatan dalam satu ketukan.</p></div>
        </div>
        <div className="quick-grid">
          {actions.map((action) => (
            <button
              key={action.to}
              type="button"
              className={`quick-card quick-${action.tone} ${action.disabled ? 'disabled' : ''}`}
              onClick={() => navigate(action.to)}
              disabled={action.disabled}
            >
              <span className="quick-icon"><Icon name={action.icon} size={22} /></span>
              <span className="quick-copy">
                <strong>{action.title}</strong>
                <small>{action.desc}</small>
              </span>
              <Icon name="arrow-up-right" size={18} className="quick-arrow" />
            </button>
          ))}
        </div>
      </section>

      {statsAvailable ? (
      <section>
        <div className="section-head">
          <div><h2>Ringkasan bulan ini</h2><p>Akumulasi pencatatan {fmtDate(new Date(), { month: 'long', year: 'numeric' })}.</p></div>
          <Link to="/data" className="text-link">Lihat semua data <Icon name="chevron-forward" size={14} /></Link>
        </div>
        <div className="stats-grid">
          <StatCard
            icon="trash-outline"
            label="Sampah masuk"
            value={fmtNumber(stats.masuk.total)}
            unit={unitLabel('M3')}
            hint={`${stats.masuk.count} catatan`}
            tone="blue"
            onClick={() => navigate('/data?kind=masuk')}
          />
          <StatCard
            icon="albums-outline"
            label="Hasil pemilahan"
            value={fmtNumber(stats.pemilahan.total)}
            unit={unitLabel('M3')}
            hint={`${stats.pemilahan.count} catatan`}
            tone="green"
            onClick={() => navigate('/data?kind=pemilahan')}
          />
          <StatCard
            icon="exit-outline"
            label="Sampah keluar"
            value={fmtNumber(stats.keluar.total)}
            unit={unitLabel('M3')}
            hint={`${stats.keluar.count} catatan`}
            tone="orange"
            onClick={() => navigate('/data?kind=keluar')}
          />
        </div>
      </section>
      ) : (
        <div className="live-stats-note">
          <Icon name="information-circle-outline" size={17} />
          <span>Ringkasan agregat bulan ini belum tersedia di mode produksi. Data terbaru tetap ditampilkan di bawah.</span>
        </div>
      )}

      <section>
        <div className="section-head">
          <div><h2>Data input terbaru</h2><p>5 pencatatan terakhir di fasilitas Anda.</p></div>
          <Link to="/data" className="text-link">Lihat semua <Icon name="chevron-forward" size={14} /></Link>
        </div>
        <div className="entry-list">
          {recent.length === 0 ? (
            <EmptyState
              icon="file-tray-outline"
              title="Belum ada data terbaru"
              description="Mulai dengan mencatat sampah masuk hari ini."
              action={<button type="button" className="btn btn-primary" onClick={() => navigate('/input/masuk')}>Input Sampah Masuk</button>}
            />
          ) : recent.map((entry) => <EntryCard key={entry.id} entry={entry} />)}
        </div>
      </section>

      <footer className="page-foot-note">
        <Icon name="shield-checkmark-outline" size={15} />
        {live
          ? 'Data berasal langsung dari SIKPSN produksi. Pastikan data yang disimpan sudah benar.'
          : 'Data demo tersimpan lokal. Anda dapat mengubah atau menambah catatan kapan saja.'}
      </footer>
    </div>
  );
}
