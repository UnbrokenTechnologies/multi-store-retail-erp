'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  apiFetch,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataTable,
  Input,
  LoadingSkeleton,
  Select,
  useErp,
} from '@retail-erp/ui';
import type { ColumnDef } from '@tanstack/react-table';

interface EmployeeApiRow {
  id: string;
  employee_code: string;
  name: string;
  active: boolean;
  created_at: string;
  roles?: string[];
  locationIds?: string[];
}

interface RoleApiRow {
  id: string;
  name: string;
}

export function EmployeesView() {
  const { user, pushToast } = useErp();
  const qc = useQueryClient();

  const employeesQuery = useQuery({
    queryKey: ['employees-list'],
    queryFn: () => apiFetch<EmployeeApiRow[]>('/employees'),
  });
  const rolesQuery = useQuery({
    queryKey: ['roles-list'],
    queryFn: () => apiFetch<RoleApiRow[]>('/roles'),
  });

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [password, setPassword] = useState('');
  const [roleId, setRoleId] = useState('');
  const [locationId, setLocationId] = useState('');

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    const targetRole = roleId || rolesQuery.data?.[0]?.id;
    const targetLoc = locationId || user?.locationIds[0];
    if (!targetRole || !targetLoc) {
      pushToast({ title: 'Select role and store location', variant: 'warning' });
      return;
    }
    try {
      await apiFetch('/employees/invite', {
        method: 'POST',
        body: {
          email,
          name,
          employeeCode,
          password: password || undefined,
          roleIds: [targetRole],
          locationIds: [targetLoc],
        },
      });
      setEmail('');
      setName('');
      setEmployeeCode('');
      setPassword('');
      await qc.invalidateQueries({ queryKey: ['employees-list'] });
      pushToast({
        title: password ? 'Employee created (ready to sign in)' : 'Employee invited',
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Invite failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    }
  }

  async function toggleEmployee(emp: EmployeeApiRow) {
    try {
      await apiFetch(`/employees/${emp.id}/status`, {
        method: 'PATCH',
        body: { active: !emp.active },
      });
      await qc.invalidateQueries({ queryKey: ['employees-list'] });
      pushToast({
        title: emp.active ? 'Employee deactivated' : 'Employee activated',
        variant: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Status update failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    }
  }

  async function revokeSessions(emp: EmployeeApiRow) {
    try {
      await apiFetch(`/employees/${emp.id}/revoke-sessions`, { method: 'POST' });
      pushToast({ title: `Sessions revoked for ${emp.name}`, variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Session revocation failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    }
  }

  const columns: ColumnDef<EmployeeApiRow, unknown>[] = [
    { accessorKey: 'employee_code', header: 'Code' },
    { accessorKey: 'name', header: 'Name' },
    {
      id: 'roles',
      header: 'Roles',
      cell: ({ row }) => (row.original.roles ?? []).join(', ') || '—',
    },
    {
      accessorKey: 'active',
      header: 'Status',
      cell: ({ row }) => (
        <Badge variant={row.original.active ? 'success' : 'error'}>
          {row.original.active ? 'Active' : 'Revoked'}
        </Badge>
      ),
    },
    {
      id: 'actions',
      header: 'Actions',
      cell: ({ row }) => (
        <div className="flex gap-1.5">
          <Button size="sm" variant="outline" onClick={() => void toggleEmployee(row.original)}>
            {row.original.active ? 'Deactivate' : 'Activate'}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void revokeSessions(row.original)}>
            Revoke Sessions
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader>
          <CardTitle>Invite / Create Employee</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleInvite} className="grid grid-cols-1 md:grid-cols-6 gap-2">
            <Input
              required
              type="email"
              placeholder="Work Email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Input
              required
              placeholder="Full Name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Input
              required
              placeholder="Code (EMP-02)"
              value={employeeCode}
              onChange={(e) => setEmployeeCode(e.target.value.toUpperCase())}
            />
            <Input
              type="password"
              minLength={12}
              placeholder="Password (optional, 12+ chars)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Select
              aria-label="Employee role"
              value={roleId || rolesQuery.data?.[0]?.id || ''}
              onChange={(e) => setRoleId(e.target.value)}
            >
              {(rolesQuery.data ?? []).map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Assigned location"
              value={locationId || user?.locationIds[0] || ''}
              onChange={(e) => setLocationId(e.target.value)}
            >
              {(user?.locationIds ?? []).map((loc) => (
                <option key={loc} value={loc}>
                  Store {loc.slice(0, 8)}
                </option>
              ))}
            </Select>
            <div className="md:col-span-6 flex justify-end">
              <Button type="submit">
                {password ? 'Create Employee Account' : 'Send Supabase Invite'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Employee Directory</CardTitle>
        </CardHeader>
        <CardContent>
          {employeesQuery.isLoading ? (
            <LoadingSkeleton rows={4} />
          ) : (
            <DataTable data={employeesQuery.data ?? []} columns={columns} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
