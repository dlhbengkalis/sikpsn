import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import type { Kind } from '../lib/types';
import { breakdownTotal, groupsForFacility } from '../lib/breakdown';
import { KIND_META, fmtDate, fmtNumber, fmtTime, toLocalInput, unitLabel } from '../lib/format';
import { BreakdownInput } from '../components/BreakdownInput';
import { Icon } from '../components/Icon';
import { PickerModal, type PickerItem } from '../components/PickerModal';
import { FacilityHero, Field, PageHeader, SelectButton, Spinner, UnitPicker } from '../components/ui';

const CONFIG: Record<Kind, {
  title: string;
  subtitle: string;
  hero: string;
  icon: string;
  tone: string;
  amountLabel: string;
  amountHint: string;
  tips: string[];
}> = {
  masuk: {
    title: 'Input Sampah Masuk',
    subtitle: 'Catat sampah yang diterima fasilitas Anda hari ini.',
    hero: 'Pencatatan sampah masuk',
    icon: 'trash-outline',
    tone: 'blue',
    amountLabel: 'Sampah yang masuk',
    amountHint: 'Masukkan volume atau berat total sampah yang diterima.',
    tips: [
      'Pilih kendaraan pengangkut jika tersedia.',
      'Tentukan fasilitas asal sampah.',
      'Aktifkan rincian pemilahan untuk mencatat hasil sortir.',
    ],
  },
  pemilahan: {
    title: 'Input Pemilahan',
    subtitle: 'Catat total sampah yang berhasil dipilah.',
    hero: 'Pencatatan hasil pemilahan',
    icon: 'albums-outline',
    tone: 'green',
    amountLabel: 'Total sampah yang dipilah',
    amountHint: 'Masukkan total sampah yang selesai dipilah pada sesi ini.',
    tips: [
      'Gunakan unit yang sama dengan pencatatan sampah masuk.',
      'Catatan tambahan membantu verifikasi data.',
    ],
  },
  keluar: {
    title: 'Input Sampah Keluar',
    subtitle: 'Catat sampah yang dikirim keluar dari fasilitas.',
    hero: 'Pencatatan sampah keluar',
    icon: 'exit-outline',
    tone: 'orange',
    amountLabel: 'Sampah yang keluar',
    amountHint: 'Masukkan volume atau berat total sampah yang dikirim keluar.',
    tips: [
      'Tujuan fasilitas wajib dipilih.',
      'Pilih kendaraan yang digunakan untuk pengiriman.',
      'Rincian pemilahan bersifat opsional.',
    ],
  },
};

