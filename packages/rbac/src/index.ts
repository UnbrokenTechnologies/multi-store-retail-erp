import type {
  AppCode,
  AuthenticatedContext,
  DefaultRoleName,
  PermissionAction,
} from '@retail-erp/types';

export const PERMISSION_ACTIONS: PermissionAction[] = [
  'view',
  'create',
  'edit',
  'delete',
  'approve',
  'reject',
  'export',
  'print',
  'cancel',
  'refund',
  'apply_discount',
  'override_price',
  'manage_settings',
];

export const PERMISSION_MODULES = [
  'platform.tenants',
  'platform.subscriptions',
  'platform.settings',
  'company.profile',
  'company.locations',
  'company.employees',
  'company.roles',
  'company.devices',
  'catalog.products',
  'catalog.pricing',
  'suppliers.profiles',
  'purchases.orders',
  'purchases.receipts',
  'inventory.stock',
  'inventory.transfers',
  'inventory.adjustments',
  'pos.billing',
  'pos.cash_register',
  'pos.returns',
  'pos.exchanges',
  'promotions.offers',
  'customers.loyalty',
  'payments.transactions',
  'payments.refunds',
  'payments.reconciliation',
  'audit.sessions',
  'audit.counts',
  'audit.approvals',
  'reports.pos',
  'reports.inventory',
  'reports.audit',
  'reports.company',
  'reports.saas',
  'sync.offline',
] as const;

export type PermissionModule = (typeof PERMISSION_MODULES)[number];

export function makePermissionCode(module: PermissionModule, action: PermissionAction): string {
  return `${module}:${action}`;
}

export const ALL_PERMISSION_CODES: string[] = PERMISSION_MODULES.flatMap((mod) =>
  PERMISSION_ACTIONS.map((action) => makePermissionCode(mod, action)),
);

const ALL_TENANT_PERMS = ALL_PERMISSION_CODES.filter((code) => !code.startsWith('platform.'));

export const DEFAULT_ROLE_PERMISSIONS: Record<DefaultRoleName, string[]> = {
  'SaaS Super Admin': ALL_PERMISSION_CODES,
  'Company Administrator': ALL_TENANT_PERMS,
  'Store Manager': [
    'pos.billing:view',
    'pos.billing:create',
    'pos.billing:cancel',
    'pos.billing:print',
    'pos.billing:apply_discount',
    'pos.billing:override_price',
    'pos.cash_register:view',
    'pos.cash_register:create',
    'pos.cash_register:approve',
    'pos.returns:view',
    'pos.returns:create',
    'pos.returns:approve',
    'pos.returns:refund',
    'pos.exchanges:view',
    'pos.exchanges:create',
    'pos.exchanges:approve',
    'customers.loyalty:view',
    'customers.loyalty:create',
    'customers.loyalty:edit',
    'inventory.stock:view',
    'inventory.transfers:view',
    'inventory.transfers:create',
    'inventory.transfers:approve',
    'audit.approvals:view',
    'audit.approvals:approve',
    'audit.approvals:reject',
    'reports.pos:view',
    'reports.pos:export',
    'reports.inventory:view',
    'payments.transactions:view',
    'payments.refunds:create',
  ],
  Cashier: [
    'pos.billing:view',
    'pos.billing:create',
    'pos.billing:print',
    'pos.cash_register:view',
    'pos.cash_register:create',
    'pos.returns:view',
    'pos.exchanges:view',
    'customers.loyalty:view',
    'customers.loyalty:create',
    'inventory.stock:view',
    'payments.transactions:view',
    'sync.offline:create',
  ],
  Accountant: [
    'reports.pos:view',
    'reports.pos:export',
    'reports.inventory:view',
    'reports.inventory:export',
    'reports.company:view',
    'reports.company:export',
    'payments.transactions:view',
    'payments.reconciliation:view',
    'payments.reconciliation:approve',
    'purchases.orders:view',
    'purchases.receipts:view',
  ],
  'Inventory Manager': [
    'catalog.products:view',
    'catalog.products:create',
    'catalog.products:edit',
    'catalog.pricing:view',
    'catalog.pricing:edit',
    'inventory.stock:view',
    'inventory.stock:create',
    'inventory.transfers:view',
    'inventory.transfers:create',
    'inventory.transfers:approve',
    'inventory.adjustments:view',
    'inventory.adjustments:create',
    'inventory.adjustments:approve',
    'reports.inventory:view',
    'reports.inventory:export',
  ],
  'Warehouse Manager': [
    'inventory.stock:view',
    'inventory.stock:create',
    'inventory.transfers:view',
    'inventory.transfers:create',
    'inventory.transfers:approve',
    'purchases.receipts:view',
    'purchases.receipts:create',
    'reports.inventory:view',
  ],
  'Purchase Manager': [
    'suppliers.profiles:view',
    'suppliers.profiles:create',
    'suppliers.profiles:edit',
    'purchases.orders:view',
    'purchases.orders:create',
    'purchases.orders:edit',
    'purchases.orders:approve',
    'purchases.receipts:view',
    'purchases.receipts:create',
    'catalog.products:view',
    'reports.inventory:view',
  ],
  'Stock Auditor': [
    'audit.sessions:view',
    'audit.sessions:create',
    'audit.counts:view',
    'audit.counts:create',
    'inventory.stock:view',
    'reports.audit:view',
  ],
  'Sales Executive': [
    'pos.billing:view',
    'pos.billing:create',
    'customers.loyalty:view',
    'customers.loyalty:create',
    'inventory.stock:view',
  ],
  'Report Viewer': [
    'reports.pos:view',
    'reports.inventory:view',
    'reports.audit:view',
    'reports.company:view',
  ],
};

