import { Link } from 'react-router-dom';
import { Icon } from '../components/Icon';

export function NotFoundPage() {
  return (
    <div className="notfound">
      <span className="notfound-icon"><Icon name="map-outline" size={36} /></span>
      <h1>Halaman tidak ditemukan</h1>
      <p>Tautan yang Anda buka mungkin sudah berubah atau tidak tersedia.</p>
      <Link to="/" className="btn btn-primary"><Icon name="home-outline" size={18} /> Kembali ke Dashboard</Link>
    </div>
  );
}
