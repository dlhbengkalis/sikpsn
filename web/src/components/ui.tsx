import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from './Icon';
import type { Facility } from '../lib/types';

export function Spinner({ label = 'Memuat data…', full = false }: { label?: string; full?: boolean }) {
  return (
    <div className={`spinner-wrap ${full ? 'spinner-full' : ''}`} role="status">
      <span className="spinner" />
      <span>{label}</span>
    </div>
  );
}

export function PageHeader({
  title, subtitle, eyebrow, backTo, actions,
}: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  backTo?: string;
  actions?: ReactNode;
}) {
  const navigate = useNavigate();
  return (
    <header className="page-head">
      <div className="page-head-main">
        {backTo !== undefined && (
          <button type="button" className="back-button" onClick={() => (backTo ? navigate(backTo) : navigate(-1))}>
            <Icon name="chevron-back" size={18} />
            <span>Kembali</span>
          </button>
        )}
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="page-head-actions">{actions}</div>}
    </header>
  );
}

export function FacilityHero({ facility, compact = false, right }: { facility: Facility; compact?: boolean; right?: ReactNode }) {
  const location = [facility.city, facility.province].filter(Boolean).join(', ');
  return (
    <div className={`facility-hero ${compact ? 'facility-hero-compact' : ''}`}>
      <div className="facility-hero-glow" />
      <div className="facility-hero-main">
        <div className="facility-hero-icon">
          <Icon name="business" size={22} />
        </div>
        <div className="facility-hero-copy">
          <span className="facility-hero-kicker">Fasilitas aktif</span>
          <strong>{facility.name}</strong>
          <span className="facility-hero-loc">
            <Icon name="location-outline" size={13} />
            {location || 'Lokasi belum tersedia'}
          </span>
        </div>
        <span className="facility-type-badge">{facility.type_label}</span>
      </div>
      {right && <div className="facility-hero-right">{right}</div>}
    </div>
  );
}

export function StatCard({
  icon, label, value, unit, hint, tone = 'blue', onClick,
}: {
  icon: string;
  label: string;
  value: string | number;
  unit?: string;
  hint?: string;
  tone?: 'blue' | 'green' | 'orange' | 'purple';
  onClick?: () => void;
}) {
  const Wrapper = onClick ? 'button' : 'div';
  return (
    <Wrapper className={`stat-card stat-${tone}`} onClick={onClick} type={onClick ? 'button' : undefined}>
      <span className="stat-icon"><Icon name={icon} size={20} /></span>
      <div className="stat-copy">
        <span className="stat-label">{label}</span>
        <div className="stat-value">
          {value}
          {unit && <small>{unit}</small>}
        </div>
        {hint && <span className="stat-hint">{hint}</span>}
      </div>
    </Wrapper>
  );
}

export function Badge({ children, tone = 'blue', icon }: { children: ReactNode; tone?: string; icon?: string }) {
  return (
    <span className={`badge badge-${tone}`}>
      {icon && <Icon name={icon} size={12} />}
      {children}
    </span>
  );
}

export function EmptyState({
  icon = 'file-tray-outline', title, description, action,
}: {
  icon?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon"><Icon name={icon} size={28} /></span>
      <h3>{title}</h3>
      {description && <p>{description}</p>}
      {action}
    </div>
  );
}

export function Field({
  label, icon, htmlFor, required, optional, hint, children, className = '',
}: {
  label: string;
  icon?: string;
  htmlFor?: string;
  required?: boolean;
  optional?: boolean;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`field ${className}`}>
      <div className="field-label-row">
        <label className="field-label" htmlFor={htmlFor}>
          {icon && <Icon name={icon} size={16} />}
          {label}
          {required && <span className="required">*</span>}
        </label>
        {optional && <span className="optional-badge">Opsional</span>}
      </div>
      {children}
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  );
}

export function SelectButton({
  value, placeholder, onClick, icon, disabled,
}: {
  value?: string | null;
  placeholder: string;
  onClick: () => void;
  icon?: string;
  disabled?: boolean;
}) {
  return (
    <button type="button" className={`select-button ${value ? 'has-value' : ''}`} onClick={onClick} disabled={disabled}>
      {icon && <Icon name={icon} size={18} />}
      <span>{value || placeholder}</span>
      <Icon name="chevron-forward" size={18} className="select-chevron" />
    </button>
  );
}

export function UnitPicker({ value, onChange }: { value: string; onChange: (unit: string) => void }) {
  const units = [
    { value: 'M3', label: 'M³' },
    { value: 'TON', label: 'TON' },
    { value: 'KG', label: 'KG' },
  ];
  return (
    <div className="unit-picker" role="group" aria-label="Unit pengukuran">
      {units.map((unit) => (
        <button
          key={unit.value}
          type="button"
          className={value === unit.value ? 'active' : ''}
          onClick={() => onChange(unit.value)}
        >
          {unit.label}
        </button>
      ))}
    </div>
  );
}

export function Tabs({
  items, value, onChange,
}: {
  items: Array<{ value: string; label: string; icon?: string; count?: number }>;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="tabs" role="tablist">
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          role="tab"
          aria-selected={value === item.value}
          className={value === item.value ? 'active' : ''}
          onClick={() => onChange(item.value)}
        >
          {item.icon && <Icon name={item.icon} size={16} />}
          {item.label}
          {typeof item.count === 'number' && <span className="tab-count">{item.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Segmented({
  items, value, onChange,
}: {
  items: Array<{ value: string; label: string }>;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="segmented">
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          className={value === item.value ? 'active' : ''}
          onClick={() => onChange(item.value)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
