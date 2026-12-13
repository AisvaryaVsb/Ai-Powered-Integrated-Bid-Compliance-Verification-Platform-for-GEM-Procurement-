export interface ApiError extends Error {
  status?: number;
  details?: unknown;
}

const TOKEN_KEY = 'gemverify_token';

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers = new Headers(options.headers || {});
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(path, { ...options, headers });
  if (!res.ok) {
    let errBody: { error?: string; details?: unknown } = {};
    try {
      errBody = await res.json();
    } catch {
      errBody = { error: res.statusText };
    }
    const err = new Error(errBody.error || `Request failed (${res.status})`) as ApiError;
    err.status = res.status;
    err.details = errBody.details;
    throw err;
  }
  return res.json() as Promise<T>;
}

export async function downloadWithAuth(path: string, filename: string): Promise<void> {
  const token = getStoredToken();
  const res = await fetch(path, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new Error('Failed to download file');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function fetchBlobUrlWithAuth(path: string): Promise<string> {
  const token = getStoredToken();
  const res = await fetch(path, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error('Unable to load document preview');
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatCrores(amount: number): string {
  return `₹${(amount / 10000000).toFixed(2)} Cr`;
}
