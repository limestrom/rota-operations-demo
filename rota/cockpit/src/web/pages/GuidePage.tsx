import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { apiFetch } from '../api/client';

interface GuideGroup {
  id: number;
  code: string;
  arrival: string;
  departure: string;
  paper: { text: string; updatedAt: string } | null;
}

interface GuideReport {
  id: string;
  group_id: number;
  kind: 'onroute' | 'done' | 'delay' | 'issue' | 'request';
  message: string;
  closed: number;
  created_at: string;
}

const KIND_LABEL: Record<GuideReport['kind'], string> = {
  onroute: 'Turda',
  done: 'Hizmet tamamlandı',
  delay: 'Gecikme',
  issue: 'Sorun',
  request: 'Açık talep',
};

export function GuidePage() {
  const queryClient = useQueryClient();
  const [selectedGroupId, setSelectedGroupId] = useState<number | null>(null);
  const [kind, setKind] = useState<GuideReport['kind']>('onroute');
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState('');

  const { data, isLoading, error } = useQuery({
    queryKey: ['guide'],
    queryFn: () => apiFetch<{ groups: GuideGroup[]; reports: GuideReport[] }>('/api/guide'),
  });

  const submitReport = useMutation({
    mutationFn: (groupId: number) =>
      apiFetch('/api/guide/reports', {
        method: 'POST',
        body: JSON.stringify({
          groupId,
          kind,
          message,
        }),
      }),
    onSuccess: () => {
      setMessage('');
      setFormError('');
      queryClient.invalidateQueries({ queryKey: ['guide'] });
    },
    onError: (err: Error) => setFormError(err.message),
  });

  const groups = data?.groups || [];
  const reports = data?.reports || [];
  const activeGroup = groups.find((g) => g.id === selectedGroupId) || groups[0] || null;

  return (
    <section>
      <header className="page-header">
        <div>
          <h1>Rehber Cep Dosyası</h1>
          <p>
            <span className="live-dot" aria-hidden="true" />
            Yalnızca size atanan gruplar ve yayımlanan cep notları görüntülenir
          </p>
        </div>
      </header>

      {error && <div className="alert">{(error as Error).message}</div>}

      {isLoading ? (
        <div className="card">
          <div className="empty">Gruplarınız yükleniyor…</div>
        </div>
      ) : groups.length === 0 ? (
        <div className="card">
          <div className="empty">Şu anda size atanmış aktif bir grup bulunmuyor.</div>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 16 }}>
          <div className="card">
            <div className="toolbar">
              {groups.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className={`btn ${activeGroup?.id === g.id ? 'btn-primary' : ''}`}
                  onClick={() => setSelectedGroupId(g.id)}
                >
                  {g.code}
                </button>
              ))}
            </div>
            {activeGroup && (
              <div>
                <h2 style={{ margin: '0 0 6px', fontSize: 18 }}>{activeGroup.code}</h2>
                <div style={{ color: 'var(--muted)', fontSize: 13, marginBottom: 14 }}>
                  {activeGroup.arrival} → {activeGroup.departure}
                </div>
                {activeGroup.paper ? (
                  <pre
                    style={{
                      whiteSpace: 'pre-wrap',
                      background: 'var(--soft)',
                      padding: 14,
                      borderRadius: 12,
                      margin: 0,
                      fontFamily: 'inherit',
                    }}
                  >
                    {activeGroup.paper.text}
                  </pre>
                ) : (
                  <div className="empty">Bu grup için henüz yayımlanmış cep notu yok.</div>
                )}
              </div>
            )}
          </div>

          {activeGroup && (
            <div className="card">
              <h2 style={{ margin: '0 0 12px', fontSize: 17 }}>Saha bildirimi gönder</h2>
              {formError && <div className="alert">{formError}</div>}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!activeGroup) return;
                  submitReport.mutate(activeGroup.id);
                }}
              >
                <div className="form-grid">
                  <label className="field">
                    Durum
                    <select className="select" value={kind} onChange={(e) => setKind(e.target.value as GuideReport['kind'])}>
                      <option value="onroute">Turda</option>
                      <option value="done">Hizmet tamamlandı</option>
                      <option value="delay">Gecikme</option>
                      <option value="issue">Sorun</option>
                      <option value="request">Açık talep</option>
                    </select>
                  </label>
                  <label className="field field-full">
                    Açıklama *
                    <textarea
                      className="input"
                      style={{ minHeight: 80, padding: 10 }}
                      required
                      maxLength={700}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Saha durumu veya talebinizi kısaca yazın…"
                    />
                  </label>
                </div>
                <div className="modal-actions">
                  <button className="btn btn-primary" type="submit" disabled={submitReport.isPending}>
                    {submitReport.isPending ? 'Gönderiliyor…' : 'Bildirim gönder'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {reports.length > 0 && (
            <div className="card">
              <h2 style={{ margin: '0 0 10px', fontSize: 17 }}>Son bildirimleriniz</h2>
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Tarih</th>
                      <th>Durum</th>
                      <th>Mesaj</th>
                      <th>Takip</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reports.map((r) => (
                      <tr key={r.id}>
                        <td style={{ whiteSpace: 'nowrap', fontSize: 12 }}>
                          {r.created_at.replace('T', ' ').slice(0, 16)}
                        </td>
                        <td>
                          <span className="badge">{KIND_LABEL[r.kind]}</span>
                        </td>
                        <td>{r.message}</td>
                        <td>
                          <span className={r.closed ? 'badge badge-ok' : 'badge badge-warn'}>
                            {r.closed ? 'Kapatıldı' : 'Açık'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