export function EntryFormPage({ kind }: { kind: Kind }) {
  const { boot, refresh } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const config = CONFIG[kind];
  const isPemilahan = kind === 'pemilahan';
  const needsFacility = kind === 'masuk' || kind === 'keluar';

  const [occurredAt, setOccurredAt] = useState(toLocalInput());
  const [vehicleId, setVehicleId] = useState('');
  const [sourceId, setSourceId] = useState('');
  const [destId, setDestId] = useState('');
  const [unit, setUnit] = useState('KG');
  const [amount, setAmount] = useState('');
  const [showBreakdown, setShowBreakdown] = useState(false);
  const [breakdown, setBreakdown] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [picker, setPicker] = useState<null | 'vehicle' | 'source' | 'dest'>(null);

  const live = boot?.mode === 'live';
  const groups = useMemo(() => groupsForFacility(boot?.facility.type), [boot?.facility.type]);

  // Pastikan daftar fasilitas selalu versi terbaru, termasuk bila data referensi
  // baru saja diperbarui saat pengguna masih login.
  useEffect(() => { refresh(); }, [refresh]);
  const totalSorted = breakdownTotal(breakdown);

  if (!boot) return <Spinner full />;

  const locked = boot.tpa_status.is_tpa && !boot.tpa_status.inputs_enabled;

  if (locked) {
    return (
      <div className="page-stack">
        <PageHeader title={config.title} subtitle={config.subtitle} backTo="/" />
        <div className="locked-panel">
          <span className="locked-icon"><Icon name="lock-closed" size={30} /></span>
          <h2>Input sedang terkunci</h2>
          <p>{boot.tpa_status.message || 'Perbarui data Pemanfaatan Gas Metan bulan ini untuk membuka input.'}</p>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/tpa')}>
            <Icon name="server-outline" size={18} />
            Buka Data TPA
          </button>
        </div>
      </div>
    );
  }

  const vehicleItems: PickerItem[] = boot.vehicles.map((vehicle) => ({
    id: vehicle.id,
    label: vehicle.license_number,
    sublabel: [vehicle.type, vehicle.capacity].filter(Boolean).join(' · '),
    icon: 'car-outline',
  }));
  const facilityOrder: Record<string, number> = {
    tpa: 0,
    tps3r: 1,
    banksampahinduk: 2,
    banksampahunit: 3,
    rumahkompos: 4,
    kompos: 4,
    sumber_energi: 5,
    kawasanberpengelola: 6,
    sektorinformal: 7,
    lainnya: 8,
  };
  const facilityGroupLabels: Record<string, string> = {
    tpa: 'TPA',
    tps3r: 'TPS3R',
    banksampahinduk: 'Bank Induk',
    banksampahunit: 'Bank Unit',
    rumahkompos: 'Kompos',
    kompos: 'Kompos',
    sumber_energi: 'Sumber Energi',
    kawasanberpengelola: 'Kawasan',
    sektorinformal: 'Sektor Informal',
    lainnya: 'Lainnya',
  };
  const facilityItems: PickerItem[] = [...boot.facilities]
    .sort((a, b) => {
      if (a.id === boot.facility.id && kind !== 'keluar') return -1;
      if (b.id === boot.facility.id && kind !== 'keluar') return 1;
      const order = (facilityOrder[a.type] ?? 99) - (facilityOrder[b.type] ?? 99);
      return order !== 0 ? order : a.name.localeCompare(b.name, 'id');
    })
    .map((facility) => {
      const isCurrent = facility.id === boot.facility.id;
      return {
        id: facility.id,
        label: facility.name,
        sublabel: [facility.type_label, facility.city].filter(Boolean).join(' · '),
        icon: 'business-outline',
        group: facility.type,
        disabled: false,
        badge: isCurrent ? 'Fasilitas saat ini' : undefined,
      };
    });
  const facilityGroups = Object.keys(facilityGroupLabels)
    .filter((type) => facilityItems.some((item) => item.group === type))
    .map((type) => ({ value: type, label: facilityGroupLabels[type] }));

  const selectedVehicle = boot.vehicles.find((vehicle) => vehicle.id === vehicleId);
  const selectedSource = boot.facilities.find((facility) => facility.id === sourceId);
  const selectedDest = boot.facilities.find((facility) => facility.id === destId);

  async function submit() {
    setError('');
    const numericAmount = Number(amount.replace(',', '.'));
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Masukkan jumlah sampah yang valid (lebih dari 0).');
      return;
    }
    if (kind === 'keluar' && !destId) {
      setError('Harap pilih tujuan fasilitas terlebih dahulu.');
      return;
    }
    if (showBreakdown && totalSorted <= 0) {
      setError('Isi minimal satu rincian hasil pemilahan, atau matikan opsi rincian.');
      return;
    }
    setSaving(true);
    try {
      await api.post('/api/entries', {
        kind,
        occurred_at: new Date(occurredAt).toISOString(),
        vehicle_id: isPemilahan ? null : vehicleId || null,
        source_facility_id: kind === 'masuk' ? sourceId || null : null,
        dest_facility_id: kind === 'keluar' ? destId || null : null,
        unit,
        amount: numericAmount,
        breakdown: showBreakdown
          ? Object.fromEntries(Object.entries(breakdown).map(([key, value]) => [key, Number(value) || 0]))
          : undefined,
        sorted_total: showBreakdown ? totalSorted : undefined,
        notes,
      });
      toast.showToast('Data berhasil disimpan.', 'success');
      navigate('/data');
    } catch (err: any) {
      setError(err?.message || 'Gagal menyimpan data.');
      toast.showToast(err?.message || 'Gagal menyimpan data.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="page-stack form-page">
      <PageHeader
        title={config.title}
        subtitle={config.subtitle}
        backTo="/"
        actions={<span className={`kind-pill kind-${kind}`}><Icon name={config.icon} size={14} />{KIND_META[kind].short}</span>}
      />

      <div className="form-layout">
        <div className="form-main">
          <FacilityHero compact facility={boot.facility} />

          <form className="form-card" onSubmit={(event) => { event.preventDefault(); submit(); }}>
            <header className="form-card-head">
              <span className={`form-card-icon tone-${config.tone}`}><Icon name={config.icon} size={20} /></span>
              <div>
                <h2>{config.hero}</h2>
                <p>Lengkapi detail di bawah, lalu simpan data.</p>
              </div>
            </header>

            {!isPemilahan && (
              <Field label="Kendaraan" icon="car-outline" optional>
                <SelectButton
                  value={selectedVehicle ? `${selectedVehicle.license_number} · ${selectedVehicle.type}` : null}
                  placeholder="Pilih kendaraan pengangkut"
                  icon="car-outline"
                  onClick={() => setPicker('vehicle')}
                />
              </Field>
            )}

            {needsFacility && (
              <Field
                label={kind === 'masuk' ? 'Sumber Fasilitas' : 'Tujuan Fasilitas'}
                icon={kind === 'masuk' ? 'git-branch-outline' : 'flag-outline'}
                required={kind === 'keluar'}
                optional={kind === 'masuk'}
              >
                <SelectButton
                  value={(kind === 'masuk' ? selectedSource?.name : selectedDest?.name) || null}
                  placeholder={kind === 'masuk' ? 'Pilih sumber sampah' : 'Pilih tujuan fasilitas'}
                  icon={kind === 'masuk' ? 'business-outline' : 'flag-outline'}
                  onClick={() => setPicker(kind === 'masuk' ? 'source' : 'dest')}
                />
              </Field>
            )}

            <div className="form-grid-2">
              <Field label="Waktu (Tanggal & Jam)" icon="calendar-outline" required htmlFor="occurred_at">
                <input
                  id="occurred_at"
                  type="datetime-local"
                  className="input"
                  value={occurredAt}
                  onChange={(event) => setOccurredAt(event.target.value)}
                  max={toLocalInput(new Date(Date.now() + 60 * 60 * 1000))}
                />
              </Field>
              <Field label="Unit Pengukuran" icon="resize-outline" required>
                <UnitPicker value={unit} onChange={setUnit} />
              </Field>
            </div>

            <Field
              label={config.amountLabel}
              icon={kind === 'pemilahan' ? 'stats-chart-outline' : 'trash-outline'}
              required
              hint={config.amountHint}
              htmlFor="amount"
            >
              <div className="amount-input">
                <input
                  id="amount"
                  inputMode="decimal"
                  placeholder="0,00"
                  value={amount}
                  onChange={(event) => {
                    const next = event.target.value;
                    if (/^\d*([.,]\d*)?$/.test(next)) setAmount(next);
                  }}
                />
                <span>{unitLabel(unit)}</span>
              </div>
            </Field>

            {!isPemilahan && (
              <BreakdownInput
                enabled={showBreakdown}
                onToggle={() => setShowBreakdown((prev) => !prev)}
                groups={groups}
                values={breakdown}
                unit={unit}
                onChange={(key, value) => setBreakdown((prev) => ({ ...prev, [key]: value }))}
              />
            )}

            <Field label="Catatan" icon="create-outline" optional htmlFor="notes">
              <textarea
                id="notes"
                className="textarea"
                rows={3}
                placeholder="Tambahkan keterangan bila diperlukan…"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={500}
              />
              <span className="char-count">{notes.length}/500</span>
            </Field>

            {error && (
              <div className="form-alert" role="alert">
                <Icon name="alert-circle" size={18} />
                <span>{error}</span>
              </div>
            )}

            <div className="form-actions">
              <button type="button" className="btn btn-ghost" onClick={() => navigate(-1)} disabled={saving}>
                <Icon name="close-outline" size={18} />
                Batal
              </button>
              <button type="submit" className="btn btn-primary btn-lg" disabled={saving}>
                {saving ? <span className="spinner spinner-sm" /> : <Icon name="checkmark-circle-outline" size={19} />}
                {saving ? 'Menyimpan…' : 'Simpan Data'}
              </button>
            </div>
          </form>
        </div>

        <aside className="form-aside">
          {live && (
            <div className="aside-card live-submit-card">
              <div className="aside-card-head">
                <span className="aside-icon green"><Icon name="globe-outline" size={18} /></span>
                <h3>Mode produksi</h3>
              </div>
              <p>Data akan dikirim ke <strong>SIKPSN produksi</strong> setelah tombol simpan ditekan. Pastikan jumlah dan fasilitas sudah benar.</p>
            </div>
          )}
          <div className="aside-card">
            <div className="aside-card-head">
              <span className="aside-icon"><Icon name="document-text-outline" size={18} /></span>
              <h3>Ringkasan input</h3>
            </div>
            <dl className="summary-list">
              <div><dt>Jenis</dt><dd>{KIND_META[kind].label}</dd></div>
              <div><dt>Tanggal</dt><dd>{occurredAt ? `${fmtDate(occurredAt)} · ${fmtTime(occurredAt)}` : '—'}</dd></div>
              <div><dt>{kind === 'masuk' ? 'Sumber' : kind === 'keluar' ? 'Tujuan' : 'Fasilitas'}</dt><dd>{kind === 'masuk' ? selectedSource?.name || '—' : kind === 'keluar' ? selectedDest?.name || '—' : boot.facility.name}</dd></div>
              <div><dt>Kendaraan</dt><dd>{selectedVehicle?.license_number || 'Tanpa kendaraan'}</dd></div>
              <div><dt>Jumlah</dt><dd className="summary-amount">{fmtNumber(Number(amount.replace(',', '.')) || 0)} {unitLabel(unit)}</dd></div>
              {showBreakdown && <div><dt>Hasil dipilah</dt><dd className="summary-amount green">{fmtNumber(totalSorted)} {unitLabel(unit)}</dd></div>}
            </dl>
          </div>

          <div className="aside-card aside-tips">
            <div className="aside-card-head">
              <span className="aside-icon amber"><Icon name="bulb-outline" size={18} /></span>
              <h3>Tips pengisian</h3>
            </div>
            <ul>
              {config.tips.map((tip) => <li key={tip}><Icon name="checkmark-circle" size={15} />{tip}</li>)}
            </ul>
          </div>
        </aside>
      </div>

      <div className="mobile-submit-bar">
        <button type="button" className="btn btn-ghost" onClick={() => navigate(-1)} disabled={saving}>Batal</button>
        <button type="button" className="btn btn-primary" onClick={submit} disabled={saving}>
          {saving ? <span className="spinner spinner-sm" /> : <Icon name="save-outline" size={18} />}
          {saving ? 'Menyimpan…' : 'Simpan'}
        </button>
      </div>

      <PickerModal
        open={picker === 'vehicle'}
        title="Pilih Kendaraan"
        subtitle="Kendaraan pengangkut yang digunakan."
        items={vehicleItems}
        selectedId={vehicleId}
        placeholder="Cari nomor kendaraan…"
        onClose={() => setPicker(null)}
        onSelect={(item) => { setVehicleId(item.id); setPicker(null); }}
      />
      <PickerModal
        open={picker === 'source'}
        title="Pilih Sumber Fasilitas"
        subtitle="Fasilitas asal sampah yang diterima."
        note={`Fasilitas pencatat saat ini: ${boot.facility.name}. Fasilitas ini tetap dapat dipilih bila sampah memang berasal dari fasilitas tersebut.`}
        items={facilityItems}
        groups={facilityGroups}
        selectedId={sourceId}
        placeholder="Cari nama fasilitas, mis. Bukit Batu…"
        onClose={() => setPicker(null)}
        onSelect={(item) => { setSourceId(item.id); setPicker(null); }}
      />
      <PickerModal
        open={picker === 'dest'}
        title="Pilih Tujuan Fasilitas"
        subtitle="Fasilitas tujuan pengiriman sampah."
        items={facilityItems}
        groups={facilityGroups}
        selectedId={destId}
        placeholder="Cari nama fasilitas, mis. Bukit Batu…"
        onClose={() => setPicker(null)}
        onSelect={(item) => { setDestId(item.id); setPicker(null); }}
      />
    </div>
  );
}
