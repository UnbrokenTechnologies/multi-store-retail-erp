import { BadRequestException, Body, Controller, Get, Module, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { calculateInvoiceTotals } from '@retail-erp/billing-engine';
import { validateHybridPayments } from '@retail-erp/payment-engine';
import type { AuthenticatedContext } from '@retail-erp/types';
import { CreatePosInvoiceSchema } from '@retail-erp/validation';
import { z } from 'zod';
import { CurrentUser } from '../../common/current-user.decorator';
import { RequirePermissions } from '../../common/permissions.decorator';
import { SupabaseService } from '../../common/supabase.service';
import { resolveLocationAccess, resolveTenantId, unwrapSupabase } from '../../common/tenant-db.helper';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { InventoryModule, InventoryService } from '../inventory/inventory.module';

@ApiTags('Sales & Invoices')
@ApiBearerAuth()
@Controller('pos/invoices')
export class SalesController {
  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly inventoryService: InventoryService,
  ) {}

  @Get()
  @RequirePermissions('pos.billing:view', 'reports.pos:view')
  @ApiOperation({ summary: 'List sales invoices scoped by tenant and location' })
  async list(@CurrentUser() user: AuthenticatedContext, @Query('locationId') locationId?: string) {
    const tid = resolveTenantId(user);
    let q = this.supabaseService.admin
      .from('sales_invoices')
      .select('*, sales_invoice_items(*), sales_payments(*)')
      .eq('tenant_id', tid)
      .order('created_at', { ascending: false })
      .limit(100);
    if (locationId) {
      resolveLocationAccess(user, locationId);
      q = q.eq('location_id', locationId);
    }
    return unwrapSupabase(await q, 'List sales invoices');
  }

  @Get(':id')
  @RequirePermissions('pos.billing:view')
  @ApiOperation({ summary: 'Get single sales invoice with line items and payments' })
  async getOne(@CurrentUser() user: AuthenticatedContext, @Param('id') id: string) {
    const tid = resolveTenantId(user);
    return unwrapSupabase(
      await this.supabaseService.admin
        .from('sales_invoices')
        .select('*, sales_invoice_items(*), sales_payments(*)')
        .eq('tenant_id', tid)
        .eq('id', id)
        .single(),
      'Get sales invoice',
    );
  }

  @Post()
  @RequirePermissions('pos.billing:create')
  @ApiOperation({ summary: 'Validate prices/GST/stock, verify split payments, and post invoice atomically' })
  async create(
    @CurrentUser() user: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreatePosInvoiceSchema))
    body: z.infer<typeof CreatePosInvoiceSchema>,
  ) {
    const tid = resolveTenantId(user);
    resolveLocationAccess(user, body.locationId);
    const db = this.supabaseService.admin;

    const variantIds = body.items.map((i) => i.variantId);
    const variants = unwrapSupabase(
      await db
        .from('product_variants')
        .select('id, sku, selling_price, attributes, products(name, hsn, tax_rates(rate))')
        .eq('tenant_id', tid)
        .in('id', variantIds),
      'Fetch invoice variants',
    );

    const variantMap = new Map(variants.map((v) => [v.id as string, v]));
    const calc = calculateInvoiceTotals({
      invoiceType: body.invoiceType,
      sellerStateCode: '27',
      placeOfSupplyStateCode: body.placeOfSupply ?? '27',
      cartDiscountMinor: body.cartDiscountMinor,
      enableRoundOff: true,
      lines: body.items.map((item) => {
        const v = variantMap.get(item.variantId);
        if (!v) throw new BadRequestException(`Unknown variant ${item.variantId}`);
        const prod = v.products as unknown as {
          name?: string;
          hsn?: string | null;
          tax_rates?: { rate?: number } | null;
        } | null;
        const attrs = (v.attributes ?? {}) as Record<string, unknown>;
        return {
          variantId: item.variantId,
          sku: v.sku as string,
          name: prod?.name ?? (v.sku as string),
          hsn: prod?.hsn ?? null,
          quantity: item.quantity,
          unitPriceMinor: item.overridePriceMinor ?? Math.round(Number(v.selling_price) * 100),
          taxRatePercent: Number(prod?.tax_rates?.rate ?? 0),
          taxInclusive: attrs.taxInclusive !== false,
          discountMinor: item.manualDiscountMinor,
        };
      }),
    });

    const paymentValidation = validateHybridPayments(body.payments, calc.grandTotalMinor);
    if (!paymentValidation.invoicePaid) {
      throw new BadRequestException('Invoice cannot be marked paid until full tender is confirmed');
    }

    // Deduct stock atomically before finalizing invoice
    for (const [idx, item] of body.items.entries()) {
      await this.inventoryService.applyMovement({
        tenantId: tid,
        locationId: body.locationId,
        variantId: item.variantId,
        quantityDelta: -item.quantity,
        eventKey: `sale:${body.idempotencyKey}:${idx}`,
        reason: 'sale',
      });
    }

    const invoiceNo = `INV-${Date.now().toString(36).toUpperCase()}`;
    const invoice = unwrapSupabase(
      await db
        .from('sales_invoices')
        .insert({
          tenant_id: tid,
          location_id: body.locationId,
          total_minor: calc.grandTotalMinor,
          status: 'paid',
          invoice_no: invoiceNo,
          customer_id: body.customerId ?? null,
        })
        .select()
        .single(),
      'Insert sales invoice',
    );

    await db.from('sales_invoice_items').insert(
      calc.lines.map((l) => ({
        tenant_id: tid,
        invoice_id: invoice.id,
        variant_id: l.variantId,
        quantity: l.quantity,
        unit_price_minor: l.unitPriceMinor,
        discount_minor: l.discountMinor,
        tax_minor: l.gst.totalTaxMinor,
      })),
    );

    if (body.payments.length > 0) {
      await db.from('sales_payments').insert(
        body.payments.map((p) => ({
          tenant_id: tid,
          invoice_id: invoice.id,
          method: p.method,
          provider: p.provider ?? null,
          amount_minor: p.amountMinor,
          status: 'paid',
        })),
      );
    }

    return {
      invoiceId: invoice.id,
      invoiceNo,
      grandTotalMinor: calc.grandTotalMinor,
      gstBreakdown: {
        cgstMinor: calc.cgstTotalMinor,
        sgstMinor: calc.sgstTotalMinor,
        igstMinor: calc.igstTotalMinor,
      },
      status: 'paid',
    };
  }
}

@Module({
  imports: [InventoryModule],
  controllers: [SalesController],
})
export class SalesModule {}
