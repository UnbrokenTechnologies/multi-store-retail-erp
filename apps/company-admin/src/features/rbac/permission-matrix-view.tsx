'use client';

import React, { useState } from 'react';
import { DEFAULT_ROLE_PERMISSIONS, makePermissionCode } from '@retail-erp/rbac';
import type { DefaultRoleName } from '@retail-erp/types';
import { Badge, Card, CardContent, CardHeader, CardTitle, Select } from '@retail-erp/ui';
import { getPermissionMatrixSummary } from '../../lib/rbac-matrix';

export function PermissionMatrixView() {
  const { modules, actions, defaultRoles } = getPermissionMatrixSummary();
  const [selectedRole, setSelectedRole] = useState<DefaultRoleName>('Store Manager');
  const activePerms = new Set(DEFAULT_ROLE_PERMISSIONS[selectedRole] ?? []);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <CardTitle>RBAC Permission Matrix</CardTitle>
        <Select
          aria-label="Role selector"
          value={selectedRole}
          onChange={(e) => setSelectedRole(e.target.value as DefaultRoleName)}
          className="w-60"
        >
          {defaultRoles.map((r) => (
            <option key={r} value={r}>
              {r}
            </option>
          ))}
        </Select>
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b border-[#E2E8F0] dark:border-slate-800">
              <th className="py-2 px-3 text-left font-semibold">Module</th>
              {actions.map((action) => (
                <th key={action} className="py-2 px-2 text-center font-semibold capitalize">
                  {action.replace('_', ' ')}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
            {modules.map((mod) => (
              <tr key={mod}>
                <td className="py-2 px-3 font-medium">{mod}</td>
                {actions.map((action) => {
                  const granted = activePerms.has(makePermissionCode(mod, action));
                  return (
                    <td key={action} className="py-2 px-2 text-center">
                      <Badge variant={granted ? 'success' : 'neutral'}>
                        {granted ? 'Yes' : '—'}
                      </Badge>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
