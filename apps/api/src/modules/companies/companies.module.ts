import { Body, Controller, Get, Module, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedContext } from '@retail-erp/types';
import { CreateCompanySchema } from '@retail-erp/validation';
import { z } from 'zod';
import { CurrentUser } from '../../common/current-user.decorator';
import { RequirePermissions } from '../../common/permissions.decorator';
import { SupabaseService } from '../../common/supabase.service';
import { resolveTenantId, unwrapSupabase } from '../../common/tenant-db.helper';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';

@ApiTags('Companies')
@ApiBearerAuth()
@Controller('companies')
export class CompaniesController {
  constructor(private readonly supabaseService: SupabaseService) {}

  @Get()
  @RequirePermissions('company.profile:view')
  @ApiOperation({ summary: 'List companies within the active tenant' })
  async list(@CurrentUser() user: AuthenticatedContext, @Query('tenantId') tenantId?: string) {
    const tid = resolveTenantId(user, tenantId);
    return unwrapSupabase(
      await this.supabaseService.admin.from('companies').select('*').eq('tenant_id', tid),
      'List companies',
    );
  }

  @Post()
  @RequirePermissions('company.profile:create')
  @ApiOperation({ summary: 'Create a company under the active tenant' })
  async create(
    @CurrentUser() user: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreateCompanySchema)) body: z.infer<typeof CreateCompanySchema>,
    @Query('tenantId') tenantId?: string,
  ) {
    const tid = resolveTenantId(user, tenantId);
    return unwrapSupabase(
      await this.supabaseService.admin
        .from('companies')
        .insert({ tenant_id: tid, name: body.name, gstin: body.gstin ?? null })
        .select()
        .single(),
      'Create company',
    );
  }

  @Patch(':id')
  @RequirePermissions('company.profile:edit')
  @ApiOperation({ summary: 'Update company profile' })
  async update(
    @CurrentUser() user: AuthenticatedContext,
    @Param('id') id: string,
    @Body() body: { name?: string; gstin?: string },
  ) {
    const tid = resolveTenantId(user);
    return unwrapSupabase(
      await this.supabaseService.admin
        .from('companies')
        .update({ ...(body.name ? { name: body.name } : {}), ...(body.gstin !== undefined ? { gstin: body.gstin } : {}) })
        .eq('tenant_id', tid)
        .eq('id', id)
        .select()
        .single(),
      'Update company',
    );
  }
}

@Module({ controllers: [CompaniesController] })
export class CompaniesModule {}
