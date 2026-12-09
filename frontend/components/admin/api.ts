export type Role = 'ADMIN' | 'SALES';
export type Account = { id: string; name: string; email: string; role: Role };
export type Session = { token: string; user: Account };
export type Page<T> = { items: T[]; page: number; limit: number; total: number; totalPages: number };
export type AdminRecord = { _id: string; [key: string]: unknown };

const sessionKey = 'canopy-admin-session';
const configuredUrl = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000').replace(/\/$/, '');
export const apiBase = configuredUrl.endsWith('/api/v1') ? configuredUrl : configuredUrl + '/api/v1';
export const brand = process.env.NEXT_PUBLIC_BRAND_NAME || 'Canopy Solar';

export function getSession(): Session | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(sessionKey);
    return raw ? JSON.parse(raw) as Session : null;
  } catch {
    return null;
  }
}

export function setSession(session: Session | null) {
  if (session) window.sessionStorage.setItem(sessionKey, JSON.stringify(session));
  else window.sessionStorage.removeItem(sessionKey);
}

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export async function request<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', 'Bearer ' + token);
  const response = await fetch(apiBase + path, { ...init, headers, cache: 'no-store' });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    if (response.status === 401 && token) {
      setSession(null);
      window.location.assign('/login');
    }
    throw new ApiError(body?.error?.message || 'The request failed. Try again.', response.status);
  }
  const body = await response.json();
  return body.data as T;
}

export function change(method: string, value?: unknown): RequestInit {
  return { method, ...(value === undefined ? {} : { body: JSON.stringify(value) }) };
}

export function items<T>(result: Page<T> | T[]): T[] {
  return Array.isArray(result) ? result : result.items;
}

export function message(error: unknown): string {
  return error instanceof Error ? error.message : 'The request failed. Try again.';
}

export function rupees(paise: number) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(paise / 100);
}

export function dateTime(value: string | Date) {
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(value));
}

export function toIndiaInput(value?: string) {
  if (!value) return '';
  return new Date(Date.parse(value) + 330 * 60 * 1000).toISOString().slice(0, 16);
}

export function toUTC(value: string) {
  return new Date(value + ':00+05:30').toISOString();
}
