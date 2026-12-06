import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { CommonModule } from './common/common.module';
import { JwtAuthGuard } from './common/auth.guard';
import { PermissionsGuard } from './common/permissions.guard';
import { ActivityLogsModule } from './modules/activity-logs/activity-logs.module';
import { AuthModule } from './modules/auth/auth.module';
import { BillingModule } from './modules/billing/billing.module';
import { BrandsModule } from './modules/brands/brands.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { CompaniesModule } from './modules/companies/companies.module';
import { CustomersModule } from './modules/customers/customers.module';
import { DevicesModule } from './modules/devices/devices.module';
import { DiscountsModule } from './modules/discounts/discounts.module';
import { EmployeesModule } from './modules/employees/employees.module';
import { ExchangesModule } from './modules/exchanges/exchanges.module';
import { HealthModule } from './modules/health/health.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { PermissionsModule } from './modules/permissions/permissions.module';
import { ProductsModule } from './modules/products/products.module';
import { PromotionsModule } from './modules/promotions/promotions.module';
import { PurchasesModule } from './modules/purchases/purchases.module';
import { ReconciliationModule } from './modules/reconciliation/reconciliation.module';
import { RefundsModule } from './modules/refunds/refunds.module';
import { RegistersModule } from './modules/registers/registers.module';
import { ReportsModule } from './modules/reports/reports.module';
import { ReturnsModule } from './modules/returns/returns.module';
import { RolesModule } from './modules/roles/roles.module';
import { SalesModule } from './modules/sales/sales.module';
import { SettingsModule } from './modules/settings/settings.module';
import { StockAuditModule } from './modules/stock-audit/stock-audit.module';
import { StockInwardModule } from './modules/stock-inward/stock-inward.module';
import { StockOutwardModule } from './modules/stock-outward/stock-outward.module';
import { StockTransferModule } from './modules/stock-transfer/stock-transfer.module';
import { StoresModule } from './modules/stores/stores.module';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module';
import { SuppliersModule } from './modules/suppliers/suppliers.module';
import { SynchronizationModule } from './modules/synchronization/synchronization.module';
import { TenantsModule } from './modules/tenants/tenants.module';
import { WarehousesModule } from './modules/warehouses/warehouses.module';
import { WebhooksModule } from './modules/webhooks/webhooks.module';

@Module({
  imports: [
    ThrottlerModule.forRoot([
      {
        ttl: Number(process.env.RATE_LIMIT_TTL_MS || 60000),
        limit: Number(process.env.RATE_LIMIT_MAX || 120),
      },
    ]),
    CommonModule,
    HealthModule,
    AuthModule,
    TenantsModule,
    CompaniesModule,
    StoresModule,
    WarehousesModule,
    RegistersModule,
    EmployeesModule,
    RolesModule,
    PermissionsModule,
    ProductsModule,
    CategoriesModule,
    BrandsModule,
    SuppliersModule,
    CustomersModule,
    PurchasesModule,
    InventoryModule,
    StockInwardModule,
    StockOutwardModule,
    StockTransferModule,
    BillingModule,
    SalesModule,
    ReturnsModule,
    ExchangesModule,
    DiscountsModule,
    PromotionsModule,
    PaymentsModule,
    WebhooksModule,
    RefundsModule,
    ReconciliationModule,
    StockAuditModule,
    ReportsModule,
    SubscriptionsModule,
    DevicesModule,
    SynchronizationModule,
    SettingsModule,
    ActivityLogsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
