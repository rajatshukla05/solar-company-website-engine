# Specification — Canopy Solar

## Scope Implemented

- **Authoritative Shared Core (`@solar/core`)**:
  - Local tangent-plane metric projection for GeoJSON roof & obstacle polygons.
  - Geodesic area calculation, self-intersection & overlap rejection, clearance subtraction, and portrait/landscape/angle panel placement.
  - Integer-paise calculator with city tariff/generation lookup, slab-based cost & residential subsidy, 25-year degradation & tariff escalation, and simple payback.
- **Public Website & Roof Designer**:
  - `/` (Home), `/solar-calculator` (flagship satellite designer + bill-only fallback), `/about`, `/services/[slug]`, `/projects`, `/projects/[slug]`, `/how-it-works`, `/subsidy`, `/faqs` (with `FAQPage` JSON-LD), `/contact`, `/blog`, `/blog/[slug]`, `/privacy`, `/book/[leadId]` (signed-token slot booking).
  - `/robots.txt` and `/sitemap.xml` generated via Next.js App Router metadata routes.
- **Staff CRM & Admin**:
  - `/login`, `/admin` (KPIs & analytics), `/admin/leads` (Kanban & table, saved roof map, timeline, notes, reminders, quote PDF upload, CSV export), `/admin/content/[type]` (projects, posts, FAQs, testimonials), `/admin/settings` (versioned immutable rate updates), `/admin/calendar` (slot CRUD), `/admin/users` (staff management).
