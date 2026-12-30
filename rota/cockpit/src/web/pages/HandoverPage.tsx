import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { apiFetch } from '../api/client';

interface HandoverRow {
  id: string;
  type: 'task' | 'shift' | 'leave';
  status: 'open' | 'waiting' | 'done';
  day: string;
  start_at: string | null;
  due_at: string;
  title: string;
  owner: string;
  next_step: string;
  transfer_id: string | null;
}

const TYPE_LABEL: Record<HandoverRow['type'], string> = {
  task: 'Açık iş',
  shift: 'Vardiya',
  leave: 'İzin',
};

const STATE_LABEL: Record<HandoverRow['status'], string> = {
  open: 'Açık',
  waiting: 'Bekliyor',
  done: 'Tamamlandı',
};

function todayIstanbul(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function HandoverPage() {
  const queryClient = useQueryClient();
  const [day, setDay] = useState(todayIstanbul());
  const [modalOpen, setModalOpen] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    type: 'task' as HandoverRow['type'],
    title: '',
    owner: '',
    dueAt: `${todayIstanbul()}T18:00`,
    startAt: `${todayIstanbul()}T09:00`,
    nextStep: '',
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ['handover', day],
    queryFn: () => apiFetch<{ items: HandoverRow[] }>(`/api/handover?day=${encodeURIComponent(day)}`),
  });

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/handover', {
        method: 'POST',
        body: JSON.stringify({
          type: form.type,
          status: 'open',
          day,
          startAt: form.type === 'task' ? '' : form.startAt,
          dueAt: form.dueAt,
          title: form.title,
          owner: form.owner,
          nextStep: form.nextStep,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['handover'] });
      setModalOpen(false);
      setFormError('');
      setForm({ ...form, title: '', nextStep: '' });
    },
    onError: (err: Error) => setFormError(err.message),
  });

  const items = data?.items || [];
  const openTasks = items.filter((r) => r.type === 'task' && r.status !== 'done').length;
  const shiftLeave = items.filter((r) => r.type !== 'task').length;
  const doneCount = items.filter((r) => r.status === 'done').length;

  return (
    <section>
      <header className="page-header">
        <div>
          <h1>Vardiya &amp; Devir</h1>
          <p>
            <span className="live-dot" aria-hidden="true" />
            Günlük devredilen açık işler, vardiyalar ve izin kayıtları
          </p>
        </div>
        <button className="btn btn-primary" type="button" onClick={() => setModalOpen(true)}>
          + Yeni kayıt
        </button>
      </header>

      <div className="kpi-grid">
        <div className="kpi-card featured">
          <div className="kpi-label">Günlük Toplam</div>
          <div className="kpi-value tabular">{items.length}</div>
          <div className="kpi-meta">{day}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Açık İşler</div>
          <div className="kpi-value tabular">{openTasks}</div>
          <div className="kpi-meta">Sonraki adım bekleyen</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Vardiya / İzin</div>
          <div className="kpi-value tabular">{shiftLeave}</div>
          <div className="kpi-meta">Ekip planlaması</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Tamamlanan</div>
          <div className="kpi-value tabular">{doneCount}</div>
          <div className="kpi-meta">Kapatılan devirler</div>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
            Gün:
            <input className="input" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          </label>
          <span style={{ color: 'var(--muted)', marginLeft: 'auto', fontSize: 12 }}>
            {items.length} kayıt
          </span>
        </div>

        {error && <div className="alert">{(error as Error).message}</div>}

        <div className="table-wrap">
          {isLoading ? (
            <div className="empty">Devir listesi yükleniyor…</div>
          ) : items.length === 0 ? (
            <div className="empty">Seçili gün için açık devir veya vardiya kaydı yok.</div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Tür</th>
                  <th>Başlık</th>
                  <th>Sorumlu</th>
                  <th>Zaman / Bitiş</th>
                  <th>Sonraki adım</th>
                  <th>Durum</th>
                </tr>
              </thead>
              <tbody>
                {items.map((row) => (
                  <tr key={row.id}>
                    <td>
                      <span className="badge">{TYPE_LABEL[row.type]}</span>
                    </td>
                    <td>
                      <strong>{row.title}</strong>
                    </td>
                    <td>{row.owner}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>{row.due_at}</td>
                    <td>{row.next_step || '—'}</td>
                    <td>
                      <span className={row.status === 'done' ? 'badge badge-ok' : 'badge badge-warn'}>
                        {STATE_LABEL[row.status]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {modalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Yeni devir kaydı">
          <div className="modal">
            <h2>Yeni devir / vardiya kaydı</h2>
            {formError && <div className="alert">{formError}</div>}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveMutation.mutate();
              }}
            >
              <div className="form-grid">
                <label className="field">
                  Tür
                  <select
                    className="select"
                    value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value as HandoverRow['type'] })}
                  >
                    <option value="task">Açık iş</option>
                    <option value="shift">Vardiya</option>
                    <option value="leave">İzin</option>
                  </select>
                </label>
                <label className="field">
                  Sorumlu *
                  <input
                    className="input"
                    required
                    value={form.owner}
                    onChange={(e) => setForm({ ...form, owner: e.target.value })}
                  />
                </label>
                <label className="field field-full">
                  Başlık *
                  <input
                    className="input"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                  />
                </label>
                {form.type !== 'task' && (
                  <label className="field">
                    Başlangıç *
                    <input
                      className="input"
                      type="datetime-local"
                      required
                      value={form.startAt}
                      onChange={(e) => setForm({ ...form, startAt: e.target.value })}
                    />
                  </label>
                )}
                <label className="field">
                  {form.type === 'task' ? 'Son zaman *' : 'Bitiş *'}
                  <input
                    className="input"
                    type="datetime-local"
                    required
                    value={form.dueAt}
                    onChange={(e) => setForm({ ...form, dueAt: e.target.value })}
                  />
                </label>
                <label className="field field-full">
                  Sonraki adım {form.type === 'task' ? '*' : ''}
                  <input
                    className="input"
                    required={form.type === 'task'}
                    value={form.nextStep}
                    onChange={(e) => setForm({ ...form, nextStep: e.target.value })}
                  />
                </label>
              </div>
              <div className="modal-actions">
                <button className="btn" type="button" onClick={() => setModalOpen(false)}>
                  Vazgeç
                </button>
                <button className="btn btn-primary" type="submit" disabled={saveMutation.isPending}>
                  {saveMutation.isPending ? 'Kaydediliyor…' : 'Kaydet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
