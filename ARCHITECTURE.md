# Architecture — Canopy Solar

## High-Level Design (HLD)

```mermaid
flowchart LR
  Visitor[Public Visitor / Browser] --> Web[Next.js App Router Frontend]
  Staff[Admin / Sales Staff] --> Web
  Web -->|SSR & Client Fetch| API[Express REST API /api/v1]
  Web -->|Tiles| Esri[Esri World Imagery]
  API --> Core["@solar/core (Pure Geometry & Calculator)"]
  API --> DB[(MongoDB Replica Set)]
  API --> Geo[Nominatim / Photon Geocoder]
  API --> Cloud[Cloudinary Quotes]
  API --> Mail[Resend Email]
```

## Module Boundaries

- `packages/solar-core`: Pure, deterministic TypeScript functions (`analyzeRoof`, `layoutRoof`, `calculateEstimate`, `settingsSchema`, `roofDesignSchema`). No database or HTTP dependencies.
- `backend/src`:
  - `auth.ts`: Staff login (`POST /auth/login`), Bearer JWT verification, `RevokedSession` logout, `adminOnly` guard, and purpose-scoped `publicToken`/`readPublicToken` (`booking` / `report`).
  - `estimate.ts` & `public.ts`: Public calculator, roof analyze/layout, geocoding proxy, PDFKit report generation, slots, and bookings.
  - `leads.ts` & `crm.ts`: Lead capture with 7-day `PhoneGuard` deduplication, round-robin assignment, CRM state machine, quote uploads, analytics, and formula-safe CSV export.
  - `booking.ts`: Transactional slot reservation (`booked < capacity`) and cancellation.
  - `content.ts` & `admin.ts`: Public/admin CMS (`Project`, `Post`, `Faq`, `Testimonial`), versioned `Settings`, `Slot`, and `User` management.

## Entity Relationship Diagram

```mermaid
erDiagram
  USER ||--o{ LEAD : "assignedTo"
  USER ||--o{ SLOT : "salesUserId"
  USER ||--o{ SETTINGS : "updatedBy"
  LEAD ||--o{ BOOKING : "leadId"
  SLOT ||--o{ BOOKING : "slotId"
  LEAD {
    ObjectId _id
    string normalizedPhone
    string stage
    array estimates
    array timeline
  }
  SETTINGS {
    number version UK
    object values
    ObjectId updatedBy
  }
  SLOT {
    date start
    date end
    number capacity
    number booked
  }
  BOOKING {
    ObjectId leadId
    ObjectId slotId
    string status
  }
```

## CRM Stage State Machine

```mermaid
stateDiagram-v2
  [*] --> NEW
  NEW --> CONTACTED : "callNote required"
  CONTACTED --> SITE_VISIT_SCHEDULED : "slotId required"
  SITE_VISIT_SCHEDULED --> QUOTED : "quote PDF + amountPaise"
  QUOTED --> WON : "finalSystemKw + wonValuePaise"
  NEW --> LOST : "lostReason"
  CONTACTED --> LOST : "lostReason"
  SITE_VISIT_SCHEDULED --> LOST : "lostReason"
  QUOTED --> LOST : "lostReason"
```

## Sequence Diagrams

### Calculate & Lead Capture

```mermaid
sequenceDiagram
  participant U as Visitor
  participant W as Next.js Designer
  participant A as Express API
  participant C as @solar/core
  participant M as MongoDB
  U->>W: Draw roof & enter bill
  W->>A: POST /public/roof/layout & /public/calculate
  A->>M: Load latest Settings version
  A->>C: Recompute geometry & estimate
  A-->>W: Layout GeoJSON + integer paise estimate
  U->>W: Submit enquiry form
  W->>A: POST /public/leads
  A->>M: Transaction (PhoneGuard + 7d dedupe + round-robin + snapshot)
  A-->>W: leadId + signed bookingToken + reportToken
```

### Transactional Site-Visit Booking

```mermaid
sequenceDiagram
  participant U as Visitor
  participant A as Express API
  participant M as MongoDB
  U->>A: POST /public/bookings (token, slotId)
  A->>A: Verify signed booking token
  A->>M: Transaction: Slot.findOneAndUpdate(booked < capacity) + Booking.create
  alt Slot full or duplicate
    M-->>A: Conflict
    A-->>U: 409 SLOT_UNAVAILABLE
  else Reserved
    M-->>A: Commit
    A-->>U: 201 bookingId
  end
```

## Indexes, Security & Scaling

- **Indexes**: `normalizedPhone + createdAt`, `assignedTo + stage + createdAt`, `nextFollowUpAt`, `settings.version` (unique), `slot.start`, `booking(slotId, leadId)` (unique), `slug` (unique per CMS collection).
- **Security**: Helmet, strict CORS allowlist, express-rate-limit on auth & public routes, Zod strict schemas, `csvCell` formula neutralization, Bearer JWT + `RevokedSession`, purpose-scoped signed tokens for `/book/[leadId]` and `/report/:leadId.pdf`.
- **Future Scaling**: Move unbounded `lead.timeline` to a dedicated `LeadEvents` collection if enquiry volume grows; add Redis-backed rate limiting for multi-instance API deployments.
