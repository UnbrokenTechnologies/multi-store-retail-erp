# Security & Transaction Integrity Audit

## 1. Authentication & Zero-Trust Tenant Isolation
- Every protected NestJS endpoint uses `JwtAuthGuard` + `PermissionsGuard`.
- JWTs are verified against Supabase Auth (JWKS / `SUPABASE_JWT_SECRET` / `auth.getUser`).
- `tenant_id`, `roles`, `permissions`, and `locationIds` are resolved exclusively server-side from `platform_admins`, `employees`, `employee_roles`, `role_permissions`, and `employee_locations`. Client-supplied tenant/role claims are ignored or rejected.

## 2. PostgreSQL RLS & Least Privilege
- All `public` business tables (existing `0001`–`0011` and new `0012` tables) have Row Level Security (`ENABLE ROW LEVEL SECURITY`) and direct `anon`/`authenticated` privileges revoked.
- Reporting views (`report_stock`, `report_sales`, `report_audit`) use `security_invoker = true`.

## 3. Electron Desktop Security
- `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`.
- Navigation restricted to approved POS origin (`will-navigate` + `setWindowOpenHandler` deny).
- Strict Content Security Policy injected via `session.defaultSession.webRequest.onHeadersReceived`.
- `preload.cjs` exposes only an explicit allowlisted IPC bridge (`ALLOWED_CHANNELS`)—no filesystem or shell execution access is exposed to the renderer.

## 4. Financial & Concurrency Safeguards
- All monetary math uses integer minor units (INR paise).
- Stock deductions, transfers, returns, and audit approvals enforce idempotency keys (`event_key`), negative stock prevention, over-return quantity guards, and duplicate-approval rejection.
- Helmet HTTP headers and `@nestjs/throttler` rate limiting protect the API.
