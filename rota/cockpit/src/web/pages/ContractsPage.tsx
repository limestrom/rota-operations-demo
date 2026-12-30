import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { apiFetch } from '../api/client';

interface ContractRow {
  id: string;
  kind: 'restaurant' | 'hotel';
  name: string;
  city: string;
  menu_name: string;
  room_type: string;
  board: string;
  currency: string;
  price: number | null;
  single_rate: number | null;
  double_rate: number | null;
  triple_rate: number | null;
  valid_from: string | null;
  valid_to: string | null;
  status: string;
}

export function ContractsPage() {
  const queryClient = useQueryClient();
  const [kindFilter, setKindFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    kind: 'hotel' as 'hotel' | 'restaurant',
    name: '',
    city: '',
    menuName: '',
    roomType: '',
    board: 'BB',
    currency: 'EUR',
    price: '',
    doubleRate: '',
    validFrom: '',
    validTo: '',
  });

  const { data, isLoading, error } = useQuery({
    queryKey: ['contracts', kindFilter],
    queryFn: () =>
      apiFetch<{ items: ContractRow[] }>(
        kindFilter ? `/api/contracts?kind=${encodeURIComponent(kindFilter)}` : '/api/contracts',
      ),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/contracts', {
        method: 'POST',
        body: JSON.stringify({
          kind: form.kind,
          name: form.name,
          city: form.city,
          menuName: form.menuName,
          roomType: form.roomType,
          board: form.board,
          currency: form.currency,
          price: form.kind === 'restaurant' ? Number(form.price) : null,
          doubleRate: form.kind === 'hotel' && form.doubleRate ? Number(form.doubleRate) : null,
          validFrom: form.validFrom,
          validTo: form.validTo,
          status: 'Aktif',
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['contracts'] });
      setModalOpen(false);
      setFormError('');
      setForm({ ...form, name: '', city: '', menuName: '', roomType: '', price: '', doubleRate: '' });
    },
    onError: (err: Error) => setFormError(err.message),
  });

  const items = data?.items || [];
  const hotelCount = items.filter((c) => c.kind === 'hotel').length;
  const restaurantCount = items.filter((c) => c.kind === 'restaurant').length;
  const cityCount = new Set(items.map((c) => c.city.trim().toLocaleLowerCase('tr-TR')).filter(Boolean)).size;

  return (
    <section>
      <header className="page-header">
        <div>
          <h1>Kontratlar</h1>
          <p>
            <span className="live-dot" aria-hidden="true" />
            Otel ve restoran tedarikçi anlaşmaları
          </p>
        </div>
        <button className="btn btn-primary" type="button" onClick={() => setModalOpen(true)}>
          + Yeni kontrat
        </button>
      </header>

      <div className="kpi-grid">
        <div className="kpi-card featured">
          <div className="kpi-label">Aktif Kontrat</div>
          <div className="kpi-value tabular">{items.length}</div>
          <div className="kpi-meta">Arşivlenmemiş anlaşmalar</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Otel</div>
          <div className="kpi-value tabular">{hotelCount}</div>
          <div className="kpi-meta">Konaklama tedarikçileri</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Restoran</div>
          <div className="kpi-value tabular">{restaurantCount}</div>
          <div className="kpi-meta">Menü / yemek anlaşmaları</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Şehir</div>
          <div className="kpi-value tabular">{cityCount}</div>
          <div className="kpi-meta">Farklı lokasyon sayısı</div>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          <select className="select" value={kindFilter} onChange={(e) => setKindFilter(e.target.value)}>
            <option value="">Tüm türler</option>
            <option value="hotel">Otel</option>
            <option value="restaurant">Restoran</option>
          </select>
          <span style={{ color: 'var(--muted)', marginLeft: 'auto', fontSize: 12 }}>
            {items.length} aktif kontrat
          </span>
        </div>

        {error && <div className="alert">{(error as Error).message}</div>}

        <div className="table-wrap">
          {isLoading ? (
            <div className="empty">Kontratlar yükleniyor…</div>
          ) : items.length === 0 ? (
            <div className="empty">Henüz kontrat kaydı yok.</div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Tür</th>
                  <th>Tesis / Restoran</th>
                  <th>Şehir</th>
                  <th>Detay</th>
                  <th>Fiyat</th>
                  <th>Geçerlilik</th>
                  <th>Durum</th>
                </tr>
              </thead>
              <tbody>
                {items.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <span className="badge">{c.kind === 'hotel' ? 'Otel' : 'Restoran'}</span>
                    </td>
                    <td>
                      <strong>{c.name}</strong>
                    </td>
                    <td>{c.city}</td>
                    <td>{c.kind === 'hotel' ? `${c.room_type} · ${c.board}` : c.menu_name}</td>
                    <td style={{ whiteSpace: 'nowrap', fontWeight: 700 }}>
                      {c.kind === 'restaurant'
                        ? c.price != null
                          ? `${c.price} ${c.currency}`
                          : '—'
                        : c.double_rate != null
                          ? `DBL ${c.double_rate} ${c.currency}`
                          : c.currency}
                    </td>
                    <td style={{ whiteSpace: 'nowrap', fontSize: 12, color: 'var(--muted)' }}>
                      {c.valid_from || '—'} → {c.valid_to || '—'}
                    </td>
                    <td>
                      <span className="badge badge-ok">{c.status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {modalOpen && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Yeni kontrat">
          <div className="modal">
            <h2>Yeni kontrat ekle</h2>
            {formError && <div className="alert">{formError}</div>}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                createMutation.mutate();
              }}
            >
              <div className="form-grid">
                <label className="field">
                  Tür
                  <select
                    className="select"
                    value={form.kind}
                    onChange={(e) => setForm({ ...form, kind: e.target.value as 'hotel' | 'restaurant' })}
                  >
                    <option value="hotel">Otel</option>
                    <option value="restaurant">Restoran</option>
                  </select>
                </label>
                <label className="field">
                  Şehir *
                  <input
                    className="input"
                    required
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                  />
                </label>
                <label className="field field-full">
                  Tesis / Restoran adı *
                  <input
                    className="input"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </label>
                {form.kind === 'hotel' ? (
                  <>
                    <label className="field">
                      Oda tipi *
                      <input
                        className="input"
                        required
                        value={form.roomType}
                        onChange={(e) => setForm({ ...form, roomType: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      DBL Fiyat
                      <input
                        className="input"
                        type="number"
                        step="0.01"
                        value={form.doubleRate}
                        onChange={(e) => setForm({ ...form, doubleRate: e.target.value })}
                      />
                    </label>
                  </>
                ) : (
                  <>
                    <label className="field">
                      Menü adı *
                      <input
                        className="input"
                        required
                        value={form.menuName}
                        onChange={(e) => setForm({ ...form, menuName: e.target.value })}
                      />
                    </label>
                    <label className="field">
                      Kişi başı fiyat *
                      <input
                        className="input"
                        type="number"
                        step="0.01"
                        required
                        value={form.price}
                        onChange={(e) => setForm({ ...form, price: e.target.value })}
                      />
                    </label>
                  </>
                )}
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
                  </select>
                </label>
                <label className="field">
                  Pansiyon
                  <input
                    className="input"
                    value={form.board}
                    onChange={(e) => setForm({ ...form, board: e.target.value })}
                  />
                </label>
                <label className="field">
                  Geçerlilik başlangıç
                  <input
                    className="input"
                    type="date"
                    value={form.validFrom}
                    onChange={(e) => setForm({ ...form, validFrom: e.target.value })}
                  />
                </label>
                <label className="field">
                  Geçerlilik bitiş
                  <input
                    className="input"
                    type="date"
                    value={form.validTo}
                    onChange={(e) => setForm({ ...form, validTo: e.target.value })}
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
