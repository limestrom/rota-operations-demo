import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { apiFetch } from '../api/client';

interface ConfirmationRow {
  id: string;
  group_id: number;
  group_code?: string;
  agency?: string;
  service: string;
  status: 'sent' | 'pending' | 'confirmed';
  service_date: string;
  deadline: string | null;
  confirmed_at: string | null;
  owner: string;
  source: string;
  note: string;
}

const SERVICE_LABEL: Record<string, string> = {
  guide: 'Rehber',
  hotel: 'Otel',
  transfer: 'Transfer',
  museum: 'Müze',
  meal: 'Restoran',
  balloon: 'Balon',
  other: 'Diğer',
};

const STATE_LABEL: Record<ConfirmationRow['status'], string> = {
  sent: 'Talep iletildi',
  pending: 'Teyit bekleniyor',
  confirmed: 'Teyit alındı',
};

const STATE_BADGE: Record<ConfirmationRow['status'], string> = {
  sent: 'badge',
  pending: 'badge badge-warn',
  confirmed: 'badge badge-ok',
};

export function ConfirmationsPage() {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('');
  const [actionError, setActionError] = useState('');

  const { data, isLoading, error } = useQuery({
    queryKey: ['confirmations', statusFilter],
    queryFn: () =>
      apiFetch<{ items: ConfirmationRow[] }>(
        statusFilter ? `/api/confirmations?status=${encodeURIComponent(statusFilter)}` : '/api/confirmations',
      ),
  });

  const markConfirmed = useMutation({
    mutationFn: (row: ConfirmationRow) => {
      const nowLocal = new Date().toISOString().slice(0, 16);
      return apiFetch('/api/confirmations', {
        method: 'POST',
        body: JSON.stringify({
          id: row.id,
          groupId: row.group_id,
          service: row.service,
          status: 'confirmed',
          serviceDate: row.service_date,
          deadline: row.deadline || '',
          confirmedAt: nowLocal,
          owner: row.owner,
          source: row.source || 'Manuel operasyon onayı',
          note: row.note,
        }),
      });
    },
    onSuccess: () => {
      setActionError('');
      queryClient.invalidateQueries({ queryKey: ['confirmations'] });
    },
    onError: (err: Error) => setActionError(err.message),
  });

  const items = data?.items || [];
  const confirmedCount = items.filter((r) => r.status === 'confirmed').length;
  const pendingCount = items.filter((r) => r.status === 'pending').length;
  const sentCount = items.filter((r) => r.status === 'sent').length;

  return (
    <section>
      <header className="page-header">
        <div>
          <h1>Teyit &amp; Teslim</h1>
          <p>
            <span className="live-dot" aria-hidden="true" />
            Hizmet bazlı teyit durumları, son tarihler ve kaynak kayıtları
          </p>
        </div>
      </header>

      <div className="kpi-grid">
        <div className="kpi-card featured">
          <div className="kpi-label">Toplam Kayıt</div>
          <div className="kpi-value tabular">{items.length}</div>
          <div className="kpi-meta">Hizmet teyit takibi</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Teyit Alındı</div>
          <div className="kpi-value tabular">{confirmedCount}</div>
          <div className="kpi-meta">Kaynak ve tarih doğrulandı</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Teyit Bekliyor</div>
          <div className="kpi-value tabular">{pendingCount}</div>
          <div className="kpi-meta">Takip gerektiren kayıtlar</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Talep İletildi</div>
          <div className="kpi-value tabular">{sentCount}</div>
          <div className="kpi-meta">İlk yanıt bekleniyor</div>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          <select className="select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">Tüm durumlar</option>
            <option value="sent">Talep iletildi</option>
            <option value="pending">Teyit bekleniyor</option>
            <option value="confirmed">Teyit alındı</option>
          </select>
          <span style={{ color: 'var(--muted)', marginLeft: 'auto', fontSize: 12 }}>
            {items.length} kayıt
          </span>
        </div>

        {(error || actionError) && <div className="alert">{actionError || (error as Error).message}</div>}

        <div className="table-wrap">
          {isLoading ? (
            <div className="empty">Teyitler yükleniyor…</div>
          ) : items.length === 0 ? (
            <div className="empty">Kayıtlı teyit bulunamadı.</div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Hizmet günü</th>
                  <th>Grup</th>
                  <th>Hizmet</th>
                  <th>Sorumlu</th>
                  <th>Kaynak / Not</th>
                  <th>Durum</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {items.map((row) => (
                  <tr key={row.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <strong>{row.service_date}</strong>
                      {row.deadline && (
                        <div style={{ fontSize: 11, color: 'var(--muted)' }}>Son: {row.deadline}</div>
                      )}
                    </td>
                    <td>{row.group_code || `#${row.group_id}`}</td>
                    <td>{SERVICE_LABEL[row.service] || row.service}</td>
                    <td>{row.owner || '—'}</td>
                    <td>
                      <div>{row.source || '—'}</div>
                      {row.note && <div style={{ fontSize: 11, color: 'var(--muted)' }}>{row.note}</div>}
                    </td>
                    <td>
                      <span className={STATE_BADGE[row.status]}>{STATE_LABEL[row.status]}</span>
                    </td>
                    <td>
                      {row.status !== 'confirmed' && (
                        <button
                          className="btn"
                          type="button"
                          disabled={markConfirmed.isPending}
                          onClick={() => markConfirmed.mutate(row)}
                        >
                          Teyit et
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}
