# ISTE · Athena Admin Portal

Unified, mobile-friendly admin portal for **ISTE TKMCE** (`istetkmce.in`) and its flagship annual fest **Athena** (`athenatkmce.site`), built with **Next.js 16 (App Router, Turbopack)**, **React 19**, **TypeScript**, **Tailwind CSS v4**, **TanStack Query**, **Zod**, **Nodemailer**, and **Supabase**.

## Features

- **Dual-site Events (`/iste/events`, `/athena/events`)** — Multi-image posters/guidelines (auto-compressed client-side to WebP), status tabs (`ongoing`, `latest`, `upcoming`, `past`), coordinators, date/time picker, and registration toggle.
- **Role-based Access Control (`/admin/team`)** — 22 roles across 11 teams (including `*-head` roles), enforced via `src/proxy.ts`, Server Components, Server Actions, and Supabase RLS. Public sign-up is disabled.
- **Membership QR Updation (`/admin/qr`)** — Staged `.jpg`/`.jpeg` uploads for `₹300–₹700` tiers with **Push Changes** commit and safe unreferenced-upload cleanup.
- **Execom Photos Manager (`/admin/execom-photos`)** — Supabase-backed `execom_members` roster with add/delete, official position selector, and staged WebP photo push.
- **Registrations (`/admin/registrations`)** — Live polling (`30s`) from `membership25-backend-omega` with server-side PII stripping (`name`, `branch`, `year`, `dateTaken`), Architecture years `1–5` (others `1–4`), plus manual Athena event-wise counts.
- **Team Deadlines & Checklists (`/admin/deadlines`)** — Team-isolated deadlines with progress meter, checklists (with rollback on failure), and Head-scoped assignment.
- **Finance (`/admin/finance`)** — Placeholder (`To be added`).
- **Password Reset (`/login`, `/reset-password`)** — Custom Gmail SMTP recovery flow via Nodemailer and `/auth/callback`.

## Local Development

```powershell
npm install
copy .env.local.example .env.local
# Populate required values in .env.local (never commit secrets)
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Verification Commands

```powershell
npx tsc --noEmit
npm run lint
npm run build
npm audit --omit=dev
```

*(ESLint reports `11` intentional `@next/next/no-img-element` warnings — static logos and dynamic `blob:`/Storage previews avoid extra Next.js image-optimization proxy cost on Vercel free tier.)*

## Environment Variables

See `.env.local.example` for placeholder names:

- **Required:** `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- **Production password reset:** `NEXT_PUBLIC_SITE_URL` (falls back to `VERCEL_URL` / localhost in dev), `GMAIL_USER`, `GMAIL_APP_PASSWORD`
- **Optional:** `MEMBERSHIP_API_URL` (validated HTTPS endpoint, defaults to `https://membership25-backend-omega.vercel.app`), `REVALIDATE_SECRET`, `ISTE_REVALIDATE_URL`, `ATHENA_REVALIDATE_URL`

## Database Setup

Run `supabase/schema.sql` (idempotent) in a Supabase project's **SQL Editor** to create the 5 tables, triggers, helper functions, RLS policies, and storage buckets (`event-posters` public, `portal-data` private).

## Current Limitations

- Public websites (`tkmceiste/iste-tkmce-site`, a Vite 6 SPA, and `athenatkmce.site`) are not yet connected to read from Supabase; `/api/revalidate` webhooks only apply to Next.js ISR frontends.
- Athena event registrations currently persist in private `portal-data/athena_registrations.json` (single-process mutex).
- Finance module is a placeholder; no automated test suite or CI/CD pipeline is configured yet.
