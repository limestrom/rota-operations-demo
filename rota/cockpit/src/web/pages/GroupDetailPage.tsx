import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { apiFetch, type GroupRow } from '../api/client';

interface HotelItem {
  id?: string;
  hotel: string;
  city: string;
  supplier: string;
  board: string;
  checkIn: string;
  checkOut: string;
  pax: number;
  status: 'Taslak' | 'Onay bekliyor' | 'Onaylı' | 'İptal';
  confirmation: string;
  note: string;
}

interface FlightItem {
  id?: string;
  kind: 'Geliş' | 'Dönüş' | 'İç hat';
  date: string;
  time: string;
  flight: string;
  from: string;
  to: string;
  pax: number;
  greeter: string;
  note: string;
}

interface DayEventItem {
  id?: string;
  linkId: string;
  date: string;
  time: string;
  type: 'Tur' | 'Opsiyonel tur' | 'Restoran' | 'Müze' | 'Mağaza' | 'Transfer' | 'Diğer';
  meal: '' | 'Kahvaltı' | 'Öğle yemeği' | 'Akşam yemeği';
  title: string;
  location: string;
  note: string;
}

interface OptionalTourItem {
  id?: string;
  linkId: string;
  name: string;
  date: string;
  time: string;
  location: string;
  priceMinor: number;
  currency: string;
  note: string;
  purchasers: string[];
}

interface GroupDetailResponse {
  group: GroupRow;
  operationalPlan: {
    hotels: Array<Record<string, unknown>>;
    flights: Array<Record<string, unknown>>;
    days: Array<Record<string, unknown>>;
    optionalTours: Array<Record<string, unknown>>;
  };
}

function mapHotels(rows: Array<Record<string, unknown>>): HotelItem[] {
  return rows.map((r) => ({
    id: String(r.id || ''),
    hotel: String(r.hotel || ''),
    city: String(r.city || ''),
    supplier: String(r.supplier || ''),
    board: String(r.board || 'BB'),
    checkIn: String(r.check_in || ''),
    checkOut: String(r.check_out || ''),
    pax: Number(r.pax || 0),
    status: (r.status as HotelItem['status']) || 'Taslak',
    confirmation: String(r.confirmation || ''),
    note: String(r.note || ''),
  }));
}

function mapFlights(rows: Array<Record<string, unknown>>): FlightItem[] {
  return rows.map((r) => ({
    id: String(r.id || ''),
    kind: (r.kind as FlightItem['kind']) || 'Geliş',
    date: String(r.flight_date || ''),
    time: String(r.flight_time || ''),
    flight: String(r.flight_code || ''),
    from: String(r.origin || ''),
    to: String(r.destination || ''),
    pax: Number(r.pax || 0),
    greeter: String(r.greeter || ''),
    note: String(r.note || ''),
  }));
}

function mapDays(rows: Array<Record<string, unknown>>): DayEventItem[] {
  return rows.map((r) => ({
    id: String(r.id || ''),
    linkId: String(r.link_id || ''),
    date: String(r.event_date || ''),
    time: String(r.event_time || ''),
    type: (r.event_type as DayEventItem['type']) || 'Tur',
    meal: (r.meal as DayEventItem['meal']) || '',
    title: String(r.title || ''),
    location: String(r.location || ''),
    note: String(r.note || ''),
  }));
}

function mapOptionalTours(rows: Array<Record<string, unknown>>): OptionalTourItem[] {
  return rows.map((r) => {
    let purchasers: string[] = [];
    try {
      purchasers = JSON.parse(String(r.purchasers_json || '[]'));
    } catch {
      purchasers = [];
    }
    return {
      id: String(r.id || ''),
      linkId: String(r.link_id || ''),
      name: String(r.name || ''),
      date: String(r.tour_date || ''),
      time: String(r.tour_time || ''),
      location: String(r.location || ''),
      priceMinor: Number(r.price_minor || 0),
      currency: String(r.currency || 'USD'),
      note: String(r.note || ''),
      purchasers,
    };
  });
}

type PlanTab = 'hotels' | 'flights' | 'days' | 'optionalTours';

