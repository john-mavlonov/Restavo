// Auth token is kept strictly in memory (never localStorage or sessionStorage)
let memoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export function reportClientError(payload: {
  level?: 'error' | 'warn' | 'info';
  source?: string;
  path?: string;
  message: string;
  stackTrace?: string;
  context?: Record<string, unknown>;
}) {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (memoryToken) headers['Authorization'] = `Bearer ${memoryToken}`;
    fetch('/api/public/client-error', {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    }).catch(() => {});
  } catch {
    // ignore logger failures
  }
}

export async function apiRequest<T = any>(
  url: string,
  options: {
    method?: string;
    body?: unknown;
    headers?: Record<string, string>;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (memoryToken) {
    headers['Authorization'] = `Bearer ${memoryToken}`;
  }
  const resp = await fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    throw new Error(data.error || `Ошибка запроса (${resp.status})`);
  }
  return data as T;
}

export function formatRub(amount: number): string {
  return `${Math.round(amount || 0).toLocaleString('ru-RU')} ₽`;
}

export function daysUntil(isoDate?: string | null): number {
  if (!isoDate) return 0;
  const diff = new Date(isoDate).getTime() - Date.now();
  return Math.ceil(diff / 86400_000);
}

export function formatRuDate(isoDate?: string | null): string {
  if (!isoDate) return '—';
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
