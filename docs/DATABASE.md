# Retail ERP — PostgreSQL & Offline Database Architecture

## 1. Existing Supabase Database Inventory

- **Project Name**: Retail ERP
- **Project Reference**: `qmmdnvicntoeuqgtsajp`
- **Applied Migrations**: `0001_foundation.sql` through `0011_security_reports.sql` (preserved unmodified).
- **Live Schema Verification (OpenAPI Introspection)**:
  - **87 tables** (`86` declared in `0001`–`0011` + `platform_admins` present in live Supabase)
  - **3 reporting views** (`report_stock`, `report_sales`, `report_audit` with `security_invoker = true`)
  - **RLS enabled** on all `public` tables with direct `anon`/`authenticated` grants revoked on business tables.

## 2. Entity Relationship Overview

```mermaid
erDiagram
    tenants ||--o{ companies : owns
    tenants ||--o{ locations : owns
    tenants ||--o{ employees : employs
    tenants ||--o{ subscriptions : has
    companies ||--o{ stores : operates
    companies ||--o{ warehouses : operates
    locations ||--o| stores : maps
    locations ||--o| warehouses : maps
    locations ||--o{ registers : houses
    employees ||--o{ employee_roles : assigned
    roles ||--o{ role_permissions : grants
    permissions ||--o{ role_permissions : defines
    employees ||--o{ employee_locations : scoped_to
    products ||--o{ product_variants : has
    product_variants ||--o{ barcodes : identified_by
    product_variants ||--o{ stock_balances : tracked_in
    product_variants ||--o{ stock_movements : ledger
    sales_invoices ||--o{ sales_invoice_items : contains
    sales_invoices ||--o{ sales_payments : settled_by
    sales_invoices ||--o{ payment_orders : initiates
    payment_orders ||--o{ payment_transactions : executes
    audit_sessions ||--o{ audit_counts : records
    audit_sessions ||--o{ audit_approvals : reviewed_by
    registers ||--o{ devices : binds
    devices ||--o{ sync_events : emits
    sync_events ||--o{ sync_conflicts : flags
```

## 3. Existing Table Groups

### Organization & SaaS (`0001`, `0004`, live `platform_admins`)
- `platform_admins` (`user_id`, `created_at`) — discovered in live schema; controls SaaS Super Admin access.
- `tenants`, `tenant_members`, `companies`, `locations`, `stores`, `warehouses`, `registers`, `subscriptions`, `settings`.

### Employee & RBAC (`0003`)
- `employees`, `roles`, `permissions`, `role_permissions`, `employee_roles`, `employee_locations`, `employee_logs`.

### Product Catalog & Partners (`0001`, `0005`)
- `products`, `product_variants`, `categories`, `brands`, `units`, `barcodes`, `product_batches`, `serial_numbers`, `tax_rates`, `price_lists`, `price_list_items`, `suppliers`, `customers`.

### Inventory & Procurement (`0001`, `0006`)
- `stock_balances`, `stock_movements`, `stock_reservations`, `purchase_orders`, `purchase_orders_items`, `goods_receipts`, `goods_receipts_items`, `purchase_returns`, `purchase_returns_items`, `stock_inward`, `stock_inward_items`, `stock_outward`, `stock_outward_items`, `stock_transfers`, `stock_transfers_items`, `transfer_receipts`, `transfer_receipt_items`, `stock_adjustments`, `stock_adjustments_items`.

### Sales, POS & Cash Register (`0002`, `0007`)
- `sales_invoices`, `sales_invoice_items`, `sales_payments`, `sales_returns`, `sales_return_items`, `exchanges`, `held_bills`, `credit_notes`, `cash_sessions`, `cash_movements`, `day_closings`.

### Promotions & Loyalty (`0008`)
- `discounts`, `offers`, `coupons`, `coupon_redemptions`, `loyalty_transactions`, `store_credit_ledger`, `gift_vouchers`.

### Payments & Settlement (`0009`)
- `payment_providers`, `tenant_payment_configs`, `payment_terminals`, `payment_orders`, `payment_transactions`, `payment_webhooks`, `payment_refunds`, `payment_reconciliations`, `payment_disputes`, `payment_settlements`.

### Stock Audit, Devices & Sync (`0002`, `0010`)
- `audit_sessions`, `audit_counts`, `audit_assignments`, `audit_approvals`, `devices`, `sync_events`, `sync_conflicts`, `sync_checkpoints`, `activity_logs`, `document_sequences`.

### Reporting Views (`0011`)
- `report_stock`, `report_sales`, `report_audit`.

## 4. Schema Gaps Identified in Phase 0 Audit (Planned for Additive Migration `0012+`)

Inspecting `0001`–`0011` reveals several enterprise requirements that need additive columns/tables without modifying `0001`–`0011`:
1. **Organization & Company Branding / Tax**: `companies` only has `id, tenant_id, created_at, name, gstin` — needs `pan`, `logo_url`, `address`, `state_code`, `branding`, `invoice_prefix`, `active`. `locations` needs `address`, `state_code`, `company_id` (or branch table `branches`).
2. **Subscription Plans & SaaS Operations**: `subscriptions` has `plan, status, expires_at` — needs `subscription_plans`, `subscription_invoices`, `support_tickets`, `announcements`, `tenant_status` (`active`/`suspended`/`trial`).
3. **RBAC Granularity & Session Tracking**: `roles` / `permissions` need `application`, `module`, `feature`, `action`, `is_system`, `employee_invitations`, `user_sessions` (for session revocation & login history).
4. **Catalog & GST Completeness**: `product_variants` needs `mrp_minor`, `purchase_price_minor`, `wholesale_price_minor`, `min_stock`, `reorder_level`, `image_url`, `track_batches`, `track_serials`, `tax_inclusive`. `customers` needs `phone`, `email`, `gstin`, `customer_group_id`.
5. **Sales GST & Return/Exchange Tracking**: `sales_invoices` needs `company_id`, `register_id`, `cashier_employee_id`, `salesperson_employee_id`, `invoice_type` (`B2B`/`B2C`), `place_of_supply`, `subtotal_minor`, `discount_minor`, `cgst_minor`, `sgst_minor`, `igst_minor`, `round_off_minor`, `paid_minor`, `idempotency_key`, `offline_local_id`. `sales_invoice_items` needs `hsn`, `cgst_minor`, `sgst_minor`, `igst_minor`, `batch_id`, `serial_number_id`.
6. **Supplier Payments & Purchase Invoices**: `purchase_invoices`, `purchase_invoices_items`, `supplier_payments` for back-office procurement completeness.
7. **Atomic PostgreSQL RPC Functions**: Transactional SQL functions (`post_sales_invoice`, `apply_stock_movement`, `approve_stock_audit`, `process_sync_event`) for row-locked (`FOR UPDATE`) atomic execution via both Drizzle/pg and Supabase RPC.

> Detailed per-table column definitions from `0001`–`0011` are preserved in [DATABASE_TABLES.md](file:///D:/retail-erp/database/table_catalog.csv) and will be expanded alongside `0012_enterprise_extensions.sql`.
