import type { BreakdownGroup } from '../lib/breakdown';
import { breakdownTotal } from '../lib/breakdown';
import { fmtNumber, unitLabel } from '../lib/format';
import { Icon } from './Icon';

export function BreakdownInput({
  enabled, onToggle, groups, values, unit, onChange,
}: {
  enabled: boolean;
  onToggle: () => void;
  groups: BreakdownGroup[];
  values: Record<string, string>;
  unit: string;
  onChange: (key: string, value: string) => void;
}) {
  const total = breakdownTotal(values);
  return (
    <div className="breakdown-block">
      <button
        type="button"
        className={`breakdown-toggle ${enabled ? 'active' : ''}`}
        onClick={onToggle}
        aria-expanded={enabled}
      >
        <span className="breakdown-check"><Icon name={enabled ? 'checkmark' : 'add'} size={16} /></span>
        <span className="breakdown-toggle-copy">
          <strong>Masukkan hasil pemilahan</strong>
          <small>Rincian jenis sampah yang berhasil dipilah</small>
        </span>
        <Icon name={enabled ? 'chevron-up' : 'chevron-down'} size={18} />
      </button>

      {enabled && (
        <div className="breakdown-panel">
          <div className="breakdown-total">
            <div>
              <span>Total sampah yang dipilah</span>
              <small>Dihitung otomatis dari rincian di bawah</small>
            </div>
            <strong>{fmtNumber(total)} <em>{unitLabel(unit)}</em></strong>
          </div>

          {groups.map((group) => (
            <section key={group.title} className="breakdown-group">
              <header>
                <span className="breakdown-group-icon"><Icon name={group.icon} size={15} /></span>
                <h3>{group.title}</h3>
                <span className="breakdown-group-count">{group.fields.length} jenis</span>
              </header>
              <div className="breakdown-grid">
                {group.fields.map((field) => (
                  <label key={field.key} className="breakdown-row">
                    <span>{field.label}</span>
                    <span className="breakdown-input-wrap">
                      <input
                        inputMode="decimal"
                        value={values[field.key] ?? ''}
                        placeholder="0"
                        onChange={(event) => {
                          const next = event.target.value;
                          if (/^\d*([.,]\d*)?$/.test(next)) onChange(field.key, next.replace(',', '.'));
                        }}
                      />
                      <small>{unitLabel(unit)}</small>
                    </span>
                  </label>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
