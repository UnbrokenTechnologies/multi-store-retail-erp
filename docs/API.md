# Retail ERP — REST API Reference

Base URL (Development): `http://localhost:4000/api/v1`  
Interactive Swagger/OpenAPI UI: `http://localhost:4000/api/docs`

All endpoints (except `/health`, `/auth/login`, `/auth/refresh`, `/auth/password-reset`, and signed `/webhooks/payments/:tenantId/:provider`) require a valid Supabase Auth Bearer JWT and enforce tenant isolation, employee active status, role permissions, and location authorization server-side.

## Implemented NestJS Modules (37)

| Module | Base Path | Key Endpoints |
|---|---|---|
| `HealthModule` | `/health` | `GET /health` |
| `AuthModule` | `/auth` | `POST /login`, `POST /refresh`, `GET /me`, `POST /logout`, `POST /password-reset` |
| `TenantsModule` | `/tenants` | `GET /tenants/overview`, `GET /tenants`, `POST /tenants/onboard`, `PATCH /tenants/:id/status` |
| `SubscriptionsModule` | `/subscriptions` | `GET /subscriptions`, `POST /subscriptions/renew`, `PATCH /subscriptions/:id` |
| `CompaniesModule` | `/companies` | `GET /companies`, `POST /companies`, `PATCH /companies/:id` |
| `StoresModule` | `/stores` | `GET /stores`, `POST /stores` |
| `WarehousesModule` | `/warehouses` | `GET /warehouses`, `POST /warehouses` |
| `RegistersModule` | `/registers` | `GET /registers`, `POST /registers` |
| `EmployeesModule` | `/employees` | `GET /employees`, `POST /employees/invite`, `PATCH /employees/:id/status` |
| `RolesModule` | `/roles` | `GET /roles`, `POST /roles` |
| `PermissionsModule` | `/permissions` | `GET /permissions/catalog`, `GET /permissions` |
| `CategoriesModule` | `/categories` | `GET /categories`, `POST /categories` |
| `BrandsModule` | `/brands` | `GET /brands`, `POST /brands` |
| `ProductsModule` | `/products` | `GET /products`, `POST /products`, `PATCH /products/:id/status` |
| `SuppliersModule` | `/suppliers` | `GET /suppliers`, `POST /suppliers` |
| `CustomersModule` | `/customers` | `GET /customers`, `POST /customers`, `GET /customers/:id/ledger`, `POST /customers/:id/loyalty` |
| `PurchasesModule` | `/purchases` | `GET /purchases/orders`, `POST /purchases/orders`, `PATCH /purchases/orders/:id/approve`, `POST /purchases/grn` |
| `InventoryModule` | `/inventory` | `GET /inventory/balances`, `GET /inventory/movements`, `POST /inventory/movements` |
| `StockInwardModule` | `/stock-inward` | `GET /stock-inward`, `POST /stock-inward` |
| `StockOutwardModule` | `/stock-outward` | `GET /stock-outward`, `POST /stock-outward` |
| `StockTransferModule` | `/stock-transfers` | `GET /stock-transfers`, `POST /stock-transfers/dispatch`, `POST /stock-transfers/:id/receive` |
| `BillingModule` | `/pos` | `GET /pos/catalog`, `POST /pos/preview`, `GET/POST /pos/held-bills`, `POST /pos/cash-sessions/open`, `POST /pos/cash-sessions/close` |
| `SalesModule` | `/pos/invoices` | `GET /pos/invoices`, `GET /pos/invoices/:id`, `POST /pos/invoices` |
| `ReturnsModule` | `/returns` | `GET /returns`, `POST /returns` |
| `ExchangesModule` | `/exchanges` | `GET /exchanges`, `POST /exchanges` |
| `DiscountsModule` | `/discounts` | `GET /discounts`, `POST /discounts` |
| `PromotionsModule` | `/promotions` | `GET /promotions/offers`, `POST /promotions/offers`, `POST /promotions/evaluate` |
| `PaymentsModule` | `/payments` | `GET /payments/providers`, `POST /payments/orders`, `GET /payments/orders/:id` |
| `WebhooksModule` | `/webhooks/payments` | `POST /webhooks/payments/:tenantId/:provider` |
| `RefundsModule` | `/refunds` | `GET /refunds`, `POST /refunds` |
| `ReconciliationModule` | `/reconciliation` | `GET /reconciliation`, `POST /reconciliation` |
| `StockAuditModule` | `/stock-audit` | `GET/POST /stock-audit/sessions`, `POST /stock-audit/counts`, `POST /stock-audit/sessions/:id/decision` |
| `ReportsModule` | `/reports` | `GET /reports/sales`, `GET /reports/stock`, `GET /reports/audit` |
| `DevicesModule` | `/devices` | `GET /devices`, `POST /devices`, `PATCH /devices/:id/status` |
| `SynchronizationModule` | `/sync` | `GET /sync/conflicts`, `POST /sync/events`, `POST /sync/conflicts/:id/resolve` |
| `SettingsModule` | `/settings` | `GET /settings`, `POST /settings` |
| `ActivityLogsModule` | `/activity-logs` | `GET /activity-logs` |
