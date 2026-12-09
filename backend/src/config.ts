import { config as dotenv } from 'dotenv';
import { fileURLToPath } from 'node:url';

dotenv({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });
dotenv();

const production = process.env.NODE_ENV === 'production';
const jwtSecret = process.env.JWT_SECRET;
const reportSecret = process.env.REPORT_TOKEN_SECRET;

if (production && (!process.env.MONGO_URI || !process.env.CLIENT_URL || !jwtSecret || jwtSecret.length < 32 || !reportSecret || reportSecret.length < 32 || jwtSecret === reportSecret)) {
  throw new Error('Production requires MongoDB, a client origin and distinct secrets of at least 32 characters.');
}

export const env = {
  production,
  port: Number(process.env.PORT ?? 4000),
  mongoUri: process.env.MONGO_URI,
  clientOrigins: (process.env.CLIENT_URL ?? 'http://localhost:3000,http://127.0.0.1:3000').split(',').map((origin) => origin.trim()),
  jwtSecret: jwtSecret ?? 'local-development-auth-only-change-me',
  reportSecret: reportSecret ?? 'local-development-public-tokens-change-me',
  trustProxy: Number(process.env.TRUST_PROXY_HOPS ?? (production ? 1 : 0)),
  captchaSecret: process.env.CAPTCHA_SECRET,
  cloudinaryUrl: process.env.CLOUDINARY_URL,
  resendApiKey: process.env.RESEND_API_KEY,
  mailFrom: process.env.EMAIL_FROM,
  adminNotifyEmail: process.env.ADMIN_NOTIFY_EMAIL,
  geocoderUrl: process.env.GEOCODER_URL ?? 'https://nominatim.openstreetmap.org/search',
  geocoderUserAgent: process.env.GEOCODER_USER_AGENT || 'SolarRoofPlanner/0.1 (local development; explicit address search)',
  geocoderProvider: process.env.GEOCODER_PROVIDER ?? 'nominatim',
  brandName: process.env.BRAND_NAME ?? 'Canopy Solar',
};

if (!Number.isInteger(env.port) || env.port < 1 || env.port > 65535 || !Number.isInteger(env.trustProxy) || env.trustProxy < 0) {
  throw new Error('Invalid PORT or TRUST_PROXY_HOPS.');
}
