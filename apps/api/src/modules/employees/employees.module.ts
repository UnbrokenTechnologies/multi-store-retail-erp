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
import { isCompanyWideRole } from '@retail-erp/rbac';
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
  @ApiOperation({ summary: 'List company employees with role and store assignments' })
  async list(@CurrentUser() user: AuthenticatedContext) {
    const tid = resolveTenantId(user);
    const db = this.supabaseService.admin;
    const [empRes, empRolesRes, empLocsRes, rolesRes] = await Promise.all([
      db
        .from('employees')
        .select('id, employee_code, name, active, created_at, user_id')
        .eq('tenant_id', tid)
        .order('created_at', { ascending: false }),
      db.from('employee_roles').select('employee_id, role_id').eq('tenant_id', tid),
      db.from('employee_locations').select('employee_id, location_id').eq('tenant_id', tid),
      db.from('roles').select('id, name').eq('tenant_id', tid),
    ]);

    const employees = unwrapSupabase(empRes, 'List employees');
    const roleNameById = new Map((rolesRes.data ?? []).map((r) => [r.id as string, r.name as string]));

    return employees.map((e) => ({
      ...e,
      roles: (empRolesRes.data ?? [])
        .filter((er) => er.employee_id === e.id)
        .map((er) => roleNameById.get(er.role_id as string) ?? 'Unknown'),
      locationIds: (empLocsRes.data ?? [])
        .filter((el) => el.employee_id === e.id)
        .map((el) => el.location_id as string),
    }));
  }

  @Post('invite')
  @RequirePermissions('company.employees:create')
  @ApiOperation({ summary: 'Invite or create a company employee (public registration disabled)' })
  async invite(
    @CurrentUser() user: AuthenticatedContext,
    @Body(new ZodValidationPipe(InviteEmployeeSchema)) body: z.infer<typeof InviteEmployeeSchema>,
  ) {
    const tid = resolveTenantId(user);
    const db = this.supabaseService.admin;

    if (!isCompanyWideRole(user)) {
      for (const locId of body.locationIds) {
        if (!user.locationIds.includes(locId)) {
          throw new ForbiddenException(`Cannot assign store/location ${locId} outside your scope`);
        }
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
      db.from('employee_logs').insert({
        tenant_id: tid,
        employee_id: user.employeeId,
        action: 'employee:invite',
        details: {
          targetEmployeeId: employee.id,
          employeeCode: body.employeeCode,
          designation: body.designation ?? null,
          phone: body.phone ?? null,
        },
      }),
    ]);

    if (body.salaryStructure) {
      const existing = await db
        .from('settings')
        .select('value')
        .eq('tenant_id', tid)
        .eq('key', 'hr.salary_structures')
        .maybeSingle();
      const map = { ...((existing.data?.value ?? {}) as Record<string, unknown>) };
      map[employee.id as string] = {
        employeeId: employee.id,
        ...body.salaryStructure,
      };
      await db
        .from('settings')
        .upsert({ tenant_id: tid, key: 'hr.salary_structures', value: map }, { onConflict: 'tenant_id,key' });
    }

    return employee;
  }

  @Patch(':id/status')
  @RequirePermissions('company.employees:edit')
  @ApiOperation({ summary: 'Activate or deactivate an employee and revoke active sessions' })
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

    await db.from('employee_logs').insert({
      tenant_id: tid,
      employee_id: user.employeeId,
      action: body.active ? 'employee:activate' : 'employee:deactivate',
      details: { targetEmployeeId: id },
    });

    return updated;
  }

  @Post(':id/revoke-sessions')
  @RequirePermissions('company.employees:edit')
  @ApiOperation({ summary: 'Revoke all active auth sessions for an employee' })
  async revokeSessions(@CurrentUser() user: AuthenticatedContext, @Param('id') id: string) {
    const tid = resolveTenantId(user);
    const db = this.supabaseService.admin;
    const emp = unwrapSupabase(
      await db.from('employees').select('id, user_id').eq('tenant_id', tid).eq('id', id).single(),
      'Lookup employee',
    );

    if (emp.user_id) {
      await db.auth.admin.updateUserById(emp.user_id as string, {
        ban_duration: '1s',
      });
    }

    await db.from('employee_logs').insert({
      tenant_id: tid,
      employee_id: user.employeeId,
      action: 'employee:revoke_sessions',
      details: { targetEmployeeId: id },
    });

    return { ok: true, employeeId: id };
  }

  @Get(':id/logs')
  @RequirePermissions('company.employees:view')
  @ApiOperation({ summary: 'View employee activity and login history' })
  async getLogs(@CurrentUser() user: AuthenticatedContext, @Param('id') id: string) {
    const tid = resolveTenantId(user);
    return unwrapSupabase(
      await this.supabaseService.admin
        .from('employee_logs')
        .select('*')
        .eq('tenant_id', tid)
        .eq('employee_id', id)
        .order('created_at', { ascending: false })
        .limit(100),
      'Employee logs',
    );
  }
}

@Module({ controllers: [EmployeesController] })
export class EmployeesModule {}
