import { Body, Controller, Get, Module, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { isCompanyWideRole } from '@retail-erp/rbac';
import type { AuthenticatedContext } from '@retail-erp/types';
import { z } from 'zod';
import { CurrentUser } from '../../common/current-user.decorator';
import { RequirePermissions } from '../../common/permissions.decorator';
import { SupabaseService } from '../../common/supabase.service';
import { resolveCompanyId, resolveTenantId, unwrapSupabase } from '../../common/tenant-db.helper';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';

const CreateWarehouseSchema = z.object({
  name: z.string().min(2).max(120),
  code: z.string().min(2).max(32),
});

@ApiTags('Warehouses (Optional Stockrooms)')
@ApiBearerAuth()
@Controller('warehouses')
export class WarehousesController {
  constructor(private readonly supabaseService: SupabaseService) {}

  @Get()
  @RequirePermissions('company.locations:view', 'inventory.stock:view')
  @ApiOperation({ summary: 'List authorized warehouses/stockrooms' })
  async list(@CurrentUser() user: AuthenticatedContext) {
    const tid = resolveTenantId(user);
    const cid = resolveCompanyId(user);
    const rows = unwrapSupabase(
      await this.supabaseService.admin
        .from('warehouses')
        .select('id, code, location_id, company_id, created_at, locations(name, kind)')
        .eq('tenant_id', tid)
        .eq('company_id', cid),
      'List warehouses',
    );
    if (isCompanyWideRole(user)) return rows;
    return rows.filter((w) => user.locationIds.includes(w.location_id as string));
  }

  @Post()
  @RequirePermissions('company.locations:create')
  @ApiOperation({ summary: 'Create an optional warehouse or stockroom' })
  async create(
    @CurrentUser() user: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreateWarehouseSchema)) body: z.infer<typeof CreateWarehouseSchema>,
  ) {
    const tid = resolveTenantId(user);
    const cid = resolveCompanyId(user);
    const db = this.supabaseService.admin;
    const loc = unwrapSupabase(
      await db
        .from('locations')
        .insert({ tenant_id: tid, name: body.name, kind: 'warehouse' })
        .select()
        .single(),
      'Create warehouse location',
    );
    return unwrapSupabase(
      await db
        .from('warehouses')
        .insert({
          tenant_id: tid,
          company_id: cid,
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
