import type { Kind } from './types';

export const MONTHS_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export function fmtDate(value: string | Date | null | undefined, opts?: Intl.DateTimeFormatOptions) {
  if (!value) return '—';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('id-ID', opts || { day: '2-digit', month: 'short', year: 'numeric' });
}

export function fmtLongDate(value: string | Date | null | undefined) {
  if (!value) return '—';
  const d = value instanceof Date ? value : new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export function fmtTime(value: string | Date | null | undefined) {
  if (!value) return '—';
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

export function fmtNumber(value: number | string | null | undefined, digits = 2) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0';
  return n.toLocaleString('id-ID', { maximumFractionDigits: digits });
}

export function unitLabel(unit?: string) {
  return unit === 'M3' ? 'M³' : unit || 'M³';
}

export function periodLabel(period: string) {
  const [year, month] = period.split('-').map(Number);
  return `${MONTHS_ID[(month || 1) - 1]} ${year}`;
}

export function todayKey(d = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function currentPeriod(d = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function toLocalInput(d = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
}

export function bytes(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

export const KIND_META: Record<Kind, { label: string; short: string; color: string; soft: string; icon: string }> = {
  masuk: { label: 'Sampah Masuk', short: 'Masuk', color: '#2563EB', soft: '#E8EFFF', icon: 'trash-outline' },
  pemilahan: { label: 'Hasil Pemilahan', short: 'Pemilahan', color: '#059669', soft: '#E7F8F1', icon: 'albums-outline' },
  keluar: { label: 'Sampah Keluar', short: 'Keluar', color: '#D97706', soft: '#FFF4E5', icon: 'exit-outline' },
};
