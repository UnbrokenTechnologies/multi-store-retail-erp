import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { buildAuthenticatedContext } from '@retail-erp/auth';
import { DEFAULT_ROLE_PERMISSIONS } from '@retail-erp/rbac';
import { IS_PUBLIC_KEY } from './permissions.decorator';
import { SupabaseService } from './supabase.service';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly supabaseService: SupabaseService,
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

    const admin = this.supabaseService.admin;

    // Check platform_admins table first
    const { data: platformAdmin } = await admin
      .from('platform_admins')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle();

    if (platformAdmin) {
      const requestedTenantHeader = req.headers['x-tenant-id'];
      const selectedTenantId =
        typeof requestedTenantHeader === 'string' &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          requestedTenantHeader.trim(),
        )
          ? requestedTenantHeader.trim()
          : null;

      let selectedTenantName = 'Platform';
      let selectedLocationIds: string[] = [];
      let selectedStoreIds: string[] = [];
      let selectedWarehouseIds: string[] = [];
      let selectedCompanyIds: string[] = [];

      if (selectedTenantId) {
        const [{ data: tRow }, { data: locs }, { data: stRows }, { data: whRows }] = await Promise.all([
          admin.from('tenants').select('name').eq('id', selectedTenantId).maybeSingle(),
          admin.from('locations').select('id').eq('tenant_id', selectedTenantId),
          admin.from('stores').select('id, company_id').eq('tenant_id', selectedTenantId),
          admin.from('warehouses').select('id, company_id').eq('tenant_id', selectedTenantId),
        ]);
        if (tRow) {
          selectedTenantName = tRow.name as string;
          selectedLocationIds = (locs ?? []).map((l) => l.id as string);
          selectedStoreIds = (stRows ?? []).map((s) => s.id as string);
          selectedWarehouseIds = (whRows ?? []).map((w) => w.id as string);
          selectedCompanyIds = [
            ...new Set([
              ...(stRows ?? []).map((s) => s.company_id as string),
              ...(whRows ?? []).map((w) => w.company_id as string),
            ]),
          ];
        }
      }

      req.accessToken = token;
      req.user = buildAuthenticatedContext({
        userId,
        email,
        isPlatformAdmin: true,
        employeeId: null,
        employeeName: email || 'SaaS Super Admin',
        employeeCode: 'PLATFORM',
        tenantId: selectedTenantId,
        tenantName: selectedTenantName,
        roles: ['SaaS Super Admin'],
        permissions: [],
        companyIds: selectedCompanyIds,
        locationIds: selectedLocationIds,
        storeIds: selectedStoreIds,
        warehouseIds: selectedWarehouseIds,
      });
      return true;
    }

    // Resolve active employee membership
    const { data: employeeRows, error: empErr } = await admin
      .from('employees')
      .select('id, tenant_id, name, employee_code, active')
      .eq('user_id', userId)
      .eq('active', true);

    if (empErr) {
      throw new UnauthorizedException('Failed to resolve employee identity');
    }
    if (!employeeRows || employeeRows.length !== 1) {
      throw new ForbiddenException('Exactly one active employee membership is required');
    }

    const emp = employeeRows[0];
    const tenantId = emp.tenant_id as string;

    const [{ data: tenant }, { data: empRoles }, { data: empLocs }] = await Promise.all([
      admin.from('tenants').select('name').eq('id', tenantId).maybeSingle(),
      admin
        .from('employee_roles')
        .select('role_id')
        .eq('tenant_id', tenantId)
        .eq('employee_id', emp.id),
      admin
        .from('employee_locations')
        .select('location_id')
        .eq('tenant_id', tenantId)
        .eq('employee_id', emp.id),
    ]);

    const roleIds = (empRoles ?? []).map((r) => r.role_id as string);
    const locationIds = (empLocs ?? []).map((l) => l.location_id as string);

    let roleNames: string[] = [];
    let permissionCodes: string[] = [];

    if (roleIds.length > 0) {
      const [{ data: roles }, { data: rolePerms }] = await Promise.all([
        admin.from('roles').select('id, name').eq('tenant_id', tenantId).in('id', roleIds),
        admin
          .from('role_permissions')
          .select('permission_id')
          .eq('tenant_id', tenantId)
          .in('role_id', roleIds),
      ]);
      roleNames = (roles ?? []).map((r) => r.name as string);
      const permIds = (rolePerms ?? []).map((rp) => rp.permission_id as string);
      if (permIds.length > 0) {
        const { data: perms } = await admin
          .from('permissions')
          .select('code')
          .eq('tenant_id', tenantId)
          .in('id', permIds);
        permissionCodes = [...new Set((perms ?? []).map((p) => p.code as string))];
      }
    }

    const defaultPermissionCodes = roleNames.flatMap(
      (roleName) =>
        DEFAULT_ROLE_PERMISSIONS[roleName as keyof typeof DEFAULT_ROLE_PERMISSIONS] ?? [],
    );
    if (defaultPermissionCodes.length > 0) {
      permissionCodes = [...new Set([...permissionCodes, ...defaultPermissionCodes])];
    }

    let storeIds: string[] = [];
    let warehouseIds: string[] = [];
    let companyIds: string[] = [];

    if (locationIds.length > 0) {
      const [{ data: stores }, { data: warehouses }] = await Promise.all([
        admin
          .from('stores')
          .select('id, company_id')
          .eq('tenant_id', tenantId)
          .in('location_id', locationIds),
        admin
          .from('warehouses')
          .select('id, company_id')
          .eq('tenant_id', tenantId)
          .in('location_id', locationIds),
      ]);
      storeIds = (stores ?? []).map((s) => s.id as string);
      warehouseIds = (warehouses ?? []).map((w) => w.id as string);
      companyIds = [
        ...new Set([
          ...(stores ?? []).map((s) => s.company_id as string),
          ...(warehouses ?? []).map((w) => w.company_id as string),
        ]),
      ];
    }

    req.accessToken = token;
    req.user = buildAuthenticatedContext({
      userId,
      email,
      isPlatformAdmin: false,
      employeeId: emp.id as string,
      employeeName: emp.name as string,
      employeeCode: emp.employee_code as string,
      tenantId,
      tenantName: (tenant?.name as string) ?? null,
      roles: roleNames,
      permissions: permissionCodes,
      companyIds,
      locationIds,
      storeIds,
      warehouseIds,
    });

    return true;
  }
}
