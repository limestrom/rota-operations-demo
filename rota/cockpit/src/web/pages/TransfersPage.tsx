import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { apiFetch, type GroupRow, type TransferRow } from '../api/client';
import { useToast } from '../components/Toast';
import { exportToExcelCsv } from '../lib/export';

const TRANSFER_LABEL: Record<TransferRow['status'], string> = {
  planned: 'Planlandı',
  confirmed: 'Teyitli',
  done: 'Tamamlandı',
  cancelled: 'İptal',
};

const TRANSFER_BADGE: Record<TransferRow['status'], string> = {
  planned: 'badge badge-warn',
  confirmed: 'badge badge-ok',
  done: 'badge badge-ok',
  cancelled: 'badge badge-alert',
};

function todayIstanbul(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function TransfersPage() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [date, setDate] = useState(todayIstanbul());
  const [nightOnly, setNightOnly] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    groupId: '',
    kind: 'arrival' as 'arrival' | 'departure',
    flightDate: todayIstanbul(),
    flightTime: '14:00',
    flightCode: '',
    offsetMin: '45',
    durationMin: '60',
    fromLocation: '',
    toLocation: '',
    vehicle: '',
    driver: '',
    status: 'planned' as TransferRow['status'],
  });

  const { data: groupsData } = useQuery({
    queryKey: ['groups', 'all'],
    queryFn: () => apiFetch<{ groups: GroupRow[] }>('/api/groups'),
  });

  const queryParams = new URLSearchParams();
  if (date) queryParams.set('date', date);
  if (nightOnly) queryParams.set('night', '1');

  const { data, isLoading, error } = useQuery({
    queryKey: ['transfers', date, nightOnly],
    queryFn: () => apiFetch<{ items: TransferRow[] }>(`/api/transfers?${queryParams.toString()}`),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/transfers', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          groupId: Number(form.groupId),
          offsetMin: Number(form.offsetMin),
          durationMin: Number(form.durationMin),
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['transfers'] });
      setModalOpen(false);
      setFormError('');
      showToast('Transfer eklendi.', 'ok');
    },
    onError: (err: Error) => {
      setFormError(err.message);
      showToast(err.message, 'error');
    },
  });

  const items = data?.items || [];
  const nightCount = items.filter((t) => t.isNight).length;
  const confirmedCount = items.filter((t) => t.status === 'confirmed' || t.status === 'done').length;
  const missingCount = items.filter((t) => t.status !== 'cancelled' && (!t.vehicle || !t.driver)).length;

  return (
    <section>
      <header className="page-header">
        <div>
          <h1>Transferler</h1>
          <p>
            <span className="live-dot" aria-hidden="true" />
            Gerçek alış gününe göre listeleme, gece yarısı (00:00–05:59) filtresi ve çakışma kontrolü
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            className="btn"
            type="button"
            disabled={items.length === 0}
            onClick={() => {
              exportToExcelCsv(
                `rota-transferler-${date || 'tumu'}`,
                ['Alış Tarihi', 'Alış Saati', 'Grup', 'Yön', 'Uçuş', 'Uçuş Tarihi', 'Uçuş Saati', 'Alış', 'Bırakış', 'Araç', 'Şoför', 'Durum'],
                items.map((t) => [
                  t.pickup_date,
                  t.pickup_time,
                  t.group_code || t.group_id,
                  t.kind === 'arrival' ? 'ARR' : 'DEP',
                  t.flight_code,
                  t.flight_date,
                  t.flight_time,
                  t.from_location,
                  t.to_location,
                  t.vehicle,
                  t.driver,
                  t.status,
                ]),
              );
              showToast('Transfer listesi Excel CSV olarak indirildi.', 'ok');
            }}
          >
            Dışa aktar
          </button>
          <button className="btn btn-primary" type="button" onClick={() => setModalOpen(true)}>
            + Yeni transfer
          </button>
        </div>
      </header>

      <div className="kpi-grid">
        <div className="kpi-card featured">
          <div className="kpi-label">Günlük Transfer</div>
          <div className="kpi-value tabular">{items.length}</div>
          <div className="kpi-meta">{date || 'Tüm günler'}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Gece (00:00–05:59)</div>
          <div className="kpi-value tabular">{nightCount}</div>
          <div className="kpi-meta">Gerçek alış günü gece dilimi</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Teyitli / Tamam</div>
          <div className="kpi-value tabular">{confirmedCount}</div>
          <div className="kpi-meta">Operasyona hazır</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Eksik Atama</div>
          <div className="kpi-value tabular">{missingCount}</div>
          <div className="kpi-meta">Araç veya şoför atanmamış</div>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
            Alış günü:
            <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <button
            className={`btn ${nightOnly ? 'btn-primary' : ''}`}
            type="button"
            onClick={() => setNightOnly((v) => !v)}
          >
            {nightOnly ? 'Gece 00:00–05:59 aktif' : 'Sadece gece (00:00–05:59)'}
          </button>
          <span style={{ color: 'var(--muted)', marginLeft: 'auto', fontSize: 12 }}>
            {items.length} transfer
          </span>
        </div>

        {error && <div className="alert">{(error as Error).message}</div>}

        <div className="table-wrap">
          {isLoading ? (
            <div className="empty">Transferler yükleniyor…</div>
          ) : items.length === 0 ? (
            <div className="empty">Seçili gün/filtre için transfer kaydı yok.</div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Alış zamanı</th>
                  <th>Grup</th>
                  <th>Yön / Uçuş</th>
                  <th>Güzergâh</th>
                  <th>Araç / Şoför</th>
                  <th>Durum</th>
                </tr>
              </thead>
              <tbody>
                {items.map((t) => {
                  const missing = [];
                  if (!t.vehicle) missing.push('Araç eksik');
                  if (!t.driver) missing.push('Şoför eksik');
                  return (
                    <tr key={t.id}>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <strong>{t.pickup_time}</strong>
                        <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                          {t.pickup_date} {t.isNight ? '· Gece' : ''}
                        </div>
                      </td>
                      <td>{t.group_code || `#${t.group_id}`}</td>
                      <td>
                        {t.kind === 'arrival' ? 'Varış' : 'Kalkış'} · <strong>{t.flight_code}</strong>
                        <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                          Uçuş: {t.flight_date} {t.flight_time}
                        </div>
                      </td>
                      <td>
                        {t.from_location} → {t.to_location}
                      </td>
                      <td>
                        <div>{t.vehicle || '—'} / {t.driver || '—'}</div>
                        {missing.length > 0 && (
                          <span className="badge badge-alert" style={{ marginTop: 4 }}>
                            {missing.join(' · ')}
                          </span>
                        )}
                      </td>
                      <td>
                        <span className={TRANSFER_BADGE[t.status]}>{TRANSFER_LABEL[t.status]}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {modalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Yeni transfer">
          <div className="modal">
            <h2>Yeni transfer ekle</h2>
            {formError && <div className="alert">{formError}</div>}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createMutation.mutate();
              }}
            >
              <div className="form-grid">
                <label className="field field-full">
                  Grup *
                  <select
                    className="select"
                    required
                    value={form.groupId}
                    onChange={(e) => setForm({ ...form, groupId: e.target.value })}
                  >
                    <option value="">Grup seçin</option>
                    {(groupsData?.groups || []).map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.code} ({g.arrival})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  Yön *
                  <select
                    className="select"
                    value={form.kind}
                    onChange={(e) => setForm({ ...form, kind: e.target.value as 'arrival' | 'departure' })}
                  >
                    <option value="arrival">Varış</option>
                    <option value="departure">Kalkış</option>
                  </select>
                </label>
                <label className="field">
                  Uçuş kodu *
                  <input
                    className="input"
                    required
                    value={form.flightCode}
                    onChange={(e) => setForm({ ...form, flightCode: e.target.value })}
                  />
                </label>
                <label className="field">
                  Uçuş tarihi *
                  <input
                    className="input"
                    type="date"
                    required
                    value={form.flightDate}
                    onChange={(e) => setForm({ ...form, flightDate: e.target.value })}
                  />
                </label>
                <label className="field">
                  Uçuş saati *
                  <input
                    className="input"
                    type="time"
                    required
                    value={form.flightTime}
                    onChange={(e) => setForm({ ...form, flightTime: e.target.value })}
                  />
                </label>
                <label className="field">
                  Alış farkı (dk)
                  <input
                    className="input"
                    type="number"
                    min={0}
                    max={720}
                    value={form.offsetMin}
                    onChange={(e) => setForm({ ...form, offsetMin: e.target.value })}
                  />
                </label>
                <label className="field">
                  Ayrılan süre (dk)
                  <input
                    className="input"
                    type="number"
                    min={5}
                    max={720}
                    value={form.durationMin}
                    onChange={(e) => setForm({ ...form, durationMin: e.target.value })}
                  />
                </label>
                <label className="field">
                  Alış noktası *
                  <input
                    className="input"
                    required
                    value={form.fromLocation}
                    onChange={(e) => setForm({ ...form, fromLocation: e.target.value })}
                  />
                </label>
                <label className="field">
                  Bırakış noktası *
                  <input
                    className="input"
                    required
                    value={form.toLocation}
                    onChange={(e) => setForm({ ...form, toLocation: e.target.value })}
                  />
                </label>
                <label className="field">
                  Araç / plaka
                  <input
                    className="input"
                    value={form.vehicle}
                    onChange={(e) => setForm({ ...form, vehicle: e.target.value })}
                  />
                </label>
                <label className="field">
                  Şoför
                  <input
                    className="input"
                    value={form.driver}
                    onChange={(e) => setForm({ ...form, driver: e.target.value })}
                  />
                </label>
              </div>
              <div className="modal-actions">
                <button className="btn" type="button" onClick={() => setModalOpen(false)}>
                  Vazgeç
                </button>
                <button className="btn btn-primary" type="submit" disabled={createMutation.isPending}>
                  {createMutation.isPending ? 'Kaydediliyor…' : 'Kaydet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
