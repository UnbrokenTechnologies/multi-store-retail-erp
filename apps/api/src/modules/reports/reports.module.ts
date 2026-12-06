import { Controller, Get, Module, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedContext } from '@retail-erp/types';
import { CurrentUser } from '../../common/current-user.decorator';
import { RequirePermissions } from '../../common/permissions.decorator';
import { SupabaseService } from '../../common/supabase.service';
import { resolveLocationAccess, resolveTenantId, unwrapSupabase } from '../../common/tenant-db.helper';

@ApiTags('Reports & Analytics')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly supabaseService: SupabaseService) {}

  @Get('company-dashboard')
  @RequirePermissions('reports.company:view', 'company.profile:view')
  @ApiOperation({ summary: 'Real database-driven Company Admin dashboard KPIs and store comparison' })
  async companyDashboard(@CurrentUser() user: AuthenticatedContext) {
    const tid = resolveTenantId(user);
    const db = this.supabaseService.admin;
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const monthPrefix = new Date().toISOString().slice(0, 7);

    const [
      storesRes,
      employeesRes,
      registersRes,
      invoicesRes,
      purchasesRes,
      balancesRes,
      transfersRes,
      auditsRes,
      paymentsRes,
    ] = await Promise.all([
      db.from('stores').select('id, code, location_id, locations(name)').eq('tenant_id', tid),
      db.from('employees').select('id, active').eq('tenant_id', tid),
      db.from('registers').select('id, location_id').eq('tenant_id', tid),
      db.from('sales_invoices').select('id, location_id, total_minor, status, created_at').eq('tenant_id', tid),
      db.from('purchase_orders').select('id, status, purchase_orders_items(quantity, unit_cost_minor)').eq('tenant_id', tid),
      db.from('stock_balances').select('location_id, variant_id, quantity, product_variants(selling_price)').eq('tenant_id', tid),
      db.from('stock_transfers').select('id, status').eq('tenant_id', tid),
      db.from('audit_sessions').select('id, status').eq('tenant_id', tid),
      db.from('sales_payments').select('method, amount_minor, status').eq('tenant_id', tid),
    ]);

    const stores = storesRes.data ?? [];
    const employees = employeesRes.data ?? [];
    const registers = registersRes.data ?? [];
    const invoices = (invoicesRes.data ?? []).filter((i) => i.status === 'paid');
    const purchases = purchasesRes.data ?? [];
    const balances = balancesRes.data ?? [];
    const transfers = transfersRes.data ?? [];
    const audits = auditsRes.data ?? [];
    const payments = (paymentsRes.data ?? []).filter((p) => p.status === 'paid');

    const todaySalesMinor = invoices
      .filter((i) => String(i.created_at).startsWith(todayPrefix))
      .reduce((s, i) => s + Number(i.total_minor), 0);
    const monthlySalesMinor = invoices
      .filter((i) => String(i.created_at).startsWith(monthPrefix))
      .reduce((s, i) => s + Number(i.total_minor), 0);

    const totalPurchasesMinor = purchases.reduce((sum, po) => {
      const items = (po.purchase_orders_items ?? []) as Array<{ quantity: number; unit_cost_minor: number }>;
      return sum + items.reduce((s, it) => s + Math.round(Number(it.quantity) * Number(it.unit_cost_minor)), 0);
    }, 0);

    const inventoryValuationMinor = balances.reduce((sum, b) => {
      const pv = b.product_variants as unknown as { selling_price?: number } | null;
      const priceMinor = Math.round(Number(pv?.selling_price ?? 0) * 100);
      return sum + Math.round(Number(b.quantity) * priceMinor);
    }, 0);

    const lowStockProducts = balances.filter((b) => Number(b.quantity) <= 5).length;
    const pendingStockTransfers = transfers.filter((t) =>
      ['draft', 'pending_approval', 'approved', 'reserved'].includes(String(t.status)),
    ).length;
    const inTransitTransfers = transfers.filter((t) =>
      ['dispatched', 'in_transit', 'partially_received'].includes(String(t.status)),
    ).length;
    const pendingStockAudits = audits.filter((a) =>
      ['draft', 'in_progress', 'submitted', 'recount_requested'].includes(String(a.status)),
    ).length;

    const cashCollectionMinor = payments
      .filter((p) => p.method === 'cash')
      .reduce((s, p) => s + Number(p.amount_minor), 0);
    const totalCollectionMinor = payments.reduce((s, p) => s + Number(p.amount_minor), 0);

    const storePerformance = stores.map((st) => {
      const loc = st.locations as unknown as { name?: string } | null;
      const storeInvoices = invoices.filter((i) => i.location_id === st.location_id);
      const salesMinor = storeInvoices.reduce((s, i) => s + Number(i.total_minor), 0);
      return {
        storeId: st.id,
        storeCode: st.code,
        storeName: loc?.name ?? st.code,
        invoiceCount: storeInvoices.length,
        salesMinor,
      };
    });

    return {
      totalStores: stores.length,
      totalEmployees: employees.filter((e) => e.active).length,
      activeBillingCounters: registers.length,
      todaySalesMinor,
      monthlySalesMinor,
      totalPurchasesMinor,
      inventoryValuationMinor,
      lowStockProducts,
      pendingStockTransfers,
      inTransitTransfers,
      pendingStockAudits,
      cashCollectionMinor,
      totalCollectionMinor,
      storePerformance,
    };
  }

  @Get('sales')
  @RequirePermissions('reports.pos:view', 'reports.company:view')
  @ApiOperation({ summary: 'Authorized daily sales report from central database view report_sales' })
  async salesReport(@CurrentUser() user: AuthenticatedContext, @Query('locationId') locationId?: string) {
    const tid = resolveTenantId(user);
    let q = this.supabaseService.admin.from('report_sales').select('*').eq('tenant_id', tid);
    if (locationId) {
      resolveLocationAccess(user, locationId);
      q = q.eq('location_id', locationId);
    }
    return unwrapSupabase(await q, 'Report sales');
  }

  @Get('stock')
  @RequirePermissions('reports.inventory:view', 'reports.company:view')
  @ApiOperation({ summary: 'Authorized stock report from central database view report_stock' })
  async stockReport(@CurrentUser() user: AuthenticatedContext, @Query('locationId') locationId?: string) {
    const tid = resolveTenantId(user);
    let q = this.supabaseService.admin.from('report_stock').select('*').eq('tenant_id', tid);
    if (locationId) {
      resolveLocationAccess(user, locationId);
      q = q.eq('location_id', locationId);
    }
    return unwrapSupabase(await q, 'Report stock');
  }

  @Get('audit')
  @RequirePermissions('reports.audit:view', 'reports.company:view')
  @ApiOperation({ summary: 'Authorized stock audit variance report from view report_audit' })
  async auditReport(@CurrentUser() user: AuthenticatedContext, @Query('locationId') locationId?: string) {
    const tid = resolveTenantId(user);
    let q = this.supabaseService.admin.from('report_audit').select('*').eq('tenant_id', tid);
    if (locationId) {
      resolveLocationAccess(user, locationId);
      q = q.eq('location_id', locationId);
    }
    return unwrapSupabase(await q, 'Report audit');
  }

  @Get('gst')
  @RequirePermissions('reports.pos:view', 'reports.company:view')
  @ApiOperation({ summary: 'GST sales tax summary report' })
  async gstReport(@CurrentUser() user: AuthenticatedContext, @Query('locationId') locationId?: string) {
    const tid = resolveTenantId(user);
    let q = this.supabaseService.admin
      .from('sales_invoices')
      .select('id, invoice_no, location_id, total_minor, created_at, sales_invoice_items(quantity, unit_price_minor, discount_minor, tax_minor)')
      .eq('tenant_id', tid)
      .eq('status', 'paid')
      .order('created_at', { ascending: false })
      .limit(200);
    if (locationId) {
      resolveLocationAccess(user, locationId);
      q = q.eq('location_id', locationId);
    }
    return unwrapSupabase(await q, 'GST report');
  }
}

@Module({ controllers: [ReportsController] })
export class ReportsModule {}
