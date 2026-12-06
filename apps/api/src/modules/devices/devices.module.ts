import { Body, Controller, Get, Module, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedContext } from '@retail-erp/types';
import { z } from 'zod';
import { CurrentUser } from '../../common/current-user.decorator';
import { RequirePermissions } from '../../common/permissions.decorator';
import { SupabaseService } from '../../common/supabase.service';
import { resolveTenantId, unwrapSupabase } from '../../common/tenant-db.helper';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';

const RegisterDeviceSchema = z.object({
  registerId: z.string().uuid(),
  deviceKey: z.string().min(6).max(120),
});

@ApiTags('Devices')
@ApiBearerAuth()
@Controller('devices')
export class DevicesController {
  constructor(private readonly supabaseService: SupabaseService) {}

  @Get()
  @RequirePermissions('company.devices:view', 'sync.offline:create')
  @ApiOperation({ summary: 'List registered POS devices in tenant' })
  async list(@CurrentUser() user: AuthenticatedContext) {
    const tid = resolveTenantId(user);
    return unwrapSupabase(
      await this.supabaseService.admin.from('devices').select('*').eq('tenant_id', tid),
      'List devices',
    );
  }

  @Post()
  @RequirePermissions('company.devices:create')
  @ApiOperation({ summary: 'Register a POS device bound to a billing register' })
  async register(
    @CurrentUser() user: AuthenticatedContext,
    @Body(new ZodValidationPipe(RegisterDeviceSchema)) body: z.infer<typeof RegisterDeviceSchema>,
  ) {
    const tid = resolveTenantId(user);
    return unwrapSupabase(
      await this.supabaseService.admin
        .from('devices')
        .insert({
          tenant_id: tid,
          register_id: body.registerId,
          device_key: body.deviceKey,
          active: true,
        })
        .select()
        .single(),
      'Register device',
    );
  }

  @Patch(':id/status')
  @RequirePermissions('company.devices:edit')
  @ApiOperation({ summary: 'Enable or revoke an offline POS device' })
  async setStatus(
    @CurrentUser() user: AuthenticatedContext,
    @Param('id') id: string,
    @Body() body: { active: boolean },
  ) {
    const tid = resolveTenantId(user);
    return unwrapSupabase(
      await this.supabaseService.admin
        .from('devices')
        .update({ active: Boolean(body.active) })
        .eq('tenant_id', tid)
        .eq('id', id)
        .select()
        .single(),
      'Update device status',
    );
  }
}

@Module({ controllers: [DevicesController] })
export class DevicesModule {}
