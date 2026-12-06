import { DEFAULT_ROLE_PERMISSIONS, PERMISSION_ACTIONS, PERMISSION_MODULES } from '@retail-erp/rbac';

export function getPermissionMatrixSummary() {
  return {
    modules: PERMISSION_MODULES.filter((m) => !m.startsWith('platform.')),
    actions: PERMISSION_ACTIONS,
    defaultRoles: Object.keys(DEFAULT_ROLE_PERMISSIONS).filter((r) => r !== 'SaaS Super Admin'),
  };
}
