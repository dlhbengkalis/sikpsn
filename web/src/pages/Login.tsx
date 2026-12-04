import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Icon } from '../components/Icon';
import { Logo } from '../components/Logo';

export function LoginPage() {
  const { boot, loginLive } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (boot) navigate('/', { replace: true });
  }, [boot, navigate]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Email dan kata sandi wajib diisi.');
      return;
    }
    setLoading(true);
    try {
      await loginLive(email.trim(), password);
      const state = location.state as { from?: string } | null;
      navigate(state?.from || '/', { replace: true });
    } catch (err: any) {
      setError(err?.message || 'Gagal masuk. Periksa koneksi Anda.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <section className="login-visual">
        <div className="login-visual-grid" />
        <div className="login-visual-orb orb-a" />
        <div className="login-visual-orb orb-b" />
        <div className="login-visual-inner">
          <Logo size={44} light />
          <div className="login-hero">
            <span className="login-pill">
              <span className="pulse-dot" />
              SIKPSN · Kementerian Lingkungan Hidup
            </span>
            <h1>Kelola data persampahan dari satu ruang kerja.</h1>
            <p>
              Catat sampah masuk, hasil pemilahan, dan sampah keluar langsung ke SIKPSN
              memakai akun operator fasilitas Anda.
            </p>
            <ul className="login-features">
              <li><span><Icon name="checkmark" size={14} /></span>Pencatatan harian yang cepat dan terstruktur</li>
              <li><span><Icon name="checkmark" size={14} /></span>Data langsung tersimpan di SIKPSN nasional</li>
              <li><span><Icon name="checkmark" size={14} /></span>Bisa dibuka dari komputer maupun ponsel</li>
            </ul>
          </div>

          <footer className="login-visual-foot">
            <span>© 2026 DLH Kabupaten Bengkalis</span>
            <span>Versi web dari aplikasi Fasilitas Persampahan</span>
          </footer>
        </div>
      </section>

      <section className="login-panel">
        <div className="login-card">
          <div className="login-mobile-brand"><Logo size={38} /></div>

          <span className="eyebrow">Terhubung ke sistem nasional</span>
          <h2>Masuk ke SIKPSN</h2>
          <p className="login-sub">
            Gunakan akun operator fasilitas SIKPSN. Kredensial diteruskan ke server SIKPSN dan tidak disimpan.
          </p>

          <div className="login-live-note">
            <Icon name="information-circle-outline" size={17} />
            <span>
              Akun <strong>Administrator</strong> tidak bisa input transaksi. Gunakan akun
              <strong> Pengguna/operator</strong> yang terhubung ke satu fasilitas.
            </span>
          </div>

          <form className="login-form" onSubmit={handleSubmit}>
            <label className="login-label" htmlFor="email">Email</label>
            <div className="login-input">
              <Icon name="mail-outline" size={19} />
              <input
                id="email"
                type="email"
                autoComplete="username"
                placeholder="nama@fasilitas.go.id"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </div>

            <label className="login-label" htmlFor="password">Kata Sandi</label>
            <div className="login-input">
              <Icon name="lock-closed-outline" size={19} />
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder="Masukkan kata sandi"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              <button
                type="button"
                className="icon-button subtle"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
              >
                <Icon name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={19} />
              </button>
            </div>

            {error && (
              <div className="form-alert" role="alert">
                <Icon name="alert-circle" size={18} />
                <span>{error}</span>
              </div>
            )}

            <button type="submit" className="login-submit" disabled={loading}>
              {loading ? <span className="spinner spinner-sm" /> : <Icon name="globe-outline" size={19} />}
              {loading ? 'Menghubungkan ke SIKPSN…' : 'Masuk ke SIKPSN'}
            </button>
          </form>

          <p className="login-legal">
            Dengan masuk, Anda menyetujui ketentuan penggunaan data SIKPSN.
            <br />Butuh bantuan? Hubungi admin fasilitas setempat.
          </p>
        </div>
      </section>
    </div>
  );
}
