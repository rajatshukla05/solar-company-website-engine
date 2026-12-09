const configuredUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';
export const apiUrl = configuredUrl.replace(/\/$/, '').replace(/(?:\/api\/v1)?$/, '/api/v1');
export const apiOrigin = apiUrl.replace(/\/api\/v1$/, '');
export const brand = process.env.NEXT_PUBLIC_BRAND_NAME ?? 'Canopy Solar';
export const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

export function resolveMediaUrl(url?: string | null) {
  if (!url) return '';
  return url.startsWith('/api/') ? apiOrigin + url : url;
}

export class ApiError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

export async function publicApi<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(apiUrl + path, {
      cache: 'no-store',
      ...init,
      headers: { ...(init?.body ? { 'Content-Type': 'application/json' } : {}), ...init?.headers },
    });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw error;
    throw new ApiError('The solar service is currently unreachable. Please try again.', 0);
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new ApiError(result?.error?.message ?? 'The request could not be completed.', response.status);
  }
  return result.data as T;
}

export function post<T>(path: string, body: unknown, signal?: AbortSignal) {
  return publicApi<T>(path, { method: 'POST', body: JSON.stringify(body), signal });
}

export const formatRupees = (paise: number) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 0,
}).format(paise / 100);
