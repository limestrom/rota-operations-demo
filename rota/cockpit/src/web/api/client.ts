export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
  ) {
    super(message);
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const target = /^\/api\/groups(?:[/?]|$)/.test(path) ? path.replace('/api/groups','/api/rota-cockpit/groups') : path;
  const res = await fetch(target, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
    cache: 'no-store',
  });

  const payload = (await res.json().catch(() => null)) as { error?: string; code?: string } | null;
  if (!res.ok) {
    throw new ApiClientError(
      res.status,
      payload?.error || `İstek başarısız (${res.status}).`,
      payload?.code,
    );
  }
  return payload as T;
}

export interface AccountInfo {
  signedIn: boolean;
  displayName: string;
  email: string;
  role: 'owner' | 'operator' | 'guide' | 'finance' | 'transferman' | 'denied' | 'unconfigured';
}

export interface GroupRow {
  id: number;
  code: string;
  display_name: string;
  agency: string;
  status: 'Waiting' | 'In Progress' | 'Done' | 'Cancelled';
  arrival: string;
  departure: string;
  pax: number;
  responsible: string;
  guides: string;
  sheet_inactive?: boolean;
  version: string;
}

export interface TransferRow {
  id: string;
  group_id: number;
  group_code?: string;
  kind: 'arrival' | 'departure';
  flight_date: string;
  flight_time: string;
  flight_code: string;
  pickup_date: string;
  pickup_time: string;
  offset_min: number;
  duration_min: number;
  status: 'planned' | 'confirmed' | 'done' | 'cancelled';
  from_location: string;
  to_location: string;
  vehicle: string;
  driver: string;
  greeter: string;
  isNight?: boolean;
  version: number;
}
