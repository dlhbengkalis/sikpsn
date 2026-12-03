import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { fmtLongDate, initials } from '../lib/format';
import { Icon } from './Icon';
import { Logo } from './Logo';
import { Spinner } from './ui';

const isTpa = (type?: string) => (type || '').toLowerCase() === 'tpa';

export function AppShell() {
  const { boot, logout } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  if (!boot) return <Spinner full label="Memuat ruang kerja…" />;

  const { user, facility } = boot;
  const live = boot.mode === 'live';
  const showTpa = isTpa(facility.type) && !live;
  const inputActive = location.pathname.startsWith('/input');
  const dateText = fmtLongDate(new Date());

  const navItems = [
    { to: '/', label: 'Dashboard', icon: 'home-outline', activeIcon: 'home', end: true },
    { to: '/input/masuk', label: 'Sampah Masuk', icon: 'add-circle-outline', activeIcon: 'add-circle' },
    { to: '/input/pemilahan', label: 'Pemilahan', icon: 'albums-outline', activeIcon: 'albums' },
    { to: '/input/keluar', label: 'Sampah Keluar', icon: 'exit-outline', activeIcon: 'exit' },
    { to: '/data', label: 'Data Input', icon: 'list-outline', activeIcon: 'list' },
    ...(showTpa ? [{ to: '/tpa', label: 'Data TPA', icon: 'server-outline', activeIcon: 'server' }] : []),
  ];

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <Logo size={40} />
        </div>

        <div className="sidebar-facility">
          <span className="sidebar-facility-icon"><Icon name="business" size={18} /></span>
          <div>
            <span>{live ? 'Fasilitas · Produksi' : 'Fasilitas'}</span>
            <strong>{facility.name}</strong>
            <small>{[facility.city, facility.province].filter(Boolean).join(', ')}</small>
          </div>
        </div>

        <nav className="sidebar-nav" aria-label="Navigasi utama">
          <span className="nav-section">Menu utama</span>
          {navItems.slice(0, 1).map((item) => (
            <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              {({ isActive }) => (
                <>
                  <Icon name={isActive ? item.activeIcon : item.icon} size={19} />
                  <span>{item.label}</span>
                </>
              )}
            </NavLink>
          ))}

          <span className="nav-section">Input data</span>
          {navItems.slice(1, 4).map((item) => (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              {({ isActive }) => (
                <>
                  <Icon name={isActive ? item.activeIcon : item.icon} size={19} />
                  <span>{item.label}</span>
                </>
              )}
            </NavLink>
          ))}

          <span className="nav-section">Laporan</span>
          {navItems.slice(4).map((item) => (
            <NavLink key={item.to} to={item.to} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              {({ isActive }) => (
                <>
                  <Icon name={isActive ? item.activeIcon : item.icon} size={19} />
                  <span>{item.label}</span>
                </>
              )}
            </NavLink>
          ))}

          <span className="nav-section">Akun</span>
          <NavLink to="/profil" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            {({ isActive }) => (
              <>
                <Icon name={isActive ? 'person' : 'person-outline'} size={19} />
                <span>Profil Saya</span>
              </>
            )}
          </NavLink>
        </nav>

        <div className="sidebar-foot">
          <div className="sidebar-user">
            <span className="avatar avatar-sm">{initials(user.name)}</span>
            <div>
              <strong>{user.name}</strong>
              <small>{user.role}</small>
            </div>
          </div>
          <button
            type="button"
            className="logout-button"
            onClick={async () => {
              await logout();
              navigate('/login', { replace: true });
            }}
          >
            <Icon name="log-out-outline" size={18} />
            Keluar
          </button>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <div className="topbar-mobile-brand">
            <Logo size={34} />
          </div>
          <div className="topbar-context">
            <span className="topbar-eyebrow">{live ? 'Mode produksi SIKPSN' : 'Ruang kerja operator'}</span>
            <strong>{facility.name}</strong>
          </div>
          <div className="topbar-right">
            <span className={`mode-badge ${live ? 'live' : 'local'}`}>
              <span className="mode-dot" />
              {live ? 'Produksi' : 'Demo lokal'}
            </span>
            <div className="today-chip">
              <Icon name="calendar-outline" size={16} />
              <span>{dateText}</span>
            </div>
            <button
              type="button"
              className="icon-button topbar-bell"
              aria-label="Notifikasi"
              onClick={() => toast.showToast('Tidak ada notifikasi baru.', 'info')}
            >
              <Icon name="notifications-outline" size={21} />
              <span className="dot" />
            </button>
            <NavLink to="/profil" className="topbar-user" aria-label="Buka profil">
              <span className="avatar avatar-sm">{initials(user.name)}</span>
              <span className="topbar-user-copy">
                <strong>{user.name}</strong>
                <small>{user.role}</small>
              </span>
              <Icon name="chevron-down" size={14} />
            </NavLink>
          </div>
        </header>

        {live && (
          <div className="live-banner">
            <Icon name="shield-checkmark-outline" size={16} />
            <span>
              Terhubung ke <strong>SIKPSN produksi</strong>. Setiap input yang disimpan akan dikirim ke sistem nasional.
            </span>
          </div>
        )}

        <main className="page">
          <Outlet />
        </main>
      </div>

      <nav className="mobile-tabs" aria-label="Navigasi bawah">
        <NavLink to="/" end className={({ isActive }) => `mobile-tab ${isActive ? 'active' : ''}`}>
          <Icon name="home-outline" size={22} />
          <span>Dashboard</span>
        </NavLink>
        <NavLink to="/input/masuk" className={() => `mobile-tab ${inputActive ? 'active' : ''}`}>
          <Icon name="add-circle-outline" size={22} />
          <span>Input</span>
        </NavLink>
        <NavLink to="/data" className={({ isActive }) => `mobile-tab ${isActive ? 'active' : ''}`}>
          <Icon name="list-outline" size={22} />
          <span>Data</span>
        </NavLink>
        {showTpa ? (
          <NavLink to="/tpa" className={({ isActive }) => `mobile-tab ${isActive ? 'active' : ''}`}>
            <Icon name="server-outline" size={22} />
            <span>TPA</span>
          </NavLink>
        ) : (
          <NavLink to="/profil" className={({ isActive }) => `mobile-tab ${isActive ? 'active' : ''}`}>
            <Icon name="person-outline" size={22} />
            <span>Profil</span>
          </NavLink>
        )}
        {showTpa && (
          <NavLink to="/profil" className={({ isActive }) => `mobile-tab ${isActive ? 'active' : ''}`}>
            <Icon name="person-outline" size={22} />
            <span>Profil</span>
          </NavLink>
        )}
      </nav>
    </div>
  );
}
