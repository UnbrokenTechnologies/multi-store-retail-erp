import { Body, Controller, ForbiddenException, Get, Module, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedContext } from '@retail-erp/types';
import { validateRoleAssignmentScope } from '@retail-erp/rbac';
import { CreateRoleSchema } from '@retail-erp/validation';
import { z } from 'zod';
import { CurrentUser } from '../../common/current-user.decorator';
import { RequirePermissions } from '../../common/permissions.decorator';
import { SupabaseService } from '../../common/supabase.service';
import { resolveTenantId, unwrapSupabase } from '../../common/tenant-db.helper';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';

@ApiTags('Roles')
@ApiBearerAuth()
@Controller('roles')
export class RolesController {
  constructor(private readonly supabaseService: SupabaseService) {}

  @Get()
  @RequirePermissions('company.roles:view', 'company.employees:view')
  @ApiOperation({ summary: 'List roles and mapped permissions in tenant' })
  async list(@CurrentUser() user: AuthenticatedContext) {
    const tid = resolveTenantId(user);
    return unwrapSupabase(
      await this.supabaseService.admin.from('roles').select('id, name, created_at').eq('tenant_id', tid),
      'List roles',
    );
  }

  @Post()
  @RequirePermissions('company.roles:create')
  @ApiOperation({ summary: 'Create a custom role within actor permission scope' })
  async create(
    @CurrentUser() user: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreateRoleSchema)) body: z.infer<typeof CreateRoleSchema>,
  ) {
    const tid = resolveTenantId(user);
    if (body.name === 'SaaS Super Admin' || body.name === 'Company Administrator') {
      throw new ForbiddenException('Cannot overwrite protected system role');
    }

    try {
      validateRoleAssignmentScope(user.permissions, body.permissionCodes, user.isPlatformAdmin);
    } catch (err) {
      throw new ForbiddenException(err instanceof Error ? err.message : 'Invalid role permissions');
    }

    const db = this.supabaseService.admin;
    const role = unwrapSupabase(
      await db.from('roles').insert({ tenant_id: tid, name: body.name }).select().single(),
      'Create role',
    );

    const existingPerms = unwrapSupabase(
      await db.from('permissions').select('id, code').eq('tenant_id', tid).in('code', body.permissionCodes),
      'Lookup permissions',
    );
    const existingByCode = new Map(existingPerms.map((p) => [p.code as string, p.id as string]));
    const missingCodes = body.permissionCodes.filter((c) => !existingByCode.has(c));

    if (missingCodes.length > 0) {
      const inserted = unwrapSupabase(
        await db
          .from('permissions')
          .insert(missingCodes.map((code) => ({ tenant_id: tid, code })))
          .select('id, code'),
        'Insert missing permissions',
      );
      for (const p of inserted) existingByCode.set(p.code as string, p.id as string);
    }

    await db.from('role_permissions').insert(
      body.permissionCodes.map((code) => ({
        tenant_id: tid,
        role_id: role.id,
        permission_id: existingByCode.get(code),
      })),
    );

    return role;
  }
}

@Module({ controllers: [RolesController] })
export class RolesModule {}
