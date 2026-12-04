import { Link } from 'react-router-dom';
import type { Entry } from '../lib/types';
import { KIND_META, fmtDate, fmtNumber, fmtTime, unitLabel } from '../lib/format';
import { Icon } from './Icon';

export function EntryCard({
  entry, showArrow = true, onDelete,
}: { entry: Entry; showArrow?: boolean; onDelete?: (entry: Entry) => void }) {
  const meta = KIND_META[entry.kind];
  const vehicle = entry.vehicle ? `${entry.vehicle.license_number} · ${entry.vehicle.type}` : 'Tanpa kendaraan';
  const amount = `${fmtNumber(entry.amount)} ${unitLabel(entry.unit)}`;
  const secondary = entry.kind === 'masuk'
    ? entry.source_facility?.name
    : entry.kind === 'keluar'
      ? entry.dest_facility?.name
      : entry.sorted_total
        ? `${fmtNumber(entry.sorted_total)} ${unitLabel(entry.unit)} hasil dipilah`
        : null;

  return (
    <Link to={`/data/${entry.id}`} className="entry-card" title="Lihat detail data">
      <span className="entry-icon" style={{ background: meta.soft, color: meta.color }}>
        <Icon name="document-text-outline" size={20} />
      </span>
      <div className="entry-main">
        <div className="entry-top">
          <span className="entry-kind" style={{ color: meta.color }}>{meta.short}</span>
          <span className="entry-amount">{amount}</span>
        </div>
        <div className="entry-meta">
          <span><Icon name="calendar-outline" size={13} />{fmtDate(entry.occurred_at)}</span>
          <span><Icon name="time-outline" size={13} />{fmtTime(entry.occurred_at)}</span>
          <span><Icon name="car-outline" size={13} />{vehicle}</span>
        </div>
        {secondary && <div className="entry-sub"><Icon name="git-branch-outline" size={13} />{secondary}</div>}
      </div>
      {onDelete && (
        <button
          type="button"
          className="icon-button danger"
          title="Hapus data ini"
          aria-label="Hapus data ini"
          style={{ flexShrink: 0, alignSelf: 'center' }}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onDelete(entry);
          }}
        >
          <Icon name="trash-outline" size={19} />
        </button>
      )}
      {showArrow && <Icon name="chevron-forward" size={18} className="entry-arrow" />}
    </Link>
  );
}