export function GroupDetailPage({ groupId, onBack }: { groupId: number; onBack: () => void }) {
  const queryClient = useQueryClient();
  const [planTab, setPlanTab] = useState<PlanTab>('hotels');
  const [hotels, setHotels] = useState<HotelItem[]>([]);
  const [flights, setFlights] = useState<FlightItem[]>([]);
  const [days, setDays] = useState<DayEventItem[]>([]);
  const [optionalTours, setOptionalTours] = useState<OptionalTourItem[]>([]);
  const [message, setMessage] = useState('');
  const [saveError, setSaveError] = useState('');

  const { data, isLoading, error } = useQuery({
    queryKey: ['group-detail', groupId],
    refetchOnWindowFocus:false,
    refetchOnReconnect:false,
    queryFn: () => apiFetch<GroupDetailResponse>(`/api/groups/${groupId}`),
  });

  useEffect(() => {
    if (!data) return;
    setHotels(mapHotels(data.operationalPlan.hotels));
    setFlights(mapFlights(data.operationalPlan.flights));
    setDays(mapDays(data.operationalPlan.days));
    setOptionalTours(mapOptionalTours(data.operationalPlan.optionalTours));
  }, [data]);

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ ok: boolean; version: string }>(`/api/groups/${groupId}/operations`, {
        method: 'PUT',
        body: JSON.stringify({
          version: data?.group.version || '',
          hotels,
          flights,
          days,
          optionalTours,
        }),
      }),
    onSuccess: () => {
      setSaveError('');
      setMessage('Operasyon planı kaydedildi.');
      queryClient.invalidateQueries({ queryKey: ['group-detail', groupId] });
      queryClient.invalidateQueries({ queryKey: ['groups'] });
    },
    onError: (err: Error) => {
      setMessage('');
      setSaveError(err.message);
    },
  });

  if (isLoading) {
    return (
      <div className="card">
        <div className="empty">Grup detayı yükleniyor…</div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="card">
        <div className="alert">{(error as Error)?.message || 'Grup bulunamadı.'}</div>
        <button className="btn" type="button" onClick={onBack}>
          ← Gruplara dön
        </button>
      </div>
    );
  }

  const g = data.group;

  return (
    <section>
      <div className="page-header"><a className="btn" href={'/gruplar/'+groupId}>Grup bilgilerini düzenle ve belgeleri aç</a></div>
      <header className="page-header">
        <div>
          <button className="btn" type="button" onClick={onBack} style={{ marginBottom: 10 }}>
            ← Gruplara dön
          </button>
          <h1>{g.code}</h1>
          <p>
            <span className="live-dot" aria-hidden="true" />
            {g.agency || 'Acente belirtilmemiş'} · {g.arrival} → {g.departure} · {g.pax} PAX · Rehber:{' '}
            {g.guides || '—'}
          </p>
        </div>
        <button className="btn btn-primary" type="button" disabled={saveMutation.isPending} onClick={() => saveMutation.mutate()}>
          {saveMutation.isPending ? 'Kaydediliyor…' : 'Planı kaydet'}
        </button>
      </header>

      {saveError && <div className="alert">{saveError}</div>}
      {message && (
        <div className="card" style={{ marginBottom: 14, background: 'var(--green-bg)', color: 'var(--green)', fontWeight: 600 }}>
          {message}
        </div>
      )}

      <div className="card">
        <div className="toolbar">
          <button className={`btn ${planTab === 'hotels' ? 'btn-primary' : ''}`} type="button" onClick={() => setPlanTab('hotels')}>
            Oteller ({hotels.length})
          </button>
          <button className={`btn ${planTab === 'flights' ? 'btn-primary' : ''}`} type="button" onClick={() => setPlanTab('flights')}>
            Uçuşlar ({flights.length})
          </button>
          <button className={`btn ${planTab === 'days' ? 'btn-primary' : ''}`} type="button" onClick={() => setPlanTab('days')}>
            Gün Programı ({days.length})
          </button>
          <button
            className={`btn ${planTab === 'optionalTours' ? 'btn-primary' : ''}`}
            type="button"
            onClick={() => setPlanTab('optionalTours')}
          >
            Opsiyonel Turlar ({optionalTours.length})
          </button>
        </div>

        {planTab === 'hotels' && (
          <div style={{ display: 'grid', gap: 12 }}>
            {hotels.map((h, i) => (
              <div key={h.id || i} className="card" style={{ padding: 14 }}>
                <div className="form-grid">
                  <label className="field">
                    Otel *
                    <input
                      className="input"
                      value={h.hotel}
                      onChange={(e) => setHotels(hotels.map((x, idx) => (idx === i ? { ...x, hotel: e.target.value } : x)))}
                    />
                  </label>
                  <label className="field">
                    Bölge / Şehir
                    <input
                      className="input"
                      value={h.city}
                      onChange={(e) => setHotels(hotels.map((x, idx) => (idx === i ? { ...x, city: e.target.value } : x)))}
                    />
                  </label>
                  <label className="field">
                    Giriş
                    <input
                      className="input"
                      type="date"
                      value={h.checkIn}
                      onChange={(e) => setHotels(hotels.map((x, idx) => (idx === i ? { ...x, checkIn: e.target.value } : x)))}
                    />
                  </label>
                  <label className="field">
                    Çıkış
                    <input
                      className="input"
                      type="date"
                      value={h.checkOut}
                      onChange={(e) => setHotels(hotels.map((x, idx) => (idx === i ? { ...x, checkOut: e.target.value } : x)))}
                    />
                  </label>
                  <label className="field">
                    Durum
                    <select
                      className="select"
                      value={h.status}
                      onChange={(e) =>
                        setHotels(hotels.map((x, idx) => (idx === i ? { ...x, status: e.target.value as HotelItem['status'] } : x)))
                      }
                    >
                      <option value="Taslak">Taslak</option>
                      <option value="Onay bekliyor">Onay bekliyor</option>
                      <option value="Onaylı">Onaylı</option>
                      <option value="İptal">İptal</option>
                    </select>
                  </label>
                  <label className="field">
                    Onay no
                    <input
                      className="input"
                      value={h.confirmation}
                      onChange={(e) => setHotels(hotels.map((x, idx) => (idx === i ? { ...x, confirmation: e.target.value } : x)))}
                    />
                  </label>
                </div>
                <div style={{ marginTop: 10, display: 'flex', justifyContent: 'flex-end' }}>
                  <button className="btn" type="button" onClick={() => setHotels(hotels.filter((_, idx) => idx !== i))}>
                    Sil
                  </button>
                </div>
              </div>
            ))}
            <button
              className="btn"
              type="button"
              onClick={() =>
                setHotels([
                  ...hotels,
                  {
                    hotel: '',
                    city: '',
                    supplier: '',
                    board: 'BB',
                    checkIn: g.arrival,
                    checkOut: g.departure,
                    pax: g.pax,
                    status: 'Taslak',
                    confirmation: '',
                    note: '',
                  },
                ])
              }
            >
              + Otel ekle
            </button>
          </div>
        )}

        {planTab === 'flights' && (
          <div style={{ display: 'grid', gap: 12 }}>
            {flights.map((f, i) => (
              <div key={f.id || i} className="card" style={{ padding: 14 }}>
                <div className="form-grid">
                  <label className="field">
                    Tür
                    <select
                      className="select"
                      value={f.kind}
                      onChange={(e) =>
                        setFlights(flights.map((x, idx) => (idx === i ? { ...x, kind: e.target.value as FlightItem['kind'] } : x)))
                      }
                    >
                      <option value="Geliş">Geliş</option>
                      <option value="Dönüş">Dönüş</option>
                      <option value="İç hat">İç hat</option>
                    </select>
                  </label>
                  <label className="field">
                    Uçuş kodu *
                    <input
                      className="input"
                      value={f.flight}
                      onChange={(e) => setFlights(flights.map((x, idx) => (idx === i ? { ...x, flight: e.target.value } : x)))}
                    />
                  </label>
                  <label className="field">
                    Tarih
                    <input
                      className="input"
                      type="date"
                      value={f.date}
                      onChange={(e) => setFlights(flights.map((x, idx) => (idx === i ? { ...x, date: e.target.value } : x)))}
                    />
                  </label>
                  <label className="field">
                    Saat
                    <input
                      className="input"
                      type="time"
                      value={f.time}
                      onChange={(e) => setFlights(flights.map((x, idx) => (idx === i ? { ...x, time: e.target.value } : x)))}
                    />
                  </label>
                  <label className="field">
                    Nereden
                    <input
                      className="input"
                      value={f.from}
                      onChange={(e) => setFlights(flights.map((x, idx) => (idx === i ? { ...x, from: e.target.value } : x)))}
                    />
                  </label>
                  <label className="field">
                    Nereye
                    <input
                      className="input"
                      value={f.to}
                      onChange={(e) => setFlights(flights.map((x, idx) => (idx === i ? { ...x, to: e.target.value } : x)))}
                    />
                  </label>
                </div>
                <div style={{ marginTop: 10, display: 'flex', justifyContent: 'flex-end' }}>
                  <button className="btn" type="button" onClick={() => setFlights(flights.filter((_, idx) => idx !== i))}>
                    Sil
                  </button>
                </div>
              </div>
            ))}
            <button
              className="btn"
              type="button"
              onClick={() =>
                setFlights([
                  ...flights,
                  { kind: 'Geliş', date: g.arrival, time: '', flight: '', from: '', to: '', pax: g.pax, greeter: '', note: '' },
                ])
              }
            >
              + Uçuş ekle
            </button>
          </div>
        )}

        {planTab === 'days' && (
          <div style={{ display: 'grid', gap: 12 }}>
            {days.map((d, i) => (
              <div key={d.id || i} className="card" style={{ padding: 14 }}>
                <div className="form-grid">
                  <label className="field">
                    Tarih *
                    <input
                      className="input"
                      type="date"
                      value={d.date}
                      onChange={(e) => setDays(days.map((x, idx) => (idx === i ? { ...x, date: e.target.value } : x)))}
                    />
                  </label>
                  <label className="field">
                    Tür
                    <select
                      className="select"
                      value={d.type}
                      onChange={(e) =>
                        setDays(days.map((x, idx) => (idx === i ? { ...x, type: e.target.value as DayEventItem['type'] } : x)))
                      }
                    >
                      <option value="Tur">Tur</option>
                      <option value="Restoran">Restoran</option>
                      <option value="Müze">Müze</option>
                      <option value="Mağaza">Mağaza</option>
                      <option value="Transfer">Transfer</option>
                      <option value="Opsiyonel tur">Opsiyonel tur</option>
                      <option value="Diğer">Diğer</option>
                    </select>
                  </label>
                  <label className="field field-full">
                    Başlık / Yer
                    <input
                      className="input"
                      value={d.title}
                      onChange={(e) => setDays(days.map((x, idx) => (idx === i ? { ...x, title: e.target.value } : x)))}
                    />
                  </label>
                </div>
                <div style={{ marginTop: 10, display: 'flex', justifyContent: 'flex-end' }}>
                  <button className="btn" type="button" onClick={() => setDays(days.filter((_, idx) => idx !== i))}>
                    Sil
                  </button>
                </div>
              </div>
            ))}
            <button
              className="btn"
              type="button"
              onClick={() =>
                setDays([...days, { linkId: '', date: g.arrival, time: '', type: 'Tur', meal: '', title: '', location: '', note: '' }])
              }
            >
              + Etkinlik ekle
            </button>
          </div>
        )}

        {planTab === 'optionalTours' && (
          <div style={{ display: 'grid', gap: 12 }}>
            {optionalTours.map((t, i) => (
              <div key={t.id || i} className="card" style={{ padding: 14 }}>
                <div className="form-grid">
                  <label className="field">
                    Tur adı *
                    <input
                      className="input"
                      value={t.name}
                      onChange={(e) =>
                        setOptionalTours(optionalTours.map((x, idx) => (idx === i ? { ...x, name: e.target.value } : x)))
                      }
                    />
                  </label>
                  <label className="field">
                    Tarih
                    <input
                      className="input"
                      type="date"
                      value={t.date}
                      onChange={(e) =>
                        setOptionalTours(optionalTours.map((x, idx) => (idx === i ? { ...x, date: e.target.value } : x)))
                      }
                    />
                  </label>
                </div>
                <div style={{ marginTop: 10, display: 'flex', justifyContent: 'flex-end' }}>
                  <button className="btn" type="button" onClick={() => setOptionalTours(optionalTours.filter((_, idx) => idx !== i))}>
                    Sil
                  </button>
                </div>
              </div>
            ))}
            <button
              className="btn"
              type="button"
              onClick={() =>
                setOptionalTours([
                  ...optionalTours,
                  { linkId: '', name: '', date: g.arrival, time: '', location: '', priceMinor: 0, currency: 'USD', note: '', purchasers: [] },
                ])
              }
            >
              + Opsiyonel tur ekle
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
