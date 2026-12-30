import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { apiFetch, type AccountInfo } from '../api/client';

interface TeamMember {
  email: string;
  role: 'operator' | 'guide' | 'finance' | 'transferman';
  display_name: string;
  groups: number[];
}

interface InboxReport {
  id: string;
  group_id: number;
  group_code?: string;
  actor: string;
  email: string;
  kind: string;
  message: string;
  closed: number;
  created_at: string;
}

const ROLE_LABEL: Record<TeamMember['role'], string> = {
  operator: 'Operasyon',
  guide: 'Rehber',
  finance: 'Finans',
  transferman: 'Transferman',
};

export function TeamPage({ role }: { role: AccountInfo['role'] }) {
  const isOwner = role === 'owner';
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'inbox' | 'members'>(isOwner ? 'members' : 'inbox');
  const [formError, setFormError] = useState('');
  const [memberForm, setMemberForm] = useState({
    email: '',
    displayName: '',
    role: 'operator' as TeamMember['role'],
    groupsCsv: '',
  });

  const { data: teamData } = useQuery({
    queryKey: ['team'],
    queryFn: () => apiFetch<{ members: TeamMember[] }>('/api/team'),
    enabled: isOwner,
  });

  const { data: inboxData, isLoading: inboxLoading } = useQuery({
    queryKey: ['team-inbox'],
    queryFn: () => apiFetch<{ reports: InboxReport[] }>('/api/team/inbox'),
  });

  const saveMember = useMutation({
    mutationFn: () =>
      apiFetch('/api/team/members', {
        method: 'PUT',
        body: JSON.stringify({
          email: memberForm.email,
          displayName: memberForm.displayName,
          role: memberForm.role,
          groups:
            memberForm.role === 'guide'
              ? memberForm.groupsCsv
                  .split(',')
                  .map((s) => Number(s.trim()))
                  .filter((n) => Number.isSafeInteger(n) && n > 0)
              : [],
        }),
      }),
    onSuccess: () => {
      setFormError('');
      setMemberForm({ email: '', displayName: '', role: 'operator', groupsCsv: '' });
      queryClient.invalidateQueries({ queryKey: ['team'] });
    },
    onError: (err: Error) => setFormError(err.message),
  });

  const toggleReport = useMutation({
    mutationFn: ({ id, closed }: { id: string; closed: boolean }) =>
      apiFetch(`/api/team/inbox/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ closed }),
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['team-inbox'] }),
  });

  const members = teamData?.members || [];
  const reports = inboxData?.reports || [];
  const openReports = reports.filter((r) => !r.closed).length;
  const guideCount = members.filter((m) => m.role === 'guide').length;

  return (
    <section>
      <header className="page-header">
        <div>
          <h1>Ekip &amp; Saha Gelenleri</h1>
          <p>
            <span className="live-dot" aria-hidden="true" />
            Rol atamaları ve rehberlerden gelen canlı saha bildirimleri
          </p>
        </div>
      </header>

      <div className="kpi-grid">
        <div className="kpi-card featured">
          <div className="kpi-label">Açık Saha Bildirimi</div>
          <div className="kpi-value tabular">{openReports}</div>
          <div className="kpi-meta">İnceleme bekleyen kayıtlar</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Toplam Bildirim</div>
          <div className="kpi-value tabular">{reports.length}</div>
          <div className="kpi-meta">Açık ve kapatılan tümü</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Ekip Üyesi</div>
          <div className="kpi-value tabular">{members.length}</div>
          <div className="kpi-meta">Tanımlı kullanıcı sayısı</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Rehberler</div>
          <div className="kpi-value tabular">{guideCount}</div>
          <div className="kpi-meta">Saha cep erişimi olan</div>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          {isOwner && (
            <button
              className={`btn ${tab === 'members' ? 'btn-primary' : ''}`}
              type="button"
              onClick={() => setTab('members')}
            >
              Ekip Üyeleri ({members.length})
            </button>
          )}
          <button
            className={`btn ${tab === 'inbox' ? 'btn-primary' : ''}`}
            type="button"
            onClick={() => setTab('inbox')}
          >
            Saha Gelenleri ({reports.filter((r) => !r.closed).length} açık)
          </button>
        </div>

        {tab === 'members' && isOwner && (
          <div style={{ display: 'grid', gap: 16 }}>
            {formError && <div className="alert">{formError}</div>}
            <form
              className="form-grid"
              onSubmit={(e) => {
                e.preventDefault();
                saveMember.mutate();
              }}
            >
              <label className="field">
                E-posta *
                <input
                  className="input"
                  type="email"
                  required
                  value={memberForm.email}
                  onChange={(e) => setMemberForm({ ...memberForm, email: e.target.value })}
                />
              </label>
              <label className="field">
                Ad Soyad
                <input
                  className="input"
                  value={memberForm.displayName}
                  onChange={(e) => setMemberForm({ ...memberForm, displayName: e.target.value })}
                />
              </label>
              <label className="field">
                Rol
                <select
                  className="select"
                  value={memberForm.role}
                  onChange={(e) => setMemberForm({ ...memberForm, role: e.target.value as TeamMember['role'] })}
                >
                  <option value="operator">Operasyon</option>
                  <option value="guide">Rehber</option>
                  <option value="finance">Finans</option>
                  <option value="transferman">Transferman</option>
                </select>
              </label>
              {memberForm.role === 'guide' && (
                <label className="field">
                  Atanan Grup ID'leri (virgülle)
                  <input
                    className="input"
                    placeholder="12, 15, 24"
                    value={memberForm.groupsCsv}
                    onChange={(e) => setMemberForm({ ...memberForm, groupsCsv: e.target.value })}
                  />
                </label>
              )}
              <div className="field field-full" style={{ alignItems: 'flex-start' }}>
                <button className="btn btn-primary" type="submit" disabled={saveMember.isPending}>
                  {saveMember.isPending ? 'Kaydediliyor…' : 'Üye ekle / güncelle'}
                </button>
              </div>
            </form>

            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>E-posta</th>
                    <th>Ad</th>
                    <th>Rol</th>
                    <th>Atanan Gruplar</th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((m) => (
                    <tr key={m.email}>
                      <td>{m.email}</td>
                      <td>{m.display_name || '—'}</td>
                      <td>
                        <span className="badge">{ROLE_LABEL[m.role] || m.role}</span>
                      </td>
                      <td>{m.groups.length ? m.groups.join(', ') : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'inbox' && (
          <div className="table-wrap">
            {inboxLoading ? (
              <div className="empty">Saha bildirimleri yükleniyor…</div>
            ) : reports.length === 0 ? (
              <div className="empty">Henüz saha bildirimi yok.</div>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Zaman</th>
                    <th>Grup</th>
                    <th>Gönderen</th>
                    <th>Tür / Mesaj</th>
                    <th>Durum</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {reports.map((r) => (
                    <tr key={r.id}>
                      <td style={{ whiteSpace: 'nowrap', fontSize: 12 }}>
                        {r.created_at.replace('T', ' ').slice(0, 16)}
                      </td>
                      <td>{r.group_code || `#${r.group_id}`}</td>
                      <td>{r.actor}</td>
                      <td>
                        <span className="badge">{r.kind}</span> {r.message}
                      </td>
                      <td>
                        <span className={r.closed ? 'badge badge-ok' : 'badge badge-warn'}>
                          {r.closed ? 'Kapatıldı' : 'Açık'}
                        </span>
                      </td>
                      <td>
                        <button
                          className="btn"
                          type="button"
                          onClick={() => toggleReport.mutate({ id: r.id, closed: !r.closed })}
                        >
                          {r.closed ? 'Yeniden aç' : 'Kapat'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
