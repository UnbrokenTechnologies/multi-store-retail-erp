import { Body, Controller, Get, Module, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedContext } from '@retail-erp/types';
import { z } from 'zod';
import { CurrentUser } from '../../common/current-user.decorator';
import { RequirePermissions } from '../../common/permissions.decorator';
import { SupabaseService } from '../../common/supabase.service';
import { resolveTenantId, unwrapSupabase } from '../../common/tenant-db.helper';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';

const CreateWarehouseSchema = z.object({
  companyId: z.string().uuid(),
  name: z.string().min(2).max(120),
  code: z.string().min(2).max(32),
});

@ApiTags('Warehouses')
@ApiBearerAuth()
@Controller('warehouses')
export class WarehousesController {
  constructor(private readonly supabaseService: SupabaseService) {}

  @Get()
  @RequirePermissions('company.locations:view', 'inventory.stock:view')
  @ApiOperation({ summary: 'List authorized warehouses for tenant' })
  async list(@CurrentUser() user: AuthenticatedContext, @Query('tenantId') tenantId?: string) {
    const tid = resolveTenantId(user, tenantId);
    const rows = unwrapSupabase(
      await this.supabaseService.admin
        .from('warehouses')
        .select('id, code, location_id, company_id, created_at, locations(name, kind)')
        .eq('tenant_id', tid),
      'List warehouses',
    );
    if (user.isPlatformAdmin) return rows;
    return rows.filter((w) => user.locationIds.includes(w.location_id as string));
  }

  @Post()
  @RequirePermissions('company.locations:create')
  @ApiOperation({ summary: 'Create a warehouse and its backing inventory location' })
  async create(
    @CurrentUser() user: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreateWarehouseSchema)) body: z.infer<typeof CreateWarehouseSchema>,
  ) {
    const tid = resolveTenantId(user);
    const db = this.supabaseService.admin;
    const loc = unwrapSupabase(
      await db.from('locations').insert({ tenant_id: tid, name: body.name, kind: 'warehouse' }).select().single(),
      'Create warehouse location',
    );
    return unwrapSupabase(
      await db
        .from('warehouses')
        .insert({
          tenant_id: tid,
          company_id: body.companyId,
          location_id: loc.id,
          code: body.code,
        })
        .select()
        .single(),
      'Create warehouse',
    );
  }
}

@Module({ controllers: [WarehousesController] })
export class WarehousesModule {}
