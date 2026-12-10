# Nile Crest — Real Estate CRM

A client-side Real Estate Agency CRM for property sales and rentals covering customers, leads, properties, agents, appointments, deals, transactions, tasks, and reports. Built with Next.js (App Router, static export), React, strict TypeScript, Tailwind CSS, shadcn/ui, Lucide, Recharts, Dexie (IndexedDB), Zod, React Hook Form, and Vitest.

> **Single-Browser Demo Notice:** This application is deployed as a static site (`output: 'export'`). All CRM records, uploaded images, and user accounts are stored locally in your browser's **IndexedDB** and are **not shared between devices or users**. Client-side login and role permissions demonstrate agency workflows only and are **not real security**. All seeded data is fictional.

---

## Demo Accounts (Seeded Automatically)

Password for all demo accounts: `Demo@1234` (hashed with Web Crypto PBKDF2). No public registration.

| Role | Name | Email | Scope Summary |
|---|---|---|---|
| Admin | Karim El-Masry | `admin@nilecrest.eg` | Full access, user management, settings, backup/reset |
| Sales Manager | Nadia Mansour | `manager@nilecrest.eg` | Properties, customers, lead assignment, deal approvals/reversals, team tasks, sales & performance reports |
| Agent | Omar Farouk | `agent@nilecrest.eg` | View properties, manage own customers/leads/deals/appointments/tasks, own performance |
| Support | Salma Hassan | `support@nilecrest.eg` | View properties/leads, edit customer contact details, log interactions/complaints, create follow-up appointments, own tasks |

---

## Architecture

```text
src/
  app/            Next.js App Router pages (static export, ?id=... query params)
  components/     Shared UI primitives (shadcn/ui), AppShell, Pagination, ConfirmDialog
  features/       Feature modules (services + feature UIs)
  domain/         Pure TypeScript types, Zod schemas, permissions matrix, business rules
  data/           Dexie IndexedDB schema, repositories, backup/import, Egyptian seed data
tests/            Vitest unit & service tests (fake-indexeddb)
```

- **Layering:** UI → Services (`features/*/service.ts`) → Repositories (`data/repositories/*`) → Dexie (`data/db.ts`). Only repositories touch IndexedDB.
- **Key Business Rules:**
  - Revenue = agency commission, net of reversals; Deal Value = transaction / total rental contract value (EGP).
  - Leads become `Won` only through atomic deal completion, never by manual stage change or dragging.
  - Only one deal per property can be in `Pending Approval` or `Contract Signed`; cancelling/losing releases the property only if that deal reserved it.
  - Completed transactions are immutable and corrected via one-time reversals (`rev:<originalTransactionId>`), which cancel the deal, release the property to `Available`, and return any linked lead to `Negotiation`.

---

## Commands

```bash
npm ci
npm run type-check
npm run lint
npm run test
npm run build
```

## Vercel Static Deployment

`next.config.ts` sets `output: 'export'` and `images: { unoptimized: true }`. Running `npm run build` outputs the static site to `out/`. Connect the repository to Vercel (Next.js framework preset) or deploy `out/` with `vercel --prod`.

