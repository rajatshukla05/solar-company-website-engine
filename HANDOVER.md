# Operations Handover Guide

## Updating Calculator Rates & Subsidy Slabs
1. Sign in at `/login` with an `ADMIN` account.
2. Open **Settings** (`/admin/settings`).
3. Edit city tariffs, generation factors, panel dimensions, cost slabs, or residential subsidy slabs and save.
4. Saving inserts a **new immutable settings version**; previously captured lead estimates retain their original `settingsVersion` snapshot.

## Managing Projects, FAQs, Blog Posts & Testimonials
1. Open **Content** (`/admin/content/projects`, `posts`, `faqs`, or `testimonials`) in the admin sidebar.
2. Create, edit, or publish entries. Only verified, consented testimonials are exposed by `/api/v1/public/testimonials`.

## Managing Site-Visit Slots & Leads
1. Open **Calendar** (`/admin/calendar`) to add or remove survey slots.
2. Open **Leads** (`/admin/leads`) to switch between Kanban and Table views, inspect saved satellite roof layouts, add notes/reminders, upload PDF quotes, and export leads via **Export CSV** (Admin only).
