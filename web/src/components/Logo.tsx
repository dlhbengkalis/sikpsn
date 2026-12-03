import { Link } from 'react-router-dom';

export function Logo({ size = 40, withText = true, light = false }: { size?: number; withText?: boolean; light?: boolean }) {
  return (
    <Link to="/" className={`brand ${light ? 'brand-light' : ''}`} aria-label="SIKPSN beranda">
      <img src="/logo.svg" width={size} height={size} alt="" className="brand-mark" />
      {withText && (
        <span className="brand-copy">
          <strong>SIKPSN</strong>
          <small>Fasilitas Persampahan</small>
        </span>
      )}
    </Link>
  );
}
