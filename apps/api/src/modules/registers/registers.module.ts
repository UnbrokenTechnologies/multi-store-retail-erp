import { Body, Controller, Get, Module, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedContext } from '@retail-erp/types';
import { z } from 'zod';
import { CurrentUser } from '../../common/current-user.decorator';
import { RequirePermissions } from '../../common/permissions.decorator';
import { SupabaseService } from '../../common/supabase.service';
import { resolveLocationAccess, resolveTenantId, unwrapSupabase } from '../../common/tenant-db.helper';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';

const CreateRegisterSchema = z.object({
  locationId: z.string().uuid(),
  code: z.string().min(2).max(32),
});

@ApiTags('Registers')
@ApiBearerAuth()
@Controller('registers')
export class RegistersController {
  constructor(private readonly supabaseService: SupabaseService) {}

  @Get()
  @RequirePermissions('company.locations:view', 'pos.billing:view')
  @ApiOperation({ summary: 'List billing registers/counters' })
  async list(@CurrentUser() user: AuthenticatedContext, @Query('locationId') locationId?: string) {
    const tid = resolveTenantId(user);
    let q = this.supabaseService.admin.from('registers').select('*').eq('tenant_id', tid);
    if (locationId) {
      resolveLocationAccess(user, locationId);
      q = q.eq('location_id', locationId);
    }
    return unwrapSupabase(await q, 'List registers');
  }

  @Post()
  @RequirePermissions('company.locations:create')
  @ApiOperation({ summary: 'Create a billing counter register' })
  async create(
    @CurrentUser() user: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreateRegisterSchema)) body: z.infer<typeof CreateRegisterSchema>,
  ) {
    const tid = resolveTenantId(user);
    resolveLocationAccess(user, body.locationId);
    return unwrapSupabase(
      await this.supabaseService.admin
        .from('registers')
        .insert({ tenant_id: tid, location_id: body.locationId, code: body.code })
        .select()
        .single(),
      'Create register',
    );
  }
}

@Module({ controllers: [RegistersController] })
export class RegistersModule {}
