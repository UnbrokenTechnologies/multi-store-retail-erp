# Enterprise Multi-Tenant Retail ERP SaaS

Monorepo built with **Turborepo**, **npm workspaces**, **Next.js App Router**, **NestJS**, **Supabase PostgreSQL**, and **Electron**.

## Applications & Development Ports

| App | Directory | Port | Purpose |
|---|---|---|---|
| Retail POS | `apps/retail-pos` | `3000` | 3-panel billing, GST, split payments, offline cash queue |
| Back Office | `apps/back-office` | `3001` | Catalog, suppliers, POs/GRN, inventory & transfers |
| Stock Audit | `apps/stock-audit` | `3002` | Blind stock counting, variance & audit approvals |
| Company Admin | `apps/company-admin` | `3003` | Stores, warehouses, employees, RBAC matrix & tax rules |
| SaaS Super Admin | `apps/super-admin` | `3004` | Tenants, subscription plans, MRR/ARR & system health |
| NestJS API | `apps/api` | `4000` | Multi-tenant REST API + Swagger (`/api/docs`) |
| Desktop POS | `apps/pos-desktop` | — | Electron Windows wrapper + SQLite offline outbox |

## Quick Start

1. Copy `.env.example` to `.env` and populate your Supabase credentials (never commit `.env`).
2. Install dependencies: `npm install`
3. Verify Supabase connectivity: `npm run test:supabase`
4. Run all tests: `npm test`
5. Start all development servers: `npm run dev` (or individually via `npm run dev:api`, `npm run dev:pos`, etc.)
