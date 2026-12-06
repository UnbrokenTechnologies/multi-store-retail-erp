import { Body, Controller, Get, Module, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedContext } from '@retail-erp/types';
import { calculateInvoiceTotals } from '@retail-erp/billing-engine';
import { z } from 'zod';
import { CurrentUser } from '../../common/current-user.decorator';
import { RequirePermissions } from '../../common/permissions.decorator';
import { SupabaseService } from '../../common/supabase.service';
import { resolveLocationAccess, resolveTenantId, unwrapSupabase } from '../../common/tenant-db.helper';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';

const HoldBillSchema = z.object({
  locationId: z.string().uuid(),
  payload: z.record(z.unknown()),
});

const OpenCashSessionSchema = z.object({
  registerId: z.string().uuid(),
  openingMinor: z.number().int().min(0),
});

const CloseCashSessionSchema = z.object({
  sessionId: z.string().uuid(),
  countedMinor: z.number().int().min(0),
});

@ApiTags('POS Billing & Cash Register')
@ApiBearerAuth()
@Controller('pos')
export class BillingController {
  constructor(private readonly supabaseService: SupabaseService) {}

  @Get('catalog')
  @RequirePermissions('pos.billing:view')
  @ApiOperation({ summary: 'Get POS product catalog with barcodes, tax rates, and location stock' })
  async catalog(@CurrentUser() user: AuthenticatedContext, @Query('locationId') locationId: string) {
    const tid = resolveTenantId(user);
    if (locationId) resolveLocationAccess(user, locationId);
    const db = this.supabaseService.admin;

    const [variantsRes, stockRes, barcodesRes] = await Promise.all([
      db
        .from('product_variants')
        .select('id, product_id, sku, selling_price, attributes, products(id, name, hsn, active, categories(name), tax_rates(rate))')
        .eq('tenant_id', tid),
      locationId
        ? db.from('stock_balances').select('variant_id, quantity').eq('tenant_id', tid).eq('location_id', locationId)
        : Promise.resolve({ data: [], error: null }),
      db.from('barcodes').select('variant_id, barcode').eq('tenant_id', tid),
    ]);

    const variants = unwrapSupabase(variantsRes, 'POS catalog variants');
    const stockMap = new Map(
      (stockRes.data ?? []).map((s) => [s.variant_id as string, Number(s.quantity)]),
    );
    const barcodeMap = new Map(
      (barcodesRes.data ?? []).map((b) => [b.variant_id as string, b.barcode as string]),
    );

    return variants.map((v) => {
      const prod = v.products as unknown as {
        id?: string;
        name?: string;
        hsn?: string | null;
        active?: boolean;
        categories?: { name?: string } | null;
        tax_rates?: { rate?: number } | null;
      } | null;
      const attrs = (v.attributes ?? {}) as Record<string, unknown>;
      return {
        variantId: v.id,
        productId: v.product_id,
        sku: v.sku,
        barcode: barcodeMap.get(v.id as string) ?? null,
        name: prod?.name ?? v.sku,
        categoryName: prod?.categories?.name ?? 'General',
        hsn: prod?.hsn ?? null,
        sellingPriceMinor: Math.round(Number(v.selling_price) * 100),
        taxRatePercent: Number(prod?.tax_rates?.rate ?? 0),
        taxInclusive: attrs.taxInclusive !== false,
        availableStock: stockMap.get(v.id as string) ?? 0,
      };
    });
  }

  @Post('preview')
  @RequirePermissions('pos.billing:view')
  @ApiOperation({ summary: 'Preview GST & round-off invoice calculation' })
  preview(@Body() body: Parameters<typeof calculateInvoiceTotals>[0]) {
    return calculateInvoiceTotals(body);
  }

  @Get('held-bills')
  @RequirePermissions('pos.billing:view')
  @ApiOperation({ summary: 'List held bills for a store location' })
  async listHeldBills(@CurrentUser() user: AuthenticatedContext, @Query('locationId') locationId: string) {
    const tid = resolveTenantId(user);
    resolveLocationAccess(user, locationId);
    return unwrapSupabase(
      await this.supabaseService.admin
        .from('held_bills')
        .select('*')
        .eq('tenant_id', tid)
        .eq('location_id', locationId)
        .order('created_at', { ascending: false }),
      'List held bills',
    );
  }

  @Post('held-bills')
  @RequirePermissions('pos.billing:create')
  @ApiOperation({ summary: 'Save a bill to held bills queue' })
  async holdBill(
    @CurrentUser() user: AuthenticatedContext,
    @Body(new ZodValidationPipe(HoldBillSchema)) body: z.infer<typeof HoldBillSchema>,
  ) {
    const tid = resolveTenantId(user);
    resolveLocationAccess(user, body.locationId);
    return unwrapSupabase(
      await this.supabaseService.admin
        .from('held_bills')
        .insert({ tenant_id: tid, location_id: body.locationId, payload: body.payload })
        .select()
        .single(),
      'Hold bill',
    );
  }

  @Post('cash-sessions/open')
  @RequirePermissions('pos.cash_register:create')
  @ApiOperation({ summary: 'Open cashier register shift with opening cash float' })
  async openShift(
    @CurrentUser() user: AuthenticatedContext,
    @Body(new ZodValidationPipe(OpenCashSessionSchema)) body: z.infer<typeof OpenCashSessionSchema>,
  ) {
    const tid = resolveTenantId(user);
    if (!user.employeeId) throw new Error('Employee context required to open cash session');
    return unwrapSupabase(
      await this.supabaseService.admin
        .from('cash_sessions')
        .insert({
          tenant_id: tid,
          register_id: body.registerId,
          employee_id: user.employeeId,
          opening_minor: body.openingMinor,
        })
        .select()
        .single(),
      'Open cash session',
    );
  }

  @Post('cash-sessions/close')
  @RequirePermissions('pos.cash_register:create')
  @ApiOperation({ summary: 'Close cashier shift and record day closing variance' })
  async closeShift(
    @CurrentUser() user: AuthenticatedContext,
    @Body(new ZodValidationPipe(CloseCashSessionSchema)) body: z.infer<typeof CloseCashSessionSchema>,
  ) {
    const tid = resolveTenantId(user);
    const db = this.supabaseService.admin;
    const session = unwrapSupabase(
      await db.from('cash_sessions').select('*').eq('tenant_id', tid).eq('id', body.sessionId).single(),
      'Lookup cash session',
    );
    const moves = unwrapSupabase(
      await db.from('cash_movements').select('delta_minor').eq('tenant_id', tid).eq('session_id', body.sessionId),
      'Cash movements',
    );
    const expectedMinor =
      Number(session.opening_minor) + moves.reduce((s, m) => s + Number(m.delta_minor), 0);

    await db
      .from('cash_sessions')
      .update({ closed_at: new Date().toISOString() })
      .eq('tenant_id', tid)
      .eq('id', body.sessionId);

    return unwrapSupabase(
      await db
        .from('day_closings')
        .insert({
          tenant_id: tid,
          session_id: body.sessionId,
          expected_minor: expectedMinor,
          counted_minor: body.countedMinor,
        })
        .select()
        .single(),
      'Create day closing',
    );
  }
}

@Module({ controllers: [BillingController] })
export class BillingModule {}
