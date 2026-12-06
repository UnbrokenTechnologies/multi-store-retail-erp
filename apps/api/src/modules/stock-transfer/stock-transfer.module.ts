import { BadRequestException, Body, Controller, Get, Module, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedContext } from '@retail-erp/types';
import { z } from 'zod';
import { CurrentUser } from '../../common/current-user.decorator';
import { RequirePermissions } from '../../common/permissions.decorator';
import { SupabaseService } from '../../common/supabase.service';
import { resolveLocationAccess, resolveTenantId, unwrapSupabase } from '../../common/tenant-db.helper';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { InventoryModule, InventoryService } from '../inventory/inventory.module';

const CreateTransferSchema = z.object({
  documentNo: z.string().min(2),
  sourceId: z.string().uuid(),
  destinationId: z.string().uuid(),
  items: z
    .array(
      z.object({
        variantId: z.string().uuid(),
        quantity: z.number().positive(),
        unitCostMinor: z.number().int().min(0).default(0),
      }),
    )
    .min(1),
});

const ReceiveTransferSchema = z.object({
  documentNo: z.string().min(2),
  items: z
    .array(
      z.object({
        variantId: z.string().uuid(),
        quantity: z.number().positive(),
      }),
    )
    .min(1),
});

@ApiTags('Stock Transfers')
@ApiBearerAuth()
@Controller('stock-transfers')
export class StockTransferController {
  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly inventoryService: InventoryService,
  ) {}

  @Get()
  @RequirePermissions('inventory.transfers:view')
  @ApiOperation({ summary: 'List stock transfers' })
  async list(@CurrentUser() user: AuthenticatedContext) {
    const tid = resolveTenantId(user);
    return unwrapSupabase(
      await this.supabaseService.admin.from('stock_transfers').select('*, stock_transfers_items(*)').eq('tenant_id', tid),
      'List stock transfers',
    );
  }

  @Post('dispatch')
  @RequirePermissions('inventory.transfers:create')
  @ApiOperation({ summary: 'Dispatch stock transfer from source location' })
  async dispatch(
    @CurrentUser() user: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreateTransferSchema)) body: z.infer<typeof CreateTransferSchema>,
  ) {
    if (body.sourceId === body.destinationId) {
      throw new BadRequestException('Source and destination locations must differ');
    }
    const tid = resolveTenantId(user);
    resolveLocationAccess(user, body.sourceId);
    const db = this.supabaseService.admin;

    const transfer = unwrapSupabase(
      await db
        .from('stock_transfers')
        .insert({
          tenant_id: tid,
          document_no: body.documentNo,
          source_id: body.sourceId,
          destination_id: body.destinationId,
          status: 'dispatched',
        })
        .select()
        .single(),
      'Create stock transfer',
    );

    await db.from('stock_transfers_items').insert(
      body.items.map((i) => ({
        tenant_id: tid,
        document_id: transfer.id,
        variant_id: i.variantId,
        quantity: i.quantity,
        unit_cost_minor: i.unitCostMinor,
      })),
    );

    for (const [idx, item] of body.items.entries()) {
      await this.inventoryService.applyMovement({
        tenantId: tid,
        locationId: body.sourceId,
        variantId: item.variantId,
        quantityDelta: -item.quantity,
        eventKey: `transfer-out:${transfer.id}:${idx}`,
        reason: 'transfer_out',
      });
    }

    return transfer;
  }

  @Post(':id/receive')
  @RequirePermissions('inventory.transfers:approve')
  @ApiOperation({ summary: 'Receive full or partial stock transfer at destination location' })
  async receive(
    @CurrentUser() user: AuthenticatedContext,
    @Param('id') transferId: string,
    @Body(new ZodValidationPipe(ReceiveTransferSchema)) body: z.infer<typeof ReceiveTransferSchema>,
  ) {
    const tid = resolveTenantId(user);
    const db = this.supabaseService.admin;
    const transfer = unwrapSupabase(
      await db.from('stock_transfers').select('*').eq('tenant_id', tid).eq('id', transferId).single(),
      'Find stock transfer',
    );
    resolveLocationAccess(user, transfer.destination_id as string);

    const receipt = unwrapSupabase(
      await db
        .from('transfer_receipts')
        .insert({
          tenant_id: tid,
          document_no: body.documentNo,
          transfer_id: transferId,
          status: 'received',
        })
        .select()
        .single(),
      'Create transfer receipt',
    );

    await db.from('transfer_receipt_items').insert(
      body.items.map((i) => ({
        tenant_id: tid,
        receipt_id: receipt.id,
        variant_id: i.variantId,
        quantity: i.quantity,
      })),
    );

    for (const [idx, item] of body.items.entries()) {
      await this.inventoryService.applyMovement({
        tenantId: tid,
        locationId: transfer.destination_id as string,
        variantId: item.variantId,
        quantityDelta: item.quantity,
        eventKey: `transfer-in:${receipt.id}:${idx}`,
        reason: 'transfer_in',
      });
    }

    await db.from('stock_transfers').update({ status: 'received' }).eq('tenant_id', tid).eq('id', transferId);
    return receipt;
  }
}

@Module({ imports: [InventoryModule], controllers: [StockTransferController] })
export class StockTransferModule {}
