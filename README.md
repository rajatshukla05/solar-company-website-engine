# Canopy Solar — Rooftop Solar Website & Lead Engine

A modular monolith rooftop solar lead-generation platform built with **Next.js (App Router, TypeScript)**, **Express (TypeScript)**, **MongoDB/Mongoose**, and a shared pure geometry & calculator workspace (`@solar/core`).

## Workspace Structure

- `packages/solar-core` (`@solar/core`): Pure TypeScript solar calculator (integer paise, 25-year projections, configurable slabs & versioned settings) and local-metric roof geometry & obstacle-aware panel placement engine.
- `backend` (`@solar/api`): Express 5 REST API (`/api/v1`), JWT staff auth + session revocation, 7-day phone deduplication, transactional site-visit slot booking, PDFKit estimate report, Cloudinary quote upload adapter, Resend email adapter, and Mongoose models.
- `frontend` (`@solar/web`): Next.js 15 App Router public website, interactive Leaflet satellite roof designer (`/solar-calculator`), signed-token site-visit booking (`/book/[leadId]`), and role-scoped Admin/Sales CRM (`/admin/*`).
- `openapi.yaml`: OpenAPI 3.1 specification for `/health` and `/api/v1/*`.

## Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure environment variables**:
   - Copy `backend/.env.example` to `backend/.env` and set `MONGO_URI` (MongoDB replica set required for transactions, e.g., MongoDB Atlas or local `rs0`), `JWT_SECRET`, `REPORT_TOKEN_SECRET`, and `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`.
   - Copy `frontend/.env.example` to `frontend/.env.local`.
3. **Build shared core & seed database**:
   ```bash
   npm run build -w @solar/core
   npm run seed
   ```
4. **Run in development**:
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:3000`
   - Backend API: `http://localhost:4000` (Readiness: `GET /health`)

## Verification Commands

- `@solar/core` unit tests (15 tests): `npx tsx --test packages/solar-core/test/*.test.ts`
- `backend` unit tests (5 tests): `npx tsx --test backend/test/*.test.ts`
- TypeScript checks:
  - `npx tsc -p packages/solar-core/tsconfig.json`
  - `npx tsc -p backend/tsconfig.json --noEmit`
  - `npx tsc -p frontend/tsconfig.json --noEmit`
- Frontend lint & production build:
  - `npm run lint -w frontend`
  - `npm run build -w frontend`

## Feature Checklist

- **P0 Core**:
  - Satellite roof designer with address geocoding, multi-polygon roof & obstacle drawing, manual orientation, physically scaled panel rectangles, and bill-only fallback.
  - Server-authoritative calculator with integer paise, versioned immutable settings, 25-year savings & payback projections, and golden-case unit tests.
  - Lead capture with 7-day phone deduplication, round-robin sales assignment, signed booking & PDF report tokens, and transactional slot booking.
  - Role-scoped CRM (`/admin/leads`, Kanban + table, saved roof map viewer, stage state machine, quote PDF upload, notes/reminders, formula-safe CSV export, analytics).
  - Admin CMS (`/admin/content/[type]`), versioned settings editor (`/admin/settings`), slot calendar (`/admin/calendar`), and user management (`/admin/users`).
  - Public marketing, resource, and SEO routes (`/`, `/about`, `/services/[slug]`, `/projects`, `/projects/[slug]`, `/how-it-works`, `/subsidy`, `/faqs`, `/contact`, `/blog`, `/blog/[slug]`, `/privacy`, `/book/[leadId]`, `/robots.txt`, `/sitemap.xml`).

## Known Limitations

- MongoDB transactions require a replica set (`rs0` locally or MongoDB Atlas); standalone `mongod` without replica set is not supported for lead capture or slot booking.
- Local demo runs without `CAPTCHA_SECRET` or `RESEND_API_KEY` use development-only bypasses; production requires configuring those secrets.
- `api/src` is an empty leftover directory from initial scaffolding; the active API workspace is `backend/`.
