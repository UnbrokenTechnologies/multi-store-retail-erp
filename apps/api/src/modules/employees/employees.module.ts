import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Module,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedContext } from '@retail-erp/types';
import { InviteEmployeeSchema } from '@retail-erp/validation';
import { z } from 'zod';
import { CurrentUser } from '../../common/current-user.decorator';
import { RequirePermissions } from '../../common/permissions.decorator';
import { SupabaseService } from '../../common/supabase.service';
import { resolveTenantId, unwrapSupabase } from '../../common/tenant-db.helper';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';

const ToggleActiveSchema = z.object({ active: z.boolean() });

@ApiTags('Employees')
@ApiBearerAuth()
@Controller('employees')
export class EmployeesController {
  constructor(private readonly supabaseService: SupabaseService) {}

  @Get()
  @RequirePermissions('company.employees:view')
  @ApiOperation({ summary: 'List employees in the active tenant' })
  async list(@CurrentUser() user: AuthenticatedContext) {
    const tid = resolveTenantId(user);
    const db = this.supabaseService.admin;
    const employees = unwrapSupabase(
      await db
        .from('employees')
        .select('id, employee_code, name, active, created_at, user_id')
        .eq('tenant_id', tid)
        .order('created_at', { ascending: false }),
      'List employees',
    );
    return employees;
  }

  @Post('invite')
  @RequirePermissions('company.employees:create')
  @ApiOperation({ summary: 'Invite or create an employee with role and location assignments' })
  async invite(
    @CurrentUser() user: AuthenticatedContext,
    @Body(new ZodValidationPipe(InviteEmployeeSchema)) body: z.infer<typeof InviteEmployeeSchema>,
  ) {
    const tid = resolveTenantId(user);
    const db = this.supabaseService.admin;

    for (const locId of body.locationIds) {
      if (!user.isPlatformAdmin && !user.locationIds.includes(locId)) {
        throw new ForbiddenException(`Cannot assign location ${locId} outside your scope`);
      }
    }

    const authRes = body.password
      ? await db.auth.admin.createUser({
          email: body.email,
          password: body.password,
          email_confirm: true,
        })
      : await db.auth.admin.inviteUserByEmail(body.email);

    if (authRes.error || !authRes.data.user) {
      throw new BadRequestException(
        authRes.error?.message ?? 'Unable to provision employee via Supabase Auth',
      );
    }

    const employee = unwrapSupabase(
      await db
        .from('employees')
        .insert({
          tenant_id: tid,
          user_id: authRes.data.user.id,
          employee_code: body.employeeCode,
          name: body.name,
          active: true,
        })
        .select()
        .single(),
      'Create employee',
    );

    await Promise.all([
      db.from('employee_roles').insert(
        body.roleIds.map((roleId) => ({
          tenant_id: tid,
          employee_id: employee.id,
          role_id: roleId,
        })),
      ),
      db.from('employee_locations').insert(
        body.locationIds.map((locationId) => ({
          tenant_id: tid,
          employee_id: employee.id,
          location_id: locationId,
        })),
      ),
      user.employeeId
        ? db.from('employee_logs').insert({
            tenant_id: tid,
            employee_id: user.employeeId,
            action: 'employee:invite',
            details: { targetEmployeeId: employee.id, employeeCode: body.employeeCode },
          })
        : Promise.resolve(),
    ]);

    return employee;
  }

  @Patch(':id/status')
  @RequirePermissions('company.employees:edit')
  @ApiOperation({ summary: 'Activate or deactivate an employee and revoke session access' })
  async toggleStatus(
    @CurrentUser() user: AuthenticatedContext,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(ToggleActiveSchema)) body: z.infer<typeof ToggleActiveSchema>,
  ) {
    const tid = resolveTenantId(user);
    if (user.employeeId === id) {
      throw new ForbiddenException('Cannot deactivate your own active session account');
    }
    const db = this.supabaseService.admin;
    const updated = unwrapSupabase(
      await db
        .from('employees')
        .update({ active: body.active })
        .eq('tenant_id', tid)
        .eq('id', id)
        .select()
        .single(),
      'Update employee status',
    );

    if (user.employeeId) {
      await db.from('employee_logs').insert({
        tenant_id: tid,
        employee_id: user.employeeId,
        action: body.active ? 'employee:activate' : 'employee:deactivate',
        details: { targetEmployeeId: id },
      });
    }

    return updated;
  }
}

@Module({ controllers: [EmployeesController] })
export class EmployeesModule {}
