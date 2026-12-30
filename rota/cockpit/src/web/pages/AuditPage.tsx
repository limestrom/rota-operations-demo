import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { apiFetch } from '../api/client';

interface AuditRow {
  id: string;
  entity_type: string;
  entity_id: string;
  action: string;
  changes_json: string | null;
  reason: string | null;
  actor_name: string;
  created_at: string;
}

export function AuditPage() {
  const [entityType, setEntityType] = useState('');

  const { data, isLoading, error } = useQuery({
    queryKey: ['audit', entityType],
    queryFn: () =>
      apiFetch<{ items: AuditRow[] }>(
        entityType ? `/api/audit?entityType=${encodeURIComponent(entityType)}&limit=150` : '/api/audit?limit=150',
      ),
  });

  const items = data?.items || [];
  const createCount = items.filter((r) => r.action === 'create').length;
  const updateCount = items.filter((r) => r.action === 'update').length;
  const voidArchiveCount = items.filter((r) => ['void', 'archive', 'delete'].includes(r.action)).length;

  return (
    <section>
      <header className="page-header">
        <div>
          <h1>Denetim Günlüğü</h1>
          <p>
            <span className="live-dot" aria-hidden="true" />
            Tüm modüllerdeki kritik değişikliklerin tek ortak ve salt okunur kaydı
          </p>
        </div>
      </header>

      <div className="kpi-grid">
        <div className="kpi-card featured">
          <div className="kpi-label">Toplam Kayıt</div>
          <div className="kpi-value tabular">{items.length}</div>
          <div className="kpi-meta">Son 150 işlem</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Yeni Kayıt</div>
          <div className="kpi-value tabular">{createCount}</div>
          <div className="kpi-meta">Oluşturma işlemleri</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Güncelleme</div>
          <div className="kpi-value tabular">{updateCount}</div>
          <div className="kpi-meta">Düzenlenen kayıtlar</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">İptal / Arşiv</div>
          <div className="kpi-value tabular">{voidArchiveCount}</div>
          <div className="kpi-meta">Geri alma veya arşivleme</div>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          <select className="select" value={entityType} onChange={(e) => setEntityType(e.target.value)}>
            <option value="">Tüm modüller</option>
            <option value="group">Gruplar</option>
            <option value="group_operations">Grup operasyon planı</option>
            <option value="transfer">Transferler</option>
            <option value="confirmation">Teyitler</option>
            <option value="delivery_check">Teslim kontrolleri</option>
            <option value="handover">Vardiya / Devir</option>
            <option value="finance_entry">Finans kalemleri</option>
            <option value="finance_settlement">Tahsilat / Ödeme</option>
            <option value="contract">Kontratlar</option>
            <option value="team_member">Ekip</option>
          </select>
          <span style={{ color: 'var(--muted)', marginLeft: 'auto', fontSize: 12 }}>
            {items.length} kayıt
          </span>
        </div>

        {error && <div className="alert">{(error as Error).message}</div>}

        <div className="table-wrap">
          {isLoading ? (
            <div className="empty">Kayıtlar yükleniyor…</div>
          ) : items.length === 0 ? (
            <div className="empty">Henüz denetim kaydı yok.</div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Zaman (UTC)</th>
                  <th>Kullanıcı</th>
                  <th>Modül / Kayıt</th>
                  <th>İşlem</th>
                  <th>Gerekçe / Değişiklik</th>
                </tr>
              </thead>
              <tbody>
                {items.map((row) => (
                  <tr key={row.id}>
                    <td style={{ whiteSpace: 'nowrap', fontSize: 12 }}>
                      {row.created_at.replace('T', ' ').slice(0, 19)}
                    </td>
                    <td>{row.actor_name}</td>
                    <td>
                      <span className="badge">{row.entity_type}</span>{' '}
                      <code style={{ fontSize: 12 }}>{row.entity_id}</code>
                    </td>
                    <td>{row.action}</td>
                    <td>
                      {row.reason && <div>{row.reason}</div>}
                      {row.changes_json && (
                        <code style={{ fontSize: 11, color: 'var(--muted)' }}>{row.changes_json}</code>
                      )}
                      {!row.reason && !row.changes_json && '—'}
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
