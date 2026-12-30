import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { apiFetch, type GroupRow } from '../api/client';

interface CurrencyTotal {
  currency: string;
  digits: number;
  plannedIncome: number;
  plannedExpense: number;
  plannedStaff: number;
  actualIncome: number;
  actualExpense: number;
  actualStaff: number;
  collected: number;
  paid: number;
  staffPaid: number;
  receivable: number;
  payable: number;
  staffDue: number;
  net: number;
}

interface FinanceEntry {
  id: string;
  stage: 'planned' | 'actual';
  kind: 'income' | 'expense' | 'staff';
  category: string;
  item: string;
  entry_date: string;
  source: string;
  currency: string;
  minor: number;
  digits: number;
  voided_at: string | null;
  voided_reason: string | null;
}

function formatMoney(minor: number, currency: string, digits = 2): string {
  const value = minor / Math.pow(10, digits);
  return `${value.toLocaleString('tr-TR', { minimumFractionDigits: digits, maximumFractionDigits: digits })} ${currency}`;
}

export function FinancePage() {
  const queryClient = useQueryClient();
  const [groupId, setGroupId] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    stage: 'planned' as 'planned' | 'actual',
    kind: 'expense' as 'income' | 'expense' | 'staff',
    category: 'general',
    item: '',
    entryDate: new Date().toISOString().slice(0, 10),
    currency: 'EUR',
    amount: '',
    source: '',
  });

  const { data: groupsData } = useQuery({
    queryKey: ['groups', 'all'],
    queryFn: () => apiFetch<{ groups: GroupRow[] }>('/api/groups'),
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ['finance', groupId],
    queryFn: () =>
      apiFetch<{ entries: FinanceEntry[]; totals: CurrencyTotal[] }>(`/api/finance/groups/${groupId}`),
    enabled: Boolean(groupId),
  });

  const addEntry = useMutation({
    mutationFn: () => {
      const amountNum = Number(form.amount.replace(',', '.'));
      const minor = Math.round(amountNum * 100);
      return apiFetch('/api/finance/entries', {
        method: 'POST',
        body: JSON.stringify({
          groupId: Number(groupId),
          stage: form.stage,
          kind: form.kind,
          category: form.kind === 'staff' ? 'general' : form.category,
          item: form.item,
          entryDate: form.entryDate,
          currency: form.currency,
          minor,
          digits: 2,
          source: form.source,
        }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['finance', groupId] });
      setModalOpen(false);
      setFormError('');
      setForm({ ...form, item: '', amount: '', source: '' });
    },
    onError: (err: Error) => setFormError(err.message),
  });

  const entries = data?.entries || [];
  const totals = data?.totals || [];

  return (
    <section>
      <header className="page-header">
        <div>
          <h1>Grup Finansı</h1>
          <p>
            <span className="live-dot" aria-hidden="true" />
            Para birimi bazlı (kur çevirisiz) plan / gerçekleşen gelir, gider ve hakediş takibi
          </p>
        </div>
        <button className="btn btn-primary" type="button" disabled={!groupId} onClick={() => setModalOpen(true)}>
          + Yeni kalem
        </button>
      </header>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <select className="select" value={groupId} onChange={(e) => setGroupId(e.target.value)} style={{ minWidth: 280 }}>
            <option value="">Grup seçin…</option>
            {(groupsData?.groups || []).map((g) => (
              <option key={g.id} value={g.id}>
                {g.code} ({g.arrival})
              </option>
            ))}
          </select>
        </div>
      </div>

      {groupId && totals.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12, marginBottom: 16 }}>
          {totals.map((t, idx) => (
            <div className={`kpi-card ${idx === 0 ? 'featured' : ''}`} key={t.currency}>
              <div className="kpi-label">{t.currency} ÖZET</div>
              <div className="kpi-value tabular">{formatMoney(t.net, t.currency, t.digits)}</div>
              <div className="kpi-meta">
                Gelir: {formatMoney(t.actualIncome, t.currency, t.digits)} · Gider:{' '}
                {formatMoney(t.actualExpense + t.actualStaff, t.currency, t.digits)}
              </div>
              <div className="kpi-meta" style={{ marginTop: 4 }}>
                Alacak: {formatMoney(t.receivable, t.currency, t.digits)} · Borç:{' '}
                {formatMoney(t.payable + t.staffDue, t.currency, t.digits)}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="card">
        {error && <div className="alert">{(error as Error).message}</div>}
        {!groupId ? (
          <div className="empty">Finans kayıtlarını görmek için yukarıdan bir grup seçin.</div>
        ) : isLoading ? (
          <div className="empty">Finans verileri yükleniyor…</div>
        ) : entries.length === 0 ? (
          <div className="empty">Bu grup için henüz finans kalemi yok.</div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Tarih</th>
                  <th>Aşama / Tür</th>
                  <th>Kategori</th>
                  <th>Açıklama</th>
                  <th>Tutar</th>
                  <th>Durum</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((e) => (
                  <tr key={e.id} style={e.voided_at ? { opacity: 0.55 } : undefined}>
                    <td style={{ whiteSpace: 'nowrap' }}>{e.entry_date}</td>
                    <td>
                      <span className="badge">{e.stage === 'planned' ? 'Plan' : 'Gerçek'}</span>{' '}
                      {e.kind === 'income' ? 'Gelir' : e.kind === 'staff' ? 'Hakediş' : 'Gider'}
                    </td>
                    <td>{e.category}</td>
                    <td>
                      <strong>{e.item}</strong>
                      {e.source && <div style={{ fontSize: 11, color: 'var(--muted)' }}>{e.source}</div>}
                    </td>
                    <td style={{ whiteSpace: 'nowrap', fontWeight: 700 }}>
                      {formatMoney(e.minor, e.currency, e.digits)}
                    </td>
                    <td>
                      {e.voided_at ? (
                        <span className="badge badge-alert">Geri alındı: {e.voided_reason}</span>
                      ) : (
                        <span className="badge badge-ok">Aktif</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Yeni finans kalemi">
          <div className="modal">
            <h2>Yeni finans kalemi</h2>
            {formError && <div className="alert">{formError}</div>}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addEntry.mutate();
              }}
            >
              <div className="form-grid">
                <label className="field">
                  Aşama
                  <select
                    className="select"
                    value={form.stage}
                    onChange={(e) => setForm({ ...form, stage: e.target.value as 'planned' | 'actual' })}
                  >
                    <option value="planned">Plan</option>
                    <option value="actual">Gerçekleşen kayıt</option>
                  </select>
                </label>
                <label className="field">
                  Tür
                  <select
                    className="select"
                    value={form.kind}
                    onChange={(e) => setForm({ ...form, kind: e.target.value as 'income' | 'expense' | 'staff' })}
                  >
                    <option value="income">Gelir</option>
                    <option value="expense">Gider</option>
                    <option value="staff">Personel hakedişi</option>
                  </select>
                </label>
                <label className="field">
                  Kategori
                  <select
                    className="select"
                    disabled={form.kind === 'staff'}
                    value={form.kind === 'staff' ? 'general' : form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  >
                    <option value="general">Genel</option>
                    <option value="citytax">City tax</option>
                    <option value="tips">Tips</option>
                    <option value="balloon">Balon</option>
                  </select>
                </label>
                <label className="field">
                  Tarih *
                  <input
                    className="input"
                    type="date"
                    required
                    value={form.entryDate}
                    onChange={(e) => setForm({ ...form, entryDate: e.target.value })}
                  />
                </label>
                <label className="field field-full">
                  Açıklama *
                  <input
                    className="input"
                    required
                    value={form.item}
                    onChange={(e) => setForm({ ...form, item: e.target.value })}
                  />
                </label>
                <label className="field">
                  Tutar *
                  <input
                    className="input"
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                  />
                </label>
                <label className="field">
                  Para birimi
                  <select
                    className="select"
                    value={form.currency}
                    onChange={(e) => setForm({ ...form, currency: e.target.value })}
                  >
                    <option value="EUR">EUR</option>
                    <option value="USD">USD</option>
                    <option value="TRY">TRY</option>
                    <option value="GBP">GBP</option>
                  </select>
                </label>
                <label className="field field-full">
                  Kaynak / Referans
                  <input
                    className="input"
                    value={form.source}
                    onChange={(e) => setForm({ ...form, source: e.target.value })}
                  />
                </label>
              </div>
              <div className="modal-actions">
                <button className="btn" type="button" onClick={() => setModalOpen(false)}>
                  Vazgeç
                </button>
                <button className="btn btn-primary" type="submit" disabled={addEntry.isPending}>
                  {addEntry.isPending ? 'Kaydediliyor…' : 'Kaydet'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
