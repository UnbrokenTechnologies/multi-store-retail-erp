# Enterprise Multi-Tenant Retail ERP SaaS — Architecture

## 1. Overview

This platform is an enterprise multi-tenant Retail ERP SaaS built as a Turborepo + npm workspaces monorepo in `D:\retail-erp`, migrated from the local Node.js/SQLite prototype in `D:\retail-erp-rbac1` and integrated with the existing Supabase project (`qmmdnvicntoeuqgtsajp`).

## 2. Monorepo Topology

```text
retail-erp/
├── apps/
│   ├── retail-pos/       (Next.js App Router, Port 3000)
│   ├── back-office/      (Next.js App Router, Port 3001)
│   ├── stock-audit/      (Next.js App Router, Port 3002)
│   ├── company-admin/    (Next.js App Router, Port 3003)
│   ├── super-admin/      (Next.js App Router, Port 3004)
│   ├── pos-desktop/      (Electron Desktop Wrapper + SQLite Offline Engine)
│   └── api/              (NestJS REST API + Swagger/OpenAPI, Port 4000)
├── packages/
│   ├── ui/               (Shared Shadcn/Tailwind design system & shell)
│   ├── auth/             (Supabase Auth client, session & JWT helpers)
│   ├── database/         (Drizzle schema, Supabase client, SQLite runtime)
│   ├── rbac/             (Tenant, location, app, module, action permissions)
│   ├── types/            (Shared TypeScript domain contracts)
│   ├── config/           (Zod-validated environment & port configuration)
│   ├── validation/       (Zod schemas shared between Next.js and NestJS)
│   ├── inventory-engine/ (Atomic stock ledger, movement, transfer, reservation)
│   ├── billing-engine/   (Exact paise/minor-unit GST & invoice calculation)
│   ├── payment-engine/   (Provider-independent adapter, hybrid split, UPI QR, EDC)
│   ├── promotion-engine/ (Discounts, BOGO/BxGy, coupons, stacking, loyalty)
│   ├── report-engine/    (Authorized query builders & CSV/XLSX/PDF exporters)
│   ├── sync-engine/      (Outbox queue, idempotency, checkpoints, conflicts)
│   ├── hardware/         (ESC/POS thermal printer, USB barcode, cash drawer, scale)
│   └── utils/            (Currency minor-unit math, GSTIN/HSN helpers, formatters)
├── supabase/             (Additive migrations 0001..0011 + 0012+, seed, config)
├── tests/                (Unit, integration, E2E, and security test suites)
├── docs/                 (Architecture, DB, API, Install, Deploy, Security docs)
└── scripts/              (Workspace dev/build/validation scripts)
```

## 3. Core Architectural Principles

1. **Strict Multi-Tenant Isolation**:
   - Every business record is scoped by `tenant_id`.
   - The NestJS API verifies Supabase Auth JWTs on every protected request, resolves the active employee/platform-admin identity server-side, and never trusts frontend-supplied `tenant_id`, roles, permissions, or `location_id`.
   - Central PostgreSQL tables retain RLS enabled with client grants revoked (`anon`, `authenticated`); all business mutations execute through authenticated backend transactions or security-hardened RPCs.
2. **Exact Integer Minor-Unit Accounting**:
   - All monetary values are represented in minor units (e.g., INR paise as `bigint` / safe integer) in `billing-engine`, `payment-engine`, `promotion-engine`, and PostgreSQL `*_minor` columns to eliminate floating-point rounding drift.
3. **Atomic Inventory & Financial Transactions**:
   - Invoice posting, stock deduction, stock inward/outward, transfers, goods receipts, returns, exchanges, and stock audit approvals execute atomically with row-level concurrency protection and idempotency keys (`event_key` / `idempotency_key`).
4. **Provider-Independent Payment State Machine**:
   - Supports Cash, UPI Dynamic QR, Card EDC, Wallet, Bank Transfer, Gift Voucher, Store Credit, Loyalty Points, Credit Sale, and Hybrid multi-tender splits.
   - Provider adapters (`Razorpay`, `PhonePe`, `Paytm`, `Pine Labs`, `Worldline`, `Cashfree`, `BharatPe`) default to `MOCK` mode with signed webhook verification, replay protection, and reconciliation without pretending external APIs participate in PostgreSQL ACID transactions.
5. **Bounded Offline POS & Outbox Sync**:
   - Browser POS uses IndexedDB; Electron Windows POS (`apps/pos-desktop`) uses SQLite (`node:sqlite` / `better-sqlite3`).
   - Offline mode supports bounded device-bound sessions, cached catalog/pricing/taxes, offline cash billing, outbox queueing with idempotency keys, server-side validation on sync, duplicate prevention, and explicit conflict resolution (`sync_conflicts`).
   - Privileged Supabase service keys are never stored on offline terminals.

## 4. Legacy Prototype Migration Mapping (`D:\retail-erp-rbac1` -> `D:\retail-erp`)

| Legacy File (`D:\retail-erp-rbac1`) | Target Module (`D:\retail-erp`) | Preserved Logic |
|---|---|---|
| `apps/api/server.mjs` & `cloud-server.mjs` | `apps/api` (NestJS modules) | Tenant/location checks, idempotency key handling, atomic tx patterns, Supabase auth resolution |
| `apps/api/rbac.mjs` | `packages/rbac` + `apps/api/src/modules/auth` | Role/permission resolution, session revocation, admin escalation protection |
| `packages/inventory-engine/index.mjs` | `packages/inventory-engine` | Atomic non-negative stock delta + immutable stock movement ledger |
| `packages/payment-engine/index.mjs` | `packages/payment-engine` | 7 provider registry, exact split-tender sum validation, MOCK mode |
| `apps/retail-pos/*` | `apps/retail-pos` + `packages/billing-engine` | Barcode/SKU scan entry, split payment controls, exchange credit validation |
| `apps/pos-desktop/main.cjs` | `apps/pos-desktop` | `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` |
| `supabase/migrations/0001..0011` | `supabase/migrations/0001..0011` (untouched) + `0012+` | Existing 86+ tables, 3 report views, RLS baseline |
