import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../lib/api';
import type { GasMetan, Penutupan, TpaStatus, UjiLab, UploadedFile } from '../lib/types';
import { bytes, currentPeriod, fmtDate, fmtLongDate, fmtNumber, periodLabel, todayKey } from '../lib/format';
import { Icon } from '../components/Icon';
import { Modal } from '../components/Modal';
import { EmptyState, PageHeader, Spinner, Tabs } from '../components/ui';

type Tab = 'penutupan' | 'gas' | 'lab';

function FileChips({ files, onRemove }: { files: UploadedFile[]; onRemove?: (name: string) => void }) {
  if (!files.length) return null;
  return (
    <div className="file-chips">
      {files.map((file) => (
        <span key={file.name} className="file-chip">
          <Icon name={file.type === 'application/pdf' ? 'document-text-outline' : 'image-outline'} size={14} />
          <a href={file.url} target="_blank" rel="noreferrer">{file.original_name || file.name}</a>
          <small>{bytes(file.size)}</small>
          {onRemove && (
            <button type="button" onClick={() => onRemove(file.name)} aria-label="Hapus lampiran">
              <Icon name="close" size={13} />
            </button>
          )}
        </span>
      ))}
    </div>
  );
}

function NewFiles({
  files, setFiles, accept = '.pdf,image/png,image/jpeg,image/webp', multiple = true, hint,
}: {
  files: File[];
  setFiles: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  hint?: string;
}) {
  const [error, setError] = useState('');
  return (
    <div className="file-input-block">
      <label className="file-drop">
        <input
          type="file"
          accept={accept}
          multiple={multiple}
          onChange={(event) => {
            const selected = Array.from(event.target.files || []);
            setError('');
            const invalid = selected.find((file) => file.size > 1024 * 1024);
            if (invalid) {
              setError(`File "${invalid.name}" melebihi batas 1 MB.`);
              return;
            }
            setFiles(multiple ? [...files, ...selected] : selected.slice(0, 1));
            event.target.value = '';
          }}
        />
        <span className="file-drop-icon"><Icon name="cloud-upload-outline" size={24} /></span>
        <strong>Pilih file atau tarik ke sini</strong>
        <small>{hint || 'PDF, JPG, PNG, atau WEBP · maksimal 1 MB per file'}</small>
      </label>
      {files.length > 0 && (
        <ul className="selected-files">
          {files.map((file, index) => (
            <li key={`${file.name}-${index}`}>
              <Icon name="document-attach-outline" size={16} />
              <span>{file.name}</span>
              <small>{bytes(file.size)}</small>
              <button type="button" onClick={() => setFiles(files.filter((_, i) => i !== index))} aria-label="Batalkan file">
                <Icon name="close" size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}

function PenutupanModal({
  open, item, onClose, onSaved,
}: {
  open: boolean;
  item: Penutupan | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [tanggal, setTanggal] = useState(item?.tanggal || todayKey());
  const [luas, setLuas] = useState(item?.luas != null ? String(item.luas) : '');
  const [existing, setExisting] = useState<UploadedFile[]>(item?.files || []);
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setTanggal(item?.tanggal || todayKey());
    setLuas(item?.luas != null ? String(item.luas) : '');
    setExisting(item?.files || []);
    setFiles([]);
    setError('');
  }, [open, item]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    const form = new FormData();
    form.append('tanggal', tanggal);
    form.append('luas', luas);
    form.append('keep_files', JSON.stringify(existing.map((file) => file.name)));
    files.forEach((file) => form.append('files', file));
    setSaving(true);
    try {
      if (item) await api.put(`/api/tpa/penutupan/${item.id}`, form);
      else await api.post('/api/tpa/penutupan', form);
      toast.showToast('Data penutupan harian tersimpan.', 'success');
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Gagal menyimpan data penutupan.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={item ? 'Edit Penutupan Harian' : 'Tambah Penutupan Harian'}
      subtitle="Catat luas area penutupan dan lampirkan dokumentasi."
      footer={(
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>Batal</button>
          <button type="submit" form="penutupan-form" className="btn btn-primary" disabled={saving}>
            {saving ? <span className="spinner spinner-sm" /> : <Icon name="save-outline" size={18} />}
            {saving ? 'Menyimpan…' : 'Simpan'}
          </button>
        </>
      )}
    >
      <form id="penutupan-form" className="modal-form" onSubmit={submit}>
        <label className="field">
          <span className="field-label-row"><span className="field-label"><Icon name="calendar-outline" size={16} />Tanggal <b className="required">*</b></span></span>
          <input type="date" className="input" value={tanggal} max={todayKey()} onChange={(e) => setTanggal(e.target.value)} required />
        </label>
        <label className="field">
          <span className="field-label-row"><span className="field-label"><Icon name="resize-outline" size={16} />Luas Penutupan (m²)</span><span className="optional-badge">Opsional</span></span>
          <input
            className="input"
            inputMode="decimal"
            placeholder="Opsional, mis. 150,5"
            value={luas}
            onChange={(e) => { if (/^\d*([.,]\d*)?$/.test(e.target.value)) setLuas(e.target.value); }}
          />
        </label>
        <div className="field">
          <span className="field-label-row"><span className="field-label"><Icon name="attach-outline" size={16} />Lampiran ({existing.length + files.length}/10)</span></span>
          <p className="field-hint">Maks. 10 file foto/PDF, masing-masing ≤ 1 MB.</p>
          {existing.length > 0 && (
            <FileChips files={existing} onRemove={(name) => setExisting((prev) => prev.filter((file) => file.name !== name))} />
          )}
          <NewFiles files={files} setFiles={setFiles} hint="Foto penutupan atau PDF berita acara · maks. 10 file" />
        </div>
        {error && <div className="form-alert"><Icon name="alert-circle" size={18} /><span>{error}</span></div>}
      </form>
    </Modal>
  );
}

function GasMetanModal({
  open, item, onClose, onSaved,
}: {
  open: boolean;
  item: GasMetan | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const [period, setPeriod] = useState(item?.period || currentPeriod());
  const [utilized, setUtilized] = useState(item?.utilized ?? true);
  const [notes, setNotes] = useState(item?.notes || '');
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setPeriod(item?.period || currentPeriod());
    setUtilized(item?.utilized ?? true);
    setNotes(item?.notes || '');
    setFiles([]);
    setError('');
  }, [open, item]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    const form = new FormData();
    form.append('period', period);
    form.append('utilized', utilized ? '1' : '0');
    form.append('notes', notes);
    files.forEach((file) => form.append('files', file));
    setSaving(true);
    try {
      await api.post('/api/tpa/gas-metan', form);
      toast.showToast('Data pemanfaatan gas metan tersimpan.', 'success');
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Gagal menyimpan data gas metan.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Perbarui Gas Metan"
      subtitle="Data bulan berjalan akan membuka input sampah TPA."
      footer={(
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>Batal</button>
          <button type="submit" form="gas-form" className="btn btn-primary" disabled={saving}>
            {saving ? <span className="spinner spinner-sm" /> : <Icon name="save-outline" size={18} />}
            {saving ? 'Menyimpan…' : 'Simpan'}
          </button>
        </>
      )}
    >
      <form id="gas-form" className="modal-form" onSubmit={submit}>
        <label className="field">
          <span className="field-label-row"><span className="field-label"><Icon name="calendar-outline" size={16} />Periode <b className="required">*</b></span></span>
          <input type="month" className="input" value={period} max={currentPeriod()} onChange={(e) => setPeriod(e.target.value)} required />
        </label>
        <div className="field">
          <span className="field-label-row"><span className="field-label"><Icon name="flame-outline" size={16} />Pemanfaatan <b className="required">*</b></span></span>
          <div className="toggle-cards">
            <button type="button" className={`toggle-card ${utilized ? 'active' : ''}`} onClick={() => setUtilized(true)}>
              <span className="toggle-icon"><Icon name="checkmark-circle" size={18} /></span>
              <span><strong>Ya</strong><small>Gas metan dimanfaatkan</small></span>
            </button>
            <button type="button" className={`toggle-card ${!utilized ? 'active' : ''}`} onClick={() => setUtilized(false)}>
              <span className="toggle-icon"><Icon name="close-circle" size={18} /></span>
              <span><strong>Tidak</strong><small>Belum dimanfaatkan</small></span>
            </button>
          </div>
        </div>
        <label className="field">
          <span className="field-label-row"><span className="field-label"><Icon name="create-outline" size={16} />Keterangan</span><span className="optional-badge">Opsional</span></span>
          <textarea className="textarea" rows={3} placeholder="Opsional, mis. dimanfaatkan untuk listrik 5 kW" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </label>
        {item?.files?.length ? (
          <div className="field">
            <span className="field-label">Lampiran tersimpan</span>
            <FileChips files={item.files} />
          </div>
        ) : null}
        <div className="field">
          <span className="field-label-row"><span className="field-label"><Icon name="attach-outline" size={16} />Lampiran baru</span><span className="optional-badge">Opsional</span></span>
          <NewFiles files={files} setFiles={setFiles} hint="Dokumen pendukung pemanfaatan gas metan" />
        </div>
        {error && <div className="form-alert"><Icon name="alert-circle" size={18} /><span>{error}</span></div>}
      </form>
    </Modal>
  );
}

function UjiLabModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [tanggal, setTanggal] = useState(todayKey());
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setTanggal(todayKey());
    setFiles([]);
    setError('');
  }, [open]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    if (files.length !== 1) {
      setError('Lampirkan tepat 1 file PDF.');
      return;
    }
    const form = new FormData();
    form.append('tanggal', tanggal);
    form.append('file', files[0]);
    setSaving(true);
    try {
      await api.post('/api/tpa/uji-lab', form);
      toast.showToast('Data uji lab tersimpan.', 'success');
      onSaved();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Gagal menyimpan data uji lab.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Tambah Uji Lab Kualitas Air"
      subtitle="Lampirkan satu dokumen PDF hasil pengujian."
      footer={(
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>Batal</button>
          <button type="submit" form="lab-form" className="btn btn-primary" disabled={saving}>
            {saving ? <span className="spinner spinner-sm" /> : <Icon name="save-outline" size={18} />}
            {saving ? 'Menyimpan…' : 'Simpan'}
          </button>
        </>
      )}
    >
      <form id="lab-form" className="modal-form" onSubmit={submit}>
        <label className="field">
          <span className="field-label-row"><span className="field-label"><Icon name="calendar-outline" size={16} />Tanggal <b className="required">*</b></span></span>
          <input type="date" className="input" value={tanggal} max={todayKey()} onChange={(e) => setTanggal(e.target.value)} required />
        </label>
        <div className="field">
          <span className="field-label-row"><span className="field-label"><Icon name="document-text-outline" size={16} />Dokumen PDF <b className="required">*</b></span></span>
          <p className="field-hint">Tepat 1 file PDF, ukuran maksimal 1 MB.</p>
          <NewFiles files={files} setFiles={setFiles} accept=".pdf" multiple={false} hint="Satu file PDF hasil uji laboratorium" />
        </div>
        {error && <div className="form-alert"><Icon name="alert-circle" size={18} /><span>{error}</span></div>}
      </form>
    </Modal>
  );
}

export function DataTpaPage() {
  const { boot, refresh } = useAuth();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('penutupan');
  const [status, setStatus] = useState<TpaStatus | null>(null);
  const [penutupan, setPenutupan] = useState<Penutupan[]>([]);
  const [gas, setGas] = useState<GasMetan[]>([]);
  const [lab, setLab] = useState<UjiLab[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [modal, setModal] = useState<'penutupan' | 'gas' | 'lab' | null>(null);
  const [editingPenutupan, setEditingPenutupan] = useState<Penutupan | null>(null);
  const [editingGas, setEditingGas] = useState<GasMetan | null>(null);
  const [confirm, setConfirm] = useState<null | { type: Tab; id: string; label: string }>(null);
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [s, p, g, l] = await Promise.all([
        api.get<{ data: TpaStatus }>('/api/tpa/status'),
        api.get<{ data: Penutupan[] }>('/api/tpa/penutupan'),
        api.get<{ data: GasMetan[] }>('/api/tpa/gas-metan'),
        api.get<{ data: UjiLab[] }>('/api/tpa/uji-lab'),
      ]);
      setStatus(s.data);
      setPenutupan(p.data);
      setGas(g.data);
      setLab(l.data);
    } catch (err: any) {
      setError(err?.message || 'Gagal memuat data TPA.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (boot?.mode !== 'live') load(); }, [boot?.mode]);

  const currentGas = useMemo(() => gas.find((item) => item.period === currentPeriod()), [gas]);

  if (!boot) return <Spinner full />;

  if (boot.mode === 'live') {
    return (
      <div className="page-stack">
        <PageHeader title="Data TPA" subtitle="Modul khusus fasilitas TPA." backTo="/" />
        <div className="live-unsupported-panel">
          <span className="live-unsupported-icon"><Icon name="server-outline" size={28} /></span>
          <h2>Modul TPA produksi belum diaktifkan</h2>
          <p>
            Input Sampah Masuk, Pemilahan, dan Sampah Keluar sudah terhubung ke SIKPSN produksi.
            Untuk penutupan harian, gas metan, dan uji lab, gunakan aplikasi Android atau dashboard
            SIKPSN sampai modul ini diverifikasi.
          </p>
          <a className="btn btn-primary" href="/data"><Icon name="list-outline" size={18} /> Buka Data Input</a>
        </div>
      </div>
    );
  }

  if (boot.facility.type.toLowerCase() !== 'tpa') {
    return (
      <div className="page-stack">
        <PageHeader title="Data TPA" subtitle="Modul khusus fasilitas TPA." backTo="/" />
        <EmptyState
          icon="server-outline"
          title="Bukan fasilitas TPA"
          description="Modul penutupan harian, gas metan, dan uji lab hanya tersedia untuk fasilitas TPA."
        />
      </div>
    );
  }

  async function handleDelete() {
    if (!confirm) return;
    setDeleting(true);
    try {
      const endpoint = confirm.type === 'penutupan' ? 'penutupan' : confirm.type === 'gas' ? 'gas-metan' : 'uji-lab';
      await api.delete(`/api/tpa/${endpoint}/${confirm.id}`);
      toast.showToast('Data berhasil dihapus.', 'success');
      setConfirm(null);
      await load();
      if (confirm.type === 'gas') await refresh();
    } catch (err: any) {
      toast.showToast(err?.message || 'Gagal menghapus data.', 'error');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="page-stack">
      <PageHeader
        title="Data TPA"
        subtitle="Kelola penutupan harian, pemanfaatan gas metan, dan uji lab kualitas air."
        backTo="/"
      />

      <section className={`tpa-status-card ${status?.inputs_enabled ? 'open' : 'locked'}`}>
        <span className="tpa-status-icon">
          <Icon name={status?.inputs_enabled ? 'lock-open-outline' : 'lock-closed-outline'} size={22} />
        </span>
        <div className="tpa-status-copy">
          <strong>{status?.inputs_enabled ? 'Input TPA terbuka' : 'Input TPA terkunci'}</strong>
          <span>
            {status?.inputs_enabled
              ? `Data gas metan periode ${periodLabel(status.period)} sudah diperbarui.`
              : 'Perbarui data pemanfaatan gas metan bulan ini untuk membuka input.'}
          </span>
        </div>
        <button type="button" className="btn btn-soft" onClick={() => { setEditingGas(currentGas || null); setModal('gas'); }}>
          <Icon name={currentGas ? 'create-outline' : 'add'} size={17} />
          {currentGas ? 'Perbarui Gas Metan' : 'Isi Gas Metan'}
        </button>
      </section>

      <Tabs
        value={tab}
        onChange={(value) => setTab(value as Tab)}
        items={[
          { value: 'penutupan', label: 'Penutupan', icon: 'calendar-outline', count: penutupan.length },
          { value: 'gas', label: 'Gas Metan', icon: 'flame-outline', count: gas.length },
          { value: 'lab', label: 'Uji Lab', icon: 'flask-outline', count: lab.length },
        ]}
      />

      {loading ? (
        <Spinner label="Memuat data TPA…" />
      ) : error ? (
        <div className="error-panel">
          <Icon name="alert-circle-outline" size={24} />
          <div><strong>Gagal memuat data TPA</strong><p>{error}</p></div>
          <button type="button" className="btn btn-primary" onClick={load}>Coba lagi</button>
        </div>
      ) : (
        <>
          {tab === 'penutupan' && (
            <section className="tpa-tab-panel">
              <div className="section-head">
                <div><h2>Penutupan Harian</h2><p>Dokumentasi luas area dan lampiran penutupan.</p></div>
                <button type="button" className="btn btn-primary" onClick={() => { setEditingPenutupan(null); setModal('penutupan'); }}>
                  <Icon name="add" size={18} /> Tambah Penutupan
                </button>
              </div>
              {penutupan.length === 0 ? (
                <EmptyState icon="calendar-outline" title="Belum ada data penutupan" description="Tambahkan catatan penutupan harian pertama." />
              ) : (
                <div className="tpa-list">
                  {penutupan.map((item) => (
                    <article key={item.id} className="tpa-card">
                      <div className="tpa-date">
                        <strong>{String(new Date(`${item.tanggal}T00:00:00`).getDate()).padStart(2, '0')}</strong>
                        <span>{new Date(`${item.tanggal}T00:00:00`).toLocaleDateString('id-ID', { month: 'short' })}</span>
                      </div>
                      <div className="tpa-card-main">
                        <h3>{fmtLongDate(item.tanggal)}</h3>
                        <p><Icon name="resize-outline" size={14} />Luas penutupan: {item.luas != null ? `${fmtNumber(item.luas)} m²` : 'tidak dicatat'}</p>
                        <FileChips files={item.files} />
                      </div>
                      <div className="tpa-card-actions">
                        <button type="button" className="icon-button" onClick={() => { setEditingPenutupan(item); setModal('penutupan'); }} aria-label="Edit penutupan">
                          <Icon name="create-outline" size={19} />
                        </button>
                        <button type="button" className="icon-button danger" onClick={() => setConfirm({ type: 'penutupan', id: item.id, label: 'penutupan ini' })} aria-label="Hapus penutupan">
                          <Icon name="trash-outline" size={19} />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {tab === 'gas' && (
            <section className="tpa-tab-panel">
              <div className="section-head">
                <div><h2>Pemanfaatan Gas Metan</h2><p>Diperbarui setiap bulan untuk membuka input TPA.</p></div>
                <button type="button" className="btn btn-primary" onClick={() => { setEditingGas(null); setModal('gas'); }}>
                  <Icon name="add" size={18} /> Tambah Data
                </button>
              </div>
              {gas.length === 0 ? (
                <EmptyState icon="flame-outline" title="Belum ada data gas metan" description="Isi data bulan berjalan untuk membuka input." />
              ) : (
                <div className="tpa-list">
                  {gas.map((item) => (
                    <article key={item.id} className="tpa-card">
                      <div className="tpa-date period">
                        <strong>{new Date(`${item.period}-01T00:00:00`).toLocaleDateString('id-ID', { month: 'short' }).replace('.', '').toUpperCase()}</strong>
                        <span>{item.period.slice(0, 4)}</span>
                      </div>
                      <div className="tpa-card-main">
                        <div className="tpa-card-title-row">
                          <h3>{periodLabel(item.period)}</h3>
                          <span className={`badge ${item.utilized ? 'badge-green' : 'badge-gray'}`}>
                            <Icon name={item.utilized ? 'checkmark-circle' : 'close-circle'} size={12} />
                            {item.utilized ? 'Dimanfaatkan' : 'Tidak dimanfaatkan'}
                          </span>
                        </div>
                        <p className="tpa-note">{item.notes || 'Tidak ada keterangan.'}</p>
                        <FileChips files={item.files} />
                      </div>
                      <div className="tpa-card-actions">
                        <button type="button" className="icon-button" onClick={() => { setEditingGas(item); setModal('gas'); }} aria-label="Edit gas metan">
                          <Icon name="create-outline" size={19} />
                        </button>
                        <button type="button" className="icon-button danger" onClick={() => setConfirm({ type: 'gas', id: item.id, label: `gas metan ${periodLabel(item.period)}` })} aria-label="Hapus gas metan">
                          <Icon name="trash-outline" size={19} />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}

          {tab === 'lab' && (
            <section className="tpa-tab-panel">
              <div className="section-head">
                <div><h2>Uji Lab Kualitas Air</h2><p>Lampiran PDF hasil pengujian laboratorium.</p></div>
                <button type="button" className="btn btn-primary" onClick={() => setModal('lab')}>
                  <Icon name="add" size={18} /> Tambah Uji Lab
                </button>
              </div>
              {lab.length === 0 ? (
                <EmptyState icon="flask-outline" title="Belum ada data uji lab" description="Tambahkan hasil uji kualitas air pertama." />
              ) : (
                <div className="tpa-list">
                  {lab.map((item) => (
                    <article key={item.id} className="tpa-card">
                      <div className="tpa-date">
                        <strong>{String(new Date(`${item.tanggal}T00:00:00`).getDate()).padStart(2, '0')}</strong>
                        <span>{new Date(`${item.tanggal}T00:00:00`).toLocaleDateString('id-ID', { month: 'short' })}</span>
                      </div>
                      <div className="tpa-card-main">
                        <h3>Laporan Uji Lab</h3>
                        <p><Icon name="flask-outline" size={14} />{fmtDate(item.tanggal)}</p>
                        <FileChips files={item.files} />
                      </div>
                      <div className="tpa-card-actions">
                        <button type="button" className="icon-button danger" onClick={() => setConfirm({ type: 'lab', id: item.id, label: 'uji lab ini' })} aria-label="Hapus uji lab">
                          <Icon name="trash-outline" size={19} />
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}

      <PenutupanModal
        open={modal === 'penutupan'}
        item={editingPenutupan}
        onClose={() => setModal(null)}
        onSaved={load}
      />
      <GasMetanModal
        open={modal === 'gas'}
        item={editingGas}
        onClose={() => setModal(null)}
        onSaved={async () => { await load(); await refresh(); }}
      />
      <UjiLabModal open={modal === 'lab'} onClose={() => setModal(null)} onSaved={load} />

      <Modal
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        title="Hapus data"
        subtitle={`Yakin ingin menghapus ${confirm?.label || 'data ini'}? Tindakan ini tidak dapat dibatalkan.`}
        size="sm"
        footer={(
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setConfirm(null)} disabled={deleting}>Batal</button>
            <button type="button" className="btn btn-danger" onClick={handleDelete} disabled={deleting}>
              {deleting ? <span className="spinner spinner-sm" /> : <Icon name="trash-outline" size={18} />}
              {deleting ? 'Menghapus…' : 'Hapus'}
            </button>
          </>
        )}
      >
        <div className="confirm-body">
          <span className="confirm-icon"><Icon name="trash-outline" size={26} /></span>
          <p>Data yang dihapus akan hilang dari daftar dan tidak dapat dipulihkan dari antarmuka.</p>
        </div>
      </Modal>
    </div>
  );
}
