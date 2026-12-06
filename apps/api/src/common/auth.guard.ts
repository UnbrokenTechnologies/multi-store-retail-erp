import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { buildAuthenticatedContext } from '@retail-erp/auth';
import { COMPANY_WIDE_ROLES, DEFAULT_ROLE_PERMISSIONS } from '@retail-erp/rbac';
import { IS_PUBLIC_KEY } from './permissions.decorator';
import { SingleCompanyService } from './single-company.service';
import { SupabaseService } from './supabase.service';
import { bindInternalTenant } from './tenant-db.helper';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly supabaseService: SupabaseService,
    private readonly singleCompanyService: SingleCompanyService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<{
      headers: Record<string, string | undefined>;
      user?: unknown;
      accessToken?: string;
    }>();

    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      throw new UnauthorizedException('Missing Bearer token');
    }

    if (!this.supabaseService.isConfigured) {
      throw new UnauthorizedException('Supabase authentication is not configured');
    }

    let userId: string;
    let email = '';
    try {
      const claims = await this.supabaseService.tokenVerifier.verifyAccessToken(token);
      userId = claims.sub;
      email = claims.email ?? '';
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    const binding = await this.singleCompanyService.getBinding();
    const tenantId = binding.internalTenantId;
    const db = this.supabaseService.admin;

    const { data: emp, error: empErr } = await db
      .from('employees')
      .select('id, tenant_id, name, employee_code, active')
      .eq('tenant_id', tenantId)
      .eq('user_id', userId)
      .eq('active', true)
      .maybeSingle();

    if (empErr) {
      throw new UnauthorizedException('Failed to resolve employee identity');
    }
    if (!emp) {
      throw new ForbiddenException('Active company employee profile required');
    }

    const [{ data: empRoles }, { data: empLocs }] = await Promise.all([
      db.from('employee_roles').select('role_id').eq('tenant_id', tenantId).eq('employee_id', emp.id),
      db.from('employee_locations').select('location_id').eq('tenant_id', tenantId).eq('employee_id', emp.id),
    ]);

    const roleIds = (empRoles ?? []).map((r) => r.role_id as string);
    let locationIds = (empLocs ?? []).map((l) => l.location_id as string);

    let roleNames: string[] = [];
    let permissionCodes: string[] = [];

    if (roleIds.length > 0) {
      const [{ data: roles }, { data: rolePerms }] = await Promise.all([
        db.from('roles').select('id, name').eq('tenant_id', tenantId).in('id', roleIds),
        db.from('role_permissions').select('permission_id').eq('tenant_id', tenantId).in('role_id', roleIds),
      ]);
      roleNames = (roles ?? []).map((r) => r.name as string);
      const permIds = (rolePerms ?? []).map((rp) => rp.permission_id as string);
      if (permIds.length > 0) {
        const { data: perms } = await db
          .from('permissions')
          .select('code')
          .eq('tenant_id', tenantId)
          .in('id', permIds);
        permissionCodes = [
          ...new Set(
            (perms ?? [])
              .map((p) => p.code as string)
              .filter((code) => !code.startsWith('platform.') && !code.startsWith('reports.saas')),
          ),
        ];
      }
    }

    const defaultPermissionCodes = roleNames.flatMap(
      (roleName) =>
        DEFAULT_ROLE_PERMISSIONS[roleName as keyof typeof DEFAULT_ROLE_PERMISSIONS] ?? [],
    );
    if (defaultPermissionCodes.length > 0) {
      permissionCodes = [...new Set([...permissionCodes, ...defaultPermissionCodes])];
    }

    const isCompanyWide = roleNames.some((r) => COMPANY_WIDE_ROLES.has(r));
    if (isCompanyWide) {
      const { data: allLocs } = await db.from('locations').select('id').eq('tenant_id', tenantId);
      locationIds = [...new Set([...locationIds, ...(allLocs ?? []).map((l) => l.id as string)])];
    }

    let storeIds: string[] = [];
    let warehouseIds: string[] = [];
    let registerIds: string[] = [];

    if (locationIds.length > 0) {
      const [{ data: stores }, { data: warehouses }, { data: registers }] = await Promise.all([
        db
          .from('stores')
          .select('id')
          .eq('tenant_id', tenantId)
          .eq('company_id', binding.companyId)
          .in('location_id', locationIds),
        db
          .from('warehouses')
          .select('id')
          .eq('tenant_id', tenantId)
          .eq('company_id', binding.companyId)
          .in('location_id', locationIds),
        db.from('registers').select('id').eq('tenant_id', tenantId).in('location_id', locationIds),
      ]);
      storeIds = (stores ?? []).map((s) => s.id as string);
      warehouseIds = (warehouses ?? []).map((w) => w.id as string);
      registerIds = (registers ?? []).map((r) => r.id as string);
    }

    const authCtx = buildAuthenticatedContext({
      userId,
      email,
      employeeId: emp.id as string,
      employeeName: emp.name as string,
      employeeCode: emp.employee_code as string,
      companyId: binding.companyId,
      companyName: binding.companyName,
      roles: roleNames,
      permissions: permissionCodes,
      locationIds,
      storeIds,
      warehouseIds,
      registerIds,
    });

    bindInternalTenant(authCtx, tenantId);
    req.accessToken = token;
    req.user = authCtx;
    return true;
  }
}
