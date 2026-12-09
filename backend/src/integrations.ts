import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { v2 as cloudinary } from 'cloudinary';
import { z } from 'zod';
import { env } from './config.js';
import { HttpError } from './http.js';

export async function verifyCaptcha(token?: string, ip?: string) {
  if (!env.captchaSecret && !env.production) return;
  if (!env.captchaSecret) throw new HttpError(503, 'CAPTCHA_UNAVAILABLE', 'The verification service is unavailable.');
  if (!token) throw new HttpError(400, 'CAPTCHA_REQUIRED', 'Complete the verification challenge and try again.');
  let verified: unknown;
  try {
    const form = new URLSearchParams({ secret: env.captchaSecret, response: token, idempotency_key: randomUUID() });
    if (ip) form.set('remoteip', ip);
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST', body: form, signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) throw new Error('Verification provider unavailable');
    verified = await response.json();
  } catch {
    throw new HttpError(503, 'CAPTCHA_UNAVAILABLE', 'The verification service is unavailable.');
  }
  if (!(verified && typeof verified === 'object' && 'success' in verified && verified.success === true)) {
    throw new HttpError(400, 'CAPTCHA_FAILED', 'Complete a new verification challenge and try again.');
  }
}

export async function sendNotification(to: string | undefined, subject: string, content: string, event: string) {
  if (!env.resendApiKey || !env.mailFrom || !to) return;
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: `Bearer ${env.resendApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.mailFrom, to: [to], subject, text: content }), signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) throw new Error('Delivery failed');
  } catch {
    console.error('Notification delivery failed', { event, retryable: true });
  }
}

if (env.cloudinaryUrl) {
  const credentials = new URL(env.cloudinaryUrl);
  if (credentials.protocol !== 'cloudinary:' || !credentials.hostname || !credentials.username || !credentials.password) {
    throw new Error('Invalid CLOUDINARY_URL.');
  }
  cloudinary.config({ cloud_name: credentials.hostname, api_key: decodeURIComponent(credentials.username), api_secret: decodeURIComponent(credentials.password), secure: true });
}

export async function uploadQuote(buffer: Buffer) {
  if (!env.cloudinaryUrl) throw new HttpError(503, 'UPLOAD_UNAVAILABLE', 'Quote storage is unavailable.');
  if (!buffer.subarray(0, 8).toString('ascii').startsWith('%PDF-')) {
    throw new HttpError(400, 'INVALID_UPLOAD', 'Upload a valid PDF file.');
  }
  try {
    return await new Promise<string>((resolve, reject) => {
      cloudinary.uploader.upload_stream({
        resource_type: 'raw', type: 'authenticated', public_id: `solar-quotes/${randomUUID()}.pdf`, overwrite: false,
      }, (error, response) => {
        if (error || !response) reject(new Error('Quote upload failed'));
        else resolve(response.public_id);
      }).end(buffer);
    });
  } catch {
    throw new HttpError(502, 'UPLOAD_FAILED', 'Quote storage did not accept the file.');
  }
}

export function quoteDownload(assetId: string) {
  return cloudinary.utils.private_download_url(assetId, '', { resource_type: 'raw', type: 'authenticated', expires_at: Math.floor(Date.now() / 1000) + 120 });
}

export async function discardQuote(assetId: string) {
  try {
    await cloudinary.uploader.destroy(assetId, { resource_type: 'raw', type: 'authenticated' });
  } catch {
    console.error('Quote asset cleanup failed', { retryable: true });
  }
}

export const uploadsDir = fileURLToPath(new URL('../uploads', import.meta.url));

function detectImageExt(buffer: Buffer): 'png' | 'jpg' | 'webp' | null {
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return 'png';
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp';
  return null;
}

export async function uploadPublicImage(buffer: Buffer): Promise<string> {
  const ext = detectImageExt(buffer);
  if (!ext) throw new HttpError(400, 'INVALID_UPLOAD', 'Upload a valid PNG, JPEG, or WebP image.');
  if (env.cloudinaryUrl) {
    try {
      return await new Promise<string>((resolve, reject) => {
        cloudinary.uploader.upload_stream({
          resource_type: 'image', public_id: `solar-cms/${randomUUID()}`, overwrite: false,
        }, (error, response) => {
          if (error || !response?.secure_url) reject(new Error('Image upload failed'));
          else resolve(response.secure_url);
        }).end(buffer);
      });
    } catch {
      throw new HttpError(502, 'UPLOAD_FAILED', 'Image storage did not accept the file.');
    }
  }
  await mkdir(uploadsDir, { recursive: true });
  const filename = `${randomUUID()}.${ext}`;
  await writeFile(new URL(filename, new URL('../uploads/', import.meta.url)), buffer);
  return `/api/v1/public/uploads/${filename}`;
}

const geocodeResult = z.object({ lat: z.number().finite().min(-90).max(90), lon: z.number().finite().min(-180).max(180), label: z.string().min(1).max(1000) });
type GeocodeResult = z.infer<typeof geocodeResult>;
const geocodeCache = new Map<string, { results: GeocodeResult[]; expiresAt: number }>();
let lastGeocodeAt = 0;

export async function geocode(query: string) {
  const key = query.toLowerCase();
  const now = Date.now();
  const cached = geocodeCache.get(key);
  if (cached && cached.expiresAt > now) return cached.results;
  if (now - lastGeocodeAt < 1_100) throw new HttpError(429, 'GEOCODER_BUSY', 'Wait a moment, then repeat your search.');
  lastGeocodeAt = now;
  const url = new URL(env.geocoderUrl);
  url.searchParams.set('q', query);
  url.searchParams.set('limit', '8');
  if (env.geocoderProvider !== 'photon') {
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('countrycodes', process.env.GEOCODER_COUNTRY_CODES || 'in');
  }
  let results: GeocodeResult[];
  try {
    const response = await fetch(url, { headers: { 'User-Agent': env.geocoderUserAgent, 'Accept-Language': 'en' }, signal: AbortSignal.timeout(7000) });
    if (!response.ok) throw new Error('Geocoder returned an error');
    const body = await response.json();
    const entries = (env.geocoderProvider === 'photon' ? body.features : body) as Record<string, unknown>[];
    if (!Array.isArray(entries)) throw new Error('Unexpected geocoder response');
    results = entries.slice(0, 8).flatMap((entry) => {
      let raw: unknown;
      if (env.geocoderProvider === 'photon') {
        const geometry = entry.geometry as { coordinates?: number[] } | undefined;
        const properties = entry.properties as Record<string, string> | undefined;
        const labels = ['name', 'street', 'locality', 'city', 'state', 'country'].flatMap((field) => properties?.[field] || []);
        raw = { lat: geometry?.coordinates?.[1], lon: geometry?.coordinates?.[0], label: [...new Set(labels)].join(', ') };
      } else {
        raw = { lat: Number(entry.lat), lon: Number(entry.lon), label: entry.display_name };
      }
      const parsed = geocodeResult.safeParse(raw);
      return parsed.success ? [parsed.data] : [];
    });
  } catch {
    throw new HttpError(502, 'GEOCODER_UNAVAILABLE', 'Address search is unavailable. Pan the map or use your bill to calculate an estimate.');
  }
  if (geocodeCache.size >= 500) geocodeCache.delete(geocodeCache.keys().next().value!);
  geocodeCache.set(key, { results, expiresAt: now + 24 * 60 * 60_000 });
  return results;
}
