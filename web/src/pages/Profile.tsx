import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { initials } from '../lib/format';
import { Icon } from '../components/Icon';
import { PageHeader } from '../components/ui';

export function ProfilePage() {
  const { boot, logout } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  if (!boot) return null;
  const { user, facility } = boot;
  const live = boot.mode === 'live';

  async function handleLogout() {
    await logout();
    toast.showToast('Anda telah keluar.', 'info');
    navigate('/login', { replace: true });
  }

  return (
    <div className="page-stack">
      <PageHeader title="Profil Saya" subtitle="Informasi akun dan fasilitas yang Anda kelola." />

      <section className="profile-hero">
        <div className="profile-avatar">{initials(user.name)}</div>
        <div className="profile-copy">
          <span className="eyebrow">{live ? 'Terhubung ke SIKPSN produksi' : 'Operator fasilitas'}</span>
          <h2>{user.name}</h2>
          <p>{user.email}</p>
          <div className="profile-chips">
            <span><Icon name="shield-checkmark-outline" size={14} />{user.role}</span>
            <span><Icon name="business-outline" size={14} />{facility.type_label}</span>
            {live && <span><Icon name="globe-outline" size={14} />Produksi SIKPSN</span>}
          </div>
        </div>
        <div className="profile-hero-art" aria-hidden="true">
          <Icon name="person-circle" size={170} />
        </div>
      </section>

      <div className="profile-grid">
        <section className="detail-card">
          <header><span className="detail-card-icon"><Icon name="business-outline" size={18} /></span><h2>Informasi fasilitas</h2></header>
          <dl className="detail-list">
            <div><dt>Nama fasilitas</dt><dd>{facility.name}</dd></div>
            <div><dt>Jenis fasilitas</dt><dd>{facility.type_label}</dd></div>
            <div><dt>Alamat</dt><dd>{facility.address || 'Tidak tersedia'}</dd></div>
            <div><dt>Kota/Kabupaten</dt><dd>{facility.city || 'Tidak tersedia'}</dd></div>
            <div><dt>Provinsi</dt><dd>{facility.province || 'Tidak tersedia'}</dd></div>
            <div><dt>ID fasilitas</dt><dd className="mono">{facility.id}</dd></div>
          </dl>
        </section>

        <section className="detail-card">
          <header><span className="detail-card-icon green"><Icon name="person-outline" size={18} /></span><h2>Informasi akun</h2></header>
          <dl className="detail-list">
            <div><dt>Nama lengkap</dt><dd>{user.name}</dd></div>
            <div><dt>Email</dt><dd>{user.email}</dd></div>
            <div><dt>Peran</dt><dd>{user.role}</dd></div>
            <div><dt>ID pengguna</dt><dd className="mono">{user.id}</dd></div>
            <div><dt>Status sesi</dt><dd><span className="badge badge-green"><Icon name="checkmark-circle" size={12} />Aktif</span></dd></div>
          </dl>
        </section>

        <section className="detail-card profile-about">
          <header><span className="detail-card-icon purple"><Icon name="information-circle-outline" size={18} /></span><h2>Tentang aplikasi</h2></header>
          <p>
            SIKPSN Fasilitas Persampahan versi web adalah adaptasi dari aplikasi Android
            <strong> FasilitasPersampahan</strong>. Alur dan istilah mengikuti aplikasi asli,
            dengan tata letak yang disesuaikan untuk peramban desktop dan ponsel.
          </p>
          <div className="about-meta">
            <span>Versi web <strong>1.0.0</strong></span>
            <span>Sumber data <strong>lokal (demo)</strong></span>
          </div>
        </section>
      </div>

      <section className="profile-logout">
        <div>
          <h3>Keluar dari akun</h3>
          <p>Anda perlu masuk kembali untuk mengakses data fasilitas.</p>
        </div>
        <button type="button" className="btn btn-danger-soft" onClick={handleLogout}>
          <Icon name="log-out-outline" size={18} /> Keluar
        </button>
      </section>
    </div>
  );
}