const APP_REQUIRED_PREFIXES: Record<AppCode, string[]> = {
  'retail-pos': ['pos.', 'customers.loyalty', 'payments.transactions'],
  'back-office': ['catalog.', 'suppliers.', 'purchases.', 'inventory.', 'promotions.', 'reports.inventory'],
  'stock-audit': ['audit.', 'reports.audit'],
  'company-admin': ['company.', 'reports.company', 'payments.reconciliation'],
  'super-admin': ['platform.', 'reports.saas'],
};

export function resolveAllowedApps(ctx: Pick<AuthenticatedContext, 'isPlatformAdmin' | 'permissions'>): AppCode[] {
  if (ctx.isPlatformAdmin) {
    return ['super-admin', 'retail-pos', 'back-office', 'stock-audit', 'company-admin'];
  }
  const apps: AppCode[] = [];
  for (const [app, prefixes] of Object.entries(APP_REQUIRED_PREFIXES) as [AppCode, string[]][]) {
    if (app === 'super-admin') continue;
    if (ctx.permissions.some((p) => prefixes.some((prefix) => p.startsWith(prefix)))) {
      apps.push(app);
    }
  }
  return apps;
}

export class AuthorizationError extends Error {
  readonly status = 403;
  constructor(message: string) {
    super(message);
    this.name = 'AuthorizationError';
  }
}

export function assertPermission(ctx: AuthenticatedContext, requiredPermission: string): void {
  if (ctx.isPlatformAdmin) return;
  if (!ctx.permissions.includes(requiredPermission)) {
    throw new AuthorizationError(`Missing required permission: ${requiredPermission}`);
  }
}

export function assertLocationAccess(ctx: AuthenticatedContext, locationId: string): void {
  if (ctx.isPlatformAdmin) return;
  if (!ctx.locationIds.includes(locationId)) {
    throw new AuthorizationError(`Access denied for location ${locationId}`);
  }
}

export function assertTenantScope(ctx: AuthenticatedContext, requestedTenantId?: string | null): string {
  if (ctx.isPlatformAdmin) {
    const resolved = requestedTenantId || ctx.tenantId;
    if (!resolved) {
      throw new AuthorizationError('Select an active tenant first to access tenant-scoped records');
    }
    return resolved;
  }
  if (!ctx.tenantId) {
    throw new AuthorizationError('Active tenant context missing');
  }
  if (requestedTenantId && requestedTenantId !== ctx.tenantId) {
    throw new AuthorizationError('Cross-tenant access rejected');
  }
  return ctx.tenantId;
}

/**
 * Preserved privilege-escalation guard from legacy rbac.mjs:
 * A tenant admin/user cannot create or modify a role containing permissions they do not possess.
 */
export function validateRoleAssignmentScope(
  actorPermissions: string[],
  targetPermissions: string[],
  isActorPlatformAdmin: boolean,
): void {
  if (isActorPlatformAdmin) return;
  const forbidden = targetPermissions.filter(
    (perm) => perm.startsWith('platform.') || !actorPermissions.includes(perm),
  );
  if (forbidden.length > 0) {
    throw new AuthorizationError(
      `Cannot grant permissions outside actor scope: ${forbidden.join(', ')}`,
    );
  }
}
