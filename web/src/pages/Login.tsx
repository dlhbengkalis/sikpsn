import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Icon } from '../components/Icon';
import { Logo } from '../components/Logo';

const DEMO_ACCOUNTS = [
  { label: 'TPA Bantan', email: 'operator@sikpsn.go.id', password: 'sikpsn123', role: 'Operator TPA' },
  { label: 'TPS 3R Balai Makam', email: 'tps3r@sikpsn.go.id', password: 'sikpsn123', role: 'Operator TPS3R' },
];

export function LoginPage() {
  const { boot, login, loginLive } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState<'demo' | 'live'>(() => (
    typeof window !== 'undefined' && window.localStorage.getItem('sikpsn_login_mode') === 'live' ? 'live' : 'demo'
  ));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [filledDemo, setFilledDemo] = useState('');

  useEffect(() => {
    if (boot) navigate('/', { replace: true });
  }, [boot, navigate]);

  function switchMode(next: 'demo' | 'live') {
    setMode(next);
    setError('');
    if (typeof window !== 'undefined') window.localStorage.setItem('sikpsn_login_mode', next);
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Email dan kata sandi wajib diisi.');
      return;
    }
    setLoading(true);
    try {
      if (mode === 'live') await loginLive(email.trim(), password);
      else await login(email.trim(), password);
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
              Catat sampah masuk, hasil pemilahan, dan sampah keluar. Lengkapi data TPA —
              penutupan harian, gas metan, dan uji lab kualitas air.
            </p>
            <ul className="login-features">
              <li><span><Icon name="checkmark" size={14} /></span>Pencatatan harian yang cepat dan terstruktur</li>
              <li><span><Icon name="checkmark" size={14} /></span>Rekap otomatis dan riwayat data fasilitas</li>
              <li><span><Icon name="checkmark" size={14} /></span>Data TPA terintegrasi dalam satu dasbor</li>
            </ul>
          </div>

          <div className="login-showcase">
            <div className="showcase-card">
              <div className="showcase-head">
                <span className="showcase-icon"><Icon name="trash-outline" size={18} /></span>
                <span>Input Sampah Masuk</span>
                <span className="showcase-badge">Hari ini</span>
              </div>
              <div className="showcase-amount">24,8 <small>M³</small></div>
              <div className="showcase-bars">
                <span style={{ width: '78%' }} />
                <span style={{ width: '54%' }} />
                <span style={{ width: '36%' }} />
              </div>
              <div className="showcase-foot">
                <span><Icon name="car-outline" size={13} /> D 8123 AB</span>
                <span><Icon name="location-outline" size={13} /> TPS3R Cibiru</span>
              </div>
            </div>
            <div className="showcase-side">
              <div className="mini-stat">
                <span className="mini-stat-icon green"><Icon name="leaf-outline" size={17} /></span>
                <div><small>Dipilah bulan ini</small><strong>86,4 M³</strong></div>
              </div>
              <div className="mini-stat">
                <span className="mini-stat-icon amber"><Icon name="server-outline" size={17} /></span>
                <div><small>Data TPA</small><strong>Lengkap</strong></div>
              </div>
            </div>
          </div>

          <footer className="login-visual-foot">
            <span>© 2026 SIKPSN</span>
            <span>Versi web dari aplikasi Fasilitas Persampahan</span>
          </footer>
        </div>
      </section>

      <section className="login-panel">
        <div className="login-card">
          <div className="login-mobile-brand"><Logo size={38} /></div>
          <div className="login-mode" role="tablist" aria-label="Pilih mode masuk">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'demo'}
              className={mode === 'demo' ? 'active' : ''}
              onClick={() => switchMode('demo')}
            >
              <Icon name="flask-outline" size={16} />
              Demo lokal
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'live'}
              className={mode === 'live' ? 'active' : ''}
              onClick={() => switchMode('live')}
            >
              <Icon name="globe-outline" size={16} />
              SIKPSN Produksi
            </button>
          </div>

          <span className="eyebrow">{mode === 'live' ? 'Terhubung ke sistem nasional' : 'Selamat datang kembali'}</span>
          <h2>{mode === 'live' ? 'Masuk ke SIKPSN' : 'Masuk ke akun demo'}</h2>
          <p className="login-sub">
            {mode === 'live'
              ? 'Gunakan akun operator fasilitas. Kredensial diteruskan ke server SIKPSN dan tidak disimpan di browser.'
              : 'Gunakan email dan kata sandi operator fasilitas yang terdaftar pada data demo.'}
          </p>

          {mode === 'live' && (
            <div className="login-live-note">
              <Icon name="information-circle-outline" size={17} />
              <span>
                Akun <strong>Administrator</strong> tidak bisa input transaksi. Gunakan akun
                <strong> Pengguna/operator</strong> yang terhubung ke satu fasilitas.
              </span>
            </div>
          )}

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
              {loading ? <span className="spinner spinner-sm" /> : <Icon name={mode === 'live' ? 'globe-outline' : 'log-in-outline'} size={19} />}
              {loading ? (mode === 'live' ? 'Menghubungkan ke SIKPSN…' : 'Memeriksa akun…') : (mode === 'live' ? 'Masuk ke SIKPSN' : 'Masuk')}
            </button>
          </form>

          {mode === 'demo' && <div className="demo-box">
            <div className="demo-box-head">
              <span>Akun demo</span>
              <small>Klik untuk mengisi</small>
            </div>
            <div className="demo-list">
              {DEMO_ACCOUNTS.map((account) => (
                <button
                  key={account.email}
                  type="button"
                  className={`demo-account ${filledDemo === account.email ? 'active' : ''}`}
                  onClick={() => {
                    setEmail(account.email);
                    setPassword(account.password);
                    setFilledDemo(account.email);
                    setError('');
                  }}
                >
                  <span className="demo-account-icon"><Icon name="person-outline" size={16} /></span>
                  <span className="demo-account-copy">
                    <strong>{account.label}</strong>
                    <small>{account.email}</small>
                  </span>
                  <span className="demo-account-role">{account.role}</span>
                </button>
              ))}
            </div>
            <p className="demo-hint">Kata sandi demo: <code>sikpsn123</code></p>
          </div>}

          <p className="login-legal">
            Dengan masuk, Anda menyetujui ketentuan penggunaan data SIKPSN.
            <br />Butuh bantuan? Hubungi admin fasilitas setempat.
          </p>
        </div>
      </section>
    </div>
  );
}
