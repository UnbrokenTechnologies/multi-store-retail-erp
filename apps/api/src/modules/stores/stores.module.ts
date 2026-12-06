import { Body, Controller, Get, Module, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedContext } from '@retail-erp/types';
import { z } from 'zod';
import { CurrentUser } from '../../common/current-user.decorator';
import { RequirePermissions } from '../../common/permissions.decorator';
import { SupabaseService } from '../../common/supabase.service';
import { resolveTenantId, unwrapSupabase } from '../../common/tenant-db.helper';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';

const CreateStoreSchema = z.object({
  companyId: z.string().uuid(),
  name: z.string().min(2).max(120),
  code: z.string().min(2).max(32),
});

@ApiTags('Stores')
@ApiBearerAuth()
@Controller('stores')
export class StoresController {
  constructor(private readonly supabaseService: SupabaseService) {}

  @Get()
  @RequirePermissions('company.locations:view', 'pos.billing:view', 'inventory.stock:view')
  @ApiOperation({ summary: 'List authorized stores for tenant' })
  async list(@CurrentUser() user: AuthenticatedContext, @Query('tenantId') tenantId?: string) {
    const tid = resolveTenantId(user, tenantId);
    const stores = unwrapSupabase(
      await this.supabaseService.admin
        .from('stores')
        .select('id, code, location_id, company_id, created_at, locations(name, kind)')
        .eq('tenant_id', tid),
      'List stores',
    );
    if (user.isPlatformAdmin) return stores;
    return stores.filter((s) => user.locationIds.includes(s.location_id as string));
  }

  @Post()
  @RequirePermissions('company.locations:create')
  @ApiOperation({ summary: 'Create a store and its backing inventory location' })
  async create(
    @CurrentUser() user: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreateStoreSchema)) body: z.infer<typeof CreateStoreSchema>,
  ) {
    const tid = resolveTenantId(user);
    const db = this.supabaseService.admin;
    const loc = unwrapSupabase(
      await db.from('locations').insert({ tenant_id: tid, name: body.name, kind: 'store' }).select().single(),
      'Create store location',
    );
    return unwrapSupabase(
      await db
        .from('stores')
        .insert({
          tenant_id: tid,
          company_id: body.companyId,
          location_id: loc.id,
          code: body.code,
        })
        .select()
        .single(),
      'Create store',
    );
  }
}

@Module({ controllers: [StoresController] })
export class StoresModule {}
