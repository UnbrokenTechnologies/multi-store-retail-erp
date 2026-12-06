import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Module,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { calculateInvoiceTotals } from '@retail-erp/billing-engine';
import { validateHybridPayments } from '@retail-erp/payment-engine';
import { isCompanyWideRole } from '@retail-erp/rbac';
import { formatFinancialYearInvoiceNo } from '@retail-erp/tax-engine';
import type { AuthenticatedContext } from '@retail-erp/types';
import { CreatePosInvoiceSchema } from '@retail-erp/validation';
import { z } from 'zod';
import { CurrentUser } from '../../common/current-user.decorator';
import { RequirePermissions } from '../../common/permissions.decorator';
import { SupabaseService } from '../../common/supabase.service';
import {
  resolveLocationAccess,
  resolveRegisterAccess,
  resolveTenantId,
  unwrapSupabase,
} from '../../common/tenant-db.helper';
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
  @ApiOperation({ summary: 'List sales invoices scoped by authorized store/location' })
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
    } else if (!isCompanyWideRole(user) && user.locationIds.length > 0) {
      q = q.in('location_id', user.locationIds);
    }
    return unwrapSupabase(await q, 'List sales invoices');
  }

  @Get(':id')
  @RequirePermissions('pos.billing:view')
  @ApiOperation({ summary: 'Get single sales invoice with line items and payments' })
  async getOne(@CurrentUser() user: AuthenticatedContext, @Param('id') id: string) {
    const tid = resolveTenantId(user);
    const inv = unwrapSupabase(
      await this.supabaseService.admin
        .from('sales_invoices')
        .select('*, sales_invoice_items(*), sales_payments(*)')
        .eq('tenant_id', tid)
        .eq('id', id)
        .single(),
      'Get sales invoice',
    );
    resolveLocationAccess(user, inv.location_id as string);
    return inv;
  }

  @Post()
  @RequirePermissions('pos.billing:create')
  @ApiOperation({
    summary:
      'Enforce discount/price-override RBAC, validate store pricing/GST/stock, verify split payments, and post invoice idempotently',
  })
  async create(
    @CurrentUser() user: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreatePosInvoiceSchema))
    body: z.infer<typeof CreatePosInvoiceSchema>,
  ) {
    const tid = resolveTenantId(user);
    resolveLocationAccess(user, body.locationId);
    if (body.registerId) {
      resolveRegisterAccess(user, body.registerId);
    }

    // Server-side RBAC enforcement for manual discounts & price overrides
    const hasManualDiscount =
      body.cartDiscountMinor > 0 || body.items.some((i) => i.manualDiscountMinor > 0);
    if (
      hasManualDiscount &&
      !isCompanyWideRole(user) &&
      !user.permissions.includes('pos.billing:apply_discount')
    ) {
      throw new ForbiddenException('Missing permission pos.billing:apply_discount');
    }

    const hasPriceOverride = body.items.some((i) => i.overridePriceMinor !== undefined);
    if (
      hasPriceOverride &&
      !isCompanyWideRole(user) &&
      !user.permissions.includes('pos.billing:override_price')
    ) {
      throw new ForbiddenException('Missing permission pos.billing:override_price');
    }

    const db = this.supabaseService.admin;

    // Idempotency guard BEFORE deducting stock: check if first sale movement already exists
    const firstEventKey = `sale:${body.idempotencyKey}:0`;
    const { data: existingMove } = await db
      .from('stock_movements')
      .select('created_at')
      .eq('tenant_id', tid)
      .eq('event_key', firstEventKey)
      .maybeSingle();
    if (existingMove) {
      const { data: recentInvoices } = await db
        .from('sales_invoices')
        .select('*, sales_invoice_items(*), sales_payments(*)')
        .eq('tenant_id', tid)
        .eq('location_id', body.locationId)
        .order('created_at', { ascending: false })
        .limit(5);
      if (recentInvoices && recentInvoices.length > 0) {
        const dupInv = recentInvoices[0];
        return {
          duplicate: true,
          invoiceId: dupInv.id,
          invoiceNo: dupInv.invoice_no,
          grandTotalMinor: dupInv.total_minor,
          status: dupInv.status,
          invoice: dupInv,
        };
      }
    }

    const variantIds = body.items.map((i) => i.variantId);
    const [variantsRes, overrideRes, storeRes, companyRes] = await Promise.all([
      db
        .from('product_variants')
        .select('id, sku, selling_price, attributes, products(name, hsn, tax_rates(rate))')
        .eq('tenant_id', tid)
        .in('id', variantIds),
      db
        .from('settings')
        .select('value')
        .eq('tenant_id', tid)
        .eq('key', `store.overrides.${body.locationId}`)
        .maybeSingle(),
      db
        .from('stores')
        .select('code')
        .eq('tenant_id', tid)
        .eq('location_id', body.locationId)
        .maybeSingle(),
      db
        .from('settings')
        .select('value')
        .eq('tenant_id', tid)
        .eq('key', 'company.profile')
        .maybeSingle(),
    ]);

    const variants = unwrapSupabase(variantsRes, 'Fetch invoice variants');
    const overrideMap = (overrideRes.data?.value ?? {}) as Record<
      string,
      { available?: boolean; sellingPriceMinor?: number | null }
    >;
    const companyProfile = (companyRes.data?.value ?? {}) as {
      stateCode?: string;
      invoicePrefix?: string;
      financialYearStartMonth?: number;
    };

    const variantMap = new Map(variants.map((v) => [v.id as string, v]));
    const calc = calculateInvoiceTotals({
      invoiceType: body.invoiceType,
      sellerStateCode: companyProfile.stateCode ?? '27',
      placeOfSupplyStateCode: body.placeOfSupply ?? companyProfile.stateCode ?? '27',
      cartDiscountMinor: body.cartDiscountMinor,
      enableRoundOff: true,
      lines: body.items.map((item) => {
        const v = variantMap.get(item.variantId);
        if (!v) throw new BadRequestException(`Unknown variant ${item.variantId}`);
        const storeOverride = overrideMap[item.variantId];
        if (storeOverride && storeOverride.available === false) {
          throw new BadRequestException(`Product ${v.sku} is disabled for sale at this store`);
        }
        const prod = v.products as unknown as {
          name?: string;
          hsn?: string | null;
          tax_rates?: { rate?: number } | null;
        } | null;
        const attrs = (v.attributes ?? {}) as Record<string, unknown>;
        const storeOrCatalogPriceMinor =
          storeOverride?.sellingPriceMinor ?? Math.round(Number(v.selling_price) * 100);
        return {
          variantId: item.variantId,
          sku: v.sku as string,
          name: prod?.name ?? (v.sku as string),
          hsn: prod?.hsn ?? null,
          quantity: item.quantity,
          unitPriceMinor: item.overridePriceMinor ?? storeOrCatalogPriceMinor,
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

    // Deduct stock atomically for all items; compensate on failure
    const deducted: Array<{ variantId: string; quantity: number; idx: number }> = [];
    try {
      for (const [idx, item] of body.items.entries()) {
        await this.inventoryService.applyMovement({
          tenantId: tid,
          locationId: body.locationId,
          variantId: item.variantId,
          quantityDelta: -item.quantity,
          eventKey: `sale:${body.idempotencyKey}:${idx}`,
          reason: 'sale',
        });
        deducted.push({ variantId: item.variantId, quantity: item.quantity, idx });
      }
    } catch (err) {
      for (const d of deducted) {
        await this.inventoryService.applyMovement({
          tenantId: tid,
          locationId: body.locationId,
          variantId: d.variantId,
          quantityDelta: d.quantity,
          eventKey: `sale-rollback:${body.idempotencyKey}:${d.idx}`,
          reason: 'inward',
          allowNegative: true,
        });
      }
      throw err;
    }

    // Generate sequential FY invoice number per register when registerId is provided
    let invoiceNo = `INV-${Date.now().toString(36).toUpperCase()}`;
    const targetRegId = body.registerId || user.registerIds[0];
    if (targetRegId) {
      const { data: seqRow } = await db
        .from('document_sequences')
        .select('id, next_value')
        .eq('tenant_id', tid)
        .eq('register_id', targetRegId)
        .eq('document_type', 'sales_invoice')
        .maybeSingle();
      const seqNum = Number(seqRow?.next_value ?? 1);
      await db.from('document_sequences').upsert(
        {
          tenant_id: tid,
          register_id: targetRegId,
          document_type: 'sales_invoice',
          next_value: seqNum + 1,
        },
        { onConflict: 'tenant_id,register_id,document_type' },
      );
      invoiceNo = formatFinancialYearInvoiceNo({
        prefix: companyProfile.invoicePrefix ?? 'INV',
        storeCode: (storeRes.data?.code as string) ?? 'STR',
        registerCode: targetRegId.slice(0, 4).toUpperCase(),
        sequenceNumber: seqNum,
        fyStartMonth: companyProfile.financialYearStartMonth ?? 4,
      });
    }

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

    await db.from('activity_logs').insert({
      tenant_id: tid,
      employee_id: user.employeeId,
      action: 'pos:invoice:post',
      details: {
        invoiceId: invoice.id,
        invoiceNo,
        totalMinor: calc.grandTotalMinor,
        locationId: body.locationId,
      },
    });

    return {
      invoiceId: invoice.id,
      invoiceNo,
      grandTotalMinor: calc.grandTotalMinor,
      status: invoice.status,
      invoice,
      calculation: calc,
    };
  }
}

@Module({
  imports: [InventoryModule],
  controllers: [SalesController],
})
export class SalesModule {}
