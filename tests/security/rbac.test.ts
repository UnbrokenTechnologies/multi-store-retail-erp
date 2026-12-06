import { describe, expect, it } from 'vitest';
import {
  assertLocationAccess,
  assertPermission,
  assertTenantScope,
  AuthorizationError,
  DEFAULT_ROLE_PERMISSIONS,
  validateRoleAssignmentScope,
} from '../../packages/rbac/src/index';
import type { AuthenticatedContext } from '../../packages/types/src/index';

const cashierCtx: AuthenticatedContext = {
  userId: 'u1',
  email: 'cashier@demo.local',
  isPlatformAdmin: false,
  employeeId: 'e1',
  employeeName: 'Demo Cashier',
  employeeCode: 'CSH01',
  tenantId: 'tenant-a',
  tenantName: 'Demo A',
  roles: ['Cashier'],
  permissions: DEFAULT_ROLE_PERMISSIONS.Cashier,
  companyIds: ['c1'],
  locationIds: ['store-1'],
  storeIds: ['s1'],
  warehouseIds: [],
  allowedApps: ['retail-pos'],
};

describe('RBAC & Tenant Isolation Guards', () => {
  it('blocks cross-tenant access', () => {
    expect(assertTenantScope(cashierCtx, 'tenant-a')).toBe('tenant-a');
    expect(() => assertTenantScope(cashierCtx, 'tenant-b')).toThrow(AuthorizationError);
  });

  it('enforces location and action permissions', () => {
    expect(() => assertLocationAccess(cashierCtx, 'store-1')).not.toThrow();
    expect(() => assertLocationAccess(cashierCtx, 'warehouse-1')).toThrow(AuthorizationError);
    expect(() => assertPermission(cashierCtx, 'pos.billing:create')).not.toThrow();
    expect(() => assertPermission(cashierCtx, 'inventory.adjustments:approve')).toThrow(
      AuthorizationError,
    );
  });

  it('prevents privilege escalation in custom roles', () => {
    expect(() =>
      validateRoleAssignmentScope(
        DEFAULT_ROLE_PERMISSIONS['Company Administrator'],
        ['platform.tenants:view'],
        false,
      ),
    ).toThrow(AuthorizationError);
  });
});
