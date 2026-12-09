# Nile Crest — Real Estate CRM

A client-side Real Estate Agency CRM for property sales and rentals (customers, leads, properties, agents, appointments, deals, tasks, and reports), built with Next.js (App Router, static export), TypeScript, Tailwind CSS, shadcn/ui, Dexie (IndexedDB), Zod, React Hook Form, and Vitest.

> **Single-Browser Demo Notice:** This application is deployed as a static site (`output: 'export'`). All CRM data, images, and accounts are stored locally in your browser's **IndexedDB** and are **not shared between devices or users**. Client-side login and role permissions demonstrate agency workflows only and are **not real security**.

## Demo Accounts (Seeded Automatically)

Password for all demo accounts: `Demo@1234`

| Role | Email |
|---|---|
| Admin | `admin@nilecrest.eg` |
| Sales Manager | `manager@nilecrest.eg` |
| Agent | `agent@nilecrest.eg` |
| Support | `support@nilecrest.eg` |

## Commands

```bash
npm install
npm run dev
npm run type-check
npm run lint
npm run test
npm run build
```

## Vercel Static Deployment

`next.config.ts` sets `output: 'export'` and `images: { unoptimized: true }`. Running `npm run build` outputs the static site to `out/`. Connect the repository to Vercel (Next.js framework preset) or deploy the `out/` directory with the Vercel CLI (`vercel --prod`).
