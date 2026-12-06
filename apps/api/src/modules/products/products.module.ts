import { Body, Controller, Get, Module, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedContext } from '@retail-erp/types';
import { CreateProductSchema } from '@retail-erp/validation';
import { z } from 'zod';
import { CurrentUser } from '../../common/current-user.decorator';
import { RequirePermissions } from '../../common/permissions.decorator';
import { SupabaseService } from '../../common/supabase.service';
import { resolveTenantId, unwrapSupabase } from '../../common/tenant-db.helper';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';

@ApiTags('Products')
@ApiBearerAuth()
@Controller('products')
export class ProductsController {
  constructor(private readonly supabaseService: SupabaseService) {}

  @Get()
  @RequirePermissions('catalog.products:view', 'pos.billing:view', 'inventory.stock:view')
  @ApiOperation({ summary: 'List products with variant SKUs and selling prices in minor units' })
  async list(@CurrentUser() user: AuthenticatedContext, @Query('search') search?: string) {
    const tid = resolveTenantId(user);
    const db = this.supabaseService.admin;
    let q = db
      .from('product_variants')
      .select('id, product_id, sku, selling_price, attributes, products(id, name, hsn, active, category_id, brand_id, tax_rate_id)')
      .eq('tenant_id', tid);
    if (search) {
      q = q.ilike('sku', `%${search}%`);
    }
    const rows = unwrapSupabase(await q, 'List products');
    return rows.map((v) => {
      const prod = v.products as unknown as {
        id?: string;
        name?: string;
        hsn?: string | null;
        active?: boolean;
      } | null;
      return {
        id: prod?.id ?? v.product_id,
        variantId: v.id,
        sku: v.sku,
        name: prod?.name ?? v.sku,
        hsn: prod?.hsn ?? null,
        sellingPriceMinor: Math.round(Number(v.selling_price) * 100),
        active: prod?.active ?? true,
        attributes: v.attributes,
      };
    });
  }

  @Post()
  @RequirePermissions('catalog.products:create')
  @ApiOperation({ summary: 'Create a product, primary variant SKU, and optional barcodes' })
  async create(
    @CurrentUser() user: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreateProductSchema)) body: z.infer<typeof CreateProductSchema>,
  ) {
    const tid = resolveTenantId(user);
    const db = this.supabaseService.admin;

    const product = unwrapSupabase(
      await db
        .from('products')
        .insert({
          tenant_id: tid,
          name: body.name,
          hsn: body.hsn ?? null,
          active: true,
          category_id: body.categoryId ?? null,
          brand_id: body.brandId ?? null,
          unit_id: body.unitId ?? null,
          tax_rate_id: body.taxRateId ?? null,
        })
        .select()
        .single(),
      'Create product',
    );

    const variant = unwrapSupabase(
      await db
        .from('product_variants')
        .insert({
          tenant_id: tid,
          product_id: product.id,
          sku: body.sku,
          selling_price: (body.sellingPriceMinor / 100).toFixed(2),
          attributes: {
            mrpMinor: body.mrpMinor ?? body.sellingPriceMinor,
            purchasePriceMinor: body.purchasePriceMinor ?? 0,
            wholesalePriceMinor: body.wholesalePriceMinor ?? 0,
            minStock: body.minStock,
            reorderLevel: body.reorderLevel,
            taxInclusive: body.taxInclusive,
          },
        })
        .select()
        .single(),
      'Create variant',
    );

    if (body.barcodes?.length) {
      await db.from('barcodes').insert(
        body.barcodes.map((barcode) => ({
          tenant_id: tid,
          barcode,
          variant_id: variant.id,
        })),
      );
    }

    return {
      id: product.id,
      variantId: variant.id,
      sku: variant.sku,
      name: product.name,
      hsn: product.hsn,
      sellingPriceMinor: body.sellingPriceMinor,
      active: true,
    };
  }

  @Patch(':id/status')
  @RequirePermissions('catalog.products:edit')
  @ApiOperation({ summary: 'Activate or deactivate a product' })
  async toggleStatus(
    @CurrentUser() user: AuthenticatedContext,
    @Param('id') id: string,
    @Body() body: { active: boolean },
  ) {
    const tid = resolveTenantId(user);
    return unwrapSupabase(
      await this.supabaseService.admin
        .from('products')
        .update({ active: Boolean(body.active) })
        .eq('tenant_id', tid)
        .eq('id', id)
        .select()
        .single(),
      'Update product status',
    );
  }
}

@Module({ controllers: [ProductsController] })
export class ProductsModule {}
