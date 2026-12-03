import { useEffect, useMemo, useState } from 'react';
import { Modal } from './Modal';
import { Icon } from './Icon';

export interface PickerItem {
  id: string;
  label: string;
  sublabel?: string;
  icon?: string;
  group?: string;
  disabled?: boolean;
  badge?: string;
}

export interface PickerGroup {
  value: string;
  label: string;
}

export function PickerModal({
  open, title, subtitle, note, items, selectedId, placeholder = 'Cari…', groups, onSelect, onClose, emptyText = 'Tidak ada hasil',
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  note?: string;
  items: PickerItem[];
  selectedId?: string | null;
  placeholder?: string;
  groups?: PickerGroup[];
  onSelect: (item: PickerItem) => void;
  onClose: () => void;
  emptyText?: string;
}) {
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState('all');

  useEffect(() => {
    if (open) {
      setSearch('');
      setGroup('all');
    }
  }, [open]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (group !== 'all' && item.group !== group) return false;
      if (!q) return true;
      return `${item.label} ${item.sublabel || ''}`.toLowerCase().includes(q);
    });
  }, [items, search, group]);

  return (
    <Modal open={open} onClose={onClose} title={title} subtitle={subtitle} size="sm">
      <div className="search-box">
        <Icon name="search" size={18} />
        <input
          autoFocus
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
        />
        {search && (
          <button type="button" className="icon-button subtle" onClick={() => setSearch('')} aria-label="Hapus pencarian">
            <Icon name="close-circle" size={18} />
          </button>
        )}
      </div>
      {note && <div className="picker-note"><Icon name="information-circle-outline" size={15} /><span>{note}</span></div>}
      {groups && groups.length > 0 && (
        <div className="picker-filters" role="group" aria-label="Filter jenis fasilitas">
          <button type="button" className={group === 'all' ? 'active' : ''} onClick={() => setGroup('all')}>
            Semua <span>{items.length}</span>
          </button>
          {groups.map((option) => {
            const count = items.filter((item) => item.group === option.value).length;
            return (
              <button key={option.value} type="button" className={group === option.value ? 'active' : ''} onClick={() => setGroup(option.value)}>
                {option.label} <span>{count}</span>
              </button>
            );
          })}
        </div>
      )}
      <div className="picker-list">
        {filtered.length === 0 && (
          <div className="picker-empty">
            <Icon name="search-outline" size={24} />
            <span>{emptyText}</span>
          </div>
        )}
        {filtered.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={item.disabled}
            aria-disabled={item.disabled || undefined}
            className={`picker-item ${selectedId === item.id ? 'selected' : ''} ${item.disabled ? 'picker-item-disabled' : ''}`}
            onClick={() => {
              if (item.disabled) return;
              onSelect(item);
              setSearch('');
            }}
          >
            <span className="picker-icon">
              <Icon name={item.icon || 'ellipse-outline'} size={19} />
            </span>
            <span className="picker-copy">
              <strong>{item.label}</strong>
              {item.sublabel && <small>{item.sublabel}</small>}
            </span>
            {item.badge && <span className="picker-badge">{item.badge}</span>}
            {selectedId === item.id && <Icon name="checkmark-circle" size={20} className="picker-check" />}
          </button>
        ))}
      </div>
    </Modal>
  );
}
