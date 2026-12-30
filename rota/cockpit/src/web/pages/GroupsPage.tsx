import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { apiFetch, type GroupRow } from '../api/client';
import { useToast } from '../components/Toast';
import { exportToExcelCsv } from '../lib/export';

const STATUS_BADGE: Record<GroupRow['status'], string> = {
  Done: 'badge badge-ok',
  'In Progress': 'badge badge-warn',
  Waiting: 'badge',
  Cancelled: 'badge badge-alert',
};

const STATUS_LABEL: Record<GroupRow['status'], string> = {
  Done: 'Tamamlandı',
  'In Progress': 'Operasyonda',
  Waiting: 'Bekliyor',
  Cancelled: 'İptal',
};

export function GroupsPage({ onSelectGroup }: { onSelectGroup?: (id: number) => void }) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [month, setMonth] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    code: '',
    agency: '',
    arrival: '',
    departure: '',
    pax: '10',
    responsible: '',
    guides: '',
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ['groups', statusFilter],
    queryFn: () =>
      apiFetch<{ groups: GroupRow[]; revision: string }>(
        statusFilter ? `/api/groups?status=${encodeURIComponent(statusFilter)}` : '/api/groups',
      ),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/groups', {
        method: 'POST',
        body: JSON.stringify({
          revision: data?.revision,
          code: form.code,
          agency: form.agency,
          arrival: form.arrival,
          departure: form.departure,
          pax: Number(form.pax),
          responsible: form.responsible,
          guides: form.guides,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      setModalOpen(false);
      setFormError('');
      setForm({ code: '', agency: '', arrival: '', departure: '', pax: '10', responsible: '', guides: '' });
      showToast('Yeni grup eklendi.', 'ok');
    },
    onError: (err: Error) => {
      setFormError(err.message);
      showToast(err.message, 'error');
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('tr-TR');
    const list = (data?.groups || []).filter(g=>!month||g.arrival.startsWith(month));
    if (!q) return list;
    return list.filter((g) =>
      [g.code, g.agency, g.responsible, g.guides].some((v) => (v || '').toLocaleLowerCase('tr-TR').includes(q)),
    );
  }, [data?.groups, search, month]);

  const months = [...new Set((data?.groups || []).map(g=>g.arrival.slice(0,7)).filter(m=>/^\d{4}-\d{2}$/.test(m)))].sort();
  const allGroups = (data?.groups || []).filter(g=>!month||g.arrival.startsWith(month));
  const totalPax = allGroups.reduce((sum, g) => sum + (g.pax || 0), 0);
  const inProgressCount = allGroups.filter((g) => g.status === 'In Progress').length;
  const waitingCount = allGroups.filter((g) => g.status === 'Waiting').length;

  return (
    <section>
      <header className="page-header">
        <div>
          <h1>Gruplar</h1>
          <p>
            <span className="live-dot" aria-hidden="true" />
            Canlı grup listesi ve hızlı kayıt oluşturma
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <a className="btn" href="/gruplar?view=monthly">Aylık program</a>
          <a className="btn" href="/gruplar?view=manage">Arşiv ve toplu işlemler</a>
          <label className="btn">Ay <select aria-label="Geliş ayı" value={month} onChange={e=>setMonth(e.target.value)}>
            <option value="">Tüm aylar</option>{months.map(m=><option key={m} value={m}>{new Intl.DateTimeFormat('tr-TR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(m+'-01T00:00:00Z'))}</option>)}
          </select></label>
          <button
            className="btn"
            type="button"
            disabled={filtered.length === 0}
            onClick={() => {
              exportToExcelCsv(
                'rota-gruplar',
                ['Grup Kodu', 'Acente', 'Geliş', 'Dönüş', 'PAX', 'Rehber', 'Sorumlu', 'Durum'],
                filtered.map((g) => [g.code, g.agency, g.arrival, g.departure, g.pax, g.guides, g.responsible, g.status]),
              );
              showToast('Gruplar Excel CSV olarak indirildi.', 'ok');
            }}
          >
            Dışa aktar
          </button>
          <button className="btn btn-primary" type="button" onClick={() => setModalOpen(true)}>
            + Yeni grup
          </button>
        </div>
      </header>

      <div className="kpi-grid">
        <div className="kpi-card featured">
          <div className="kpi-label">Gruplar</div>
          <div className="kpi-value tabular">{allGroups.length}</div>
          <div className="kpi-meta">Seçili ay ve durum</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Toplam PAX</div>
          <div className="kpi-value tabular">{totalPax.toLocaleString('tr-TR')}</div>
          <div className="kpi-meta">Listelenen gruplar toplamı</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Operasyonda</div>
          <div className="kpi-value tabular">{inProgressCount}</div>
          <div className="kpi-meta">Sahada devam eden turlar</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Bekleyen</div>
          <div className="kpi-value tabular">{waitingCount}</div>
          <div className="kpi-meta">Hazırlık / onay aşamasında</div>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          <input
            className="input"
            type="search"
            placeholder="Kod, acente, sorumlu veya rehber ara…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ minWidth: 260 }}
          />
          <select className="select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">Tüm durumlar</option>
            <option value="Waiting">Bekliyor</option>
            <option value="In Progress">Operasyonda</option>
            <option value="Done">Tamamlandı</option>
            <option value="Cancelled">İptal</option>
          </select>
          <span style={{ color: 'var(--muted)', marginLeft: 'auto', fontSize: 12 }}>
            {filtered.length} grup
          </span>
        </div>

        {error && <div className="alert">{(error as Error).message}</div>}

        <div className="table-wrap">
          {isLoading ? (
            <div className="empty">Gruplar yükleniyor…</div>
          ) : filtered.length === 0 ? (
            <div className="empty">Kayıtlı grup bulunamadı.</div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Grup kodu</th>
                  <th>Acente</th>
                  <th>Geliş – Dönüş</th>
                  <th>PAX</th>
                  <th>Rehber</th>
                  <th>Sorumlu</th>
                  <th>Durum</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((g) => (
                  <tr
                    key={g.id}
                    onClick={() => onSelectGroup?.(g.id)}
                    style={onSelectGroup ? { cursor: 'pointer' } : undefined}
                  >
                    <td>
                      <button type="button" className="rota-group-link" onClick={event=>{event.stopPropagation();onSelectGroup?.(g.id);}}>{g.code}</button>{g.sheet_inactive && <small className="badge"> Kaynak dışında</small>}
                    </td>
                    <td>{g.agency || '—'}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      {g.arrival} → {g.departure}
                    </td>
                    <td>{g.pax}</td>
                    <td>{g.guides || '—'}</td>
                    <td>{g.responsible || '—'}</td>
                    <td>
                      <span className={STATUS_BADGE[g.status]}>{STATUS_LABEL[g.status]}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {modalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Yeni grup">
          <div className="modal">
            <h2>Yeni grup ekle</h2>
            {formError && <div className="alert">{formError}</div>}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createMutation.mutate();
              }}
            >
              <div className="form-grid">
                <label className="field field-full">
                  Grup kodu *
                  <input
                    className="input"
                    required
                    value={form.code}
                    onChange={(e) => setForm({ ...form, code: e.target.value })}
                  />
                </label>
                <label className="field field-full">
                  Acente
                  <input
                    className="input"
                    value={form.agency}
                    onChange={(e) => setForm({ ...form, agency: e.target.value })}
                  />
                </label>
                <label className="field">
                  Geliş tarihi *
                  <input
                    className="input"
                    type="date"
                    required
                    value={form.arrival}
                    onChange={(e) => setForm({ ...form, arrival: e.target.value })}
                  />
                </label>
                <label className="field">
                  Dönüş tarihi *
                  <input
                    className="input"
                    type="date"
                    required
                    value={form.departure}
                    onChange={(e) => setForm({ ...form, departure: e.target.value })}
                  />
                </label>
                <label className="field">
                  PAX *
                  <input
                    className="input"
                    type="number"
                    min={1}
                    max={9999}
                    required
                    value={form.pax}
                    onChange={(e) => setForm({ ...form, pax: e.target.value })}
                  />
                </label>
                <label className="field">
                  Sorumlu
                  <input
                    className="input"
                    value={form.responsible}
                    onChange={(e) => setForm({ ...form, responsible: e.target.value })}
                  />
                </label>
                <label className="field field-full">
                  Rehber
                  <input
                    className="input"
                    value={form.guides}
                    onChange={(e) => setForm({ ...form, guides: e.target.value })}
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
