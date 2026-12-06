'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { formatInrFromMinor } from '@retail-erp/utils';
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

interface SalaryStructureRow {
  employeeId: string;
  basicMinor: number;
  hraMinor: number;
  daMinor?: number;
  specialAllowanceMinor?: number;
  conveyanceMinor?: number;
  annualLeaveQuota?: number;
  sickLeaveQuota?: number;
  casualLeaveQuota?: number;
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
  const structuresQuery = useQuery({
    queryKey: ['hr-salary-structures'],
    queryFn: () => apiFetch<SalaryStructureRow[]>('/hr/salary-structures'),
  });

  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [employeeCode, setEmployeeCode] = useState('');
  const [designation, setDesignation] = useState('Cashier');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [roleId, setRoleId] = useState('');
  const [locationId, setLocationId] = useState('');

  const [basicRupees, setBasicRupees] = useState('18000');
  const [hraRupees, setHraRupees] = useState('5000');
  const [allowanceRupees, setAllowanceRupees] = useState('2000');
  const [pfRupees, setPfRupees] = useState('1800');
  const [ptRupees, setPtRupees] = useState('200');
  const [otHourlyRupees, setOtHourlyRupees] = useState('150');
  const [annualLeave, setAnnualLeave] = useState('12');
  const [sickLeave, setSickLeave] = useState('6');
  const [casualLeave, setCasualLeave] = useState('6');

  const structureByEmp = new Map((structuresQuery.data ?? []).map((s) => [s.employeeId, s]));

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
          designation,
          phone: phone || undefined,
          password: password || undefined,
          roleIds: [targetRole],
          locationIds: [targetLoc],
          salaryStructure: {
            basicMinor: Math.round(Number(basicRupees || 0) * 100),
            hraMinor: Math.round(Number(hraRupees || 0) * 100),
            specialAllowanceMinor: Math.round(Number(allowanceRupees || 0) * 100),
            pfDeductionMinor: Math.round(Number(pfRupees || 0) * 100),
            professionalTaxMinor: Math.round(Number(ptRupees || 0) * 100),
            overtimeHourlyRateMinor: Math.round(Number(otHourlyRupees || 0) * 100),
            workingDaysBasis: 'calendar_days',
            annualLeaveQuota: Number(annualLeave || 12),
            sickLeaveQuota: Number(sickLeave || 6),
            casualLeaveQuota: Number(casualLeave || 6),
          },
        },
      });
      setEmail('');
      setName('');
      setEmployeeCode('');
      setPhone('');
      setPassword('');
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['employees-list'] }),
        qc.invalidateQueries({ queryKey: ['hr-salary-structures'] }),
      ]);
      pushToast({
        title: password ? 'Employee & salary structure saved' : 'Employee invited with salary structure',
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
      id: 'grossSalary',
      header: 'Monthly Gross',
      cell: ({ row }) => {
        const s = structureByEmp.get(row.original.id);
        if (!s) return <span className="text-slate-400">Not set</span>;
        const gross =
          s.basicMinor +
          s.hraMinor +
          (s.daMinor ?? 0) +
          (s.specialAllowanceMinor ?? 0) +
          (s.conveyanceMinor ?? 0);
        return <span className="font-medium tabular-nums">{formatInrFromMinor(gross)}</span>;
      },
    },
    {
      id: 'leaves',
      header: 'Leave Quota (A/S/C)',
      cell: ({ row }) => {
        const s = structureByEmp.get(row.original.id);
        if (!s) return '—';
        return `${s.annualLeaveQuota ?? 12}/${s.sickLeaveQuota ?? 6}/${s.casualLeaveQuota ?? 6}`;
      },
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
          <CardTitle>Add Employee with Salary Structure &amp; Leave Quota</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleInvite} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2">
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
                placeholder="Employee Code (EMP-02)"
                value={employeeCode}
                onChange={(e) => setEmployeeCode(e.target.value.toUpperCase())}
              />
              <Input
                placeholder="Designation (e.g. Store Cashier)"
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
              />
              <Input
                placeholder="Phone Number"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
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
            </div>

            <div className="border-t border-[#E2E8F0] dark:border-slate-800 pt-3">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2">
                Salary Structure (INR / Month) &amp; Annual Leave Quotas
              </div>
              <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
                <div>
                  <label className="text-[11px] text-slate-500">Basic (INR)</label>
                  <Input type="number" min="0" value={basicRupees} onChange={(e) => setBasicRupees(e.target.value)} />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500">HRA (INR)</label>
                  <Input type="number" min="0" value={hraRupees} onChange={(e) => setHraRupees(e.target.value)} />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500">Allowances (INR)</label>
                  <Input type="number" min="0" value={allowanceRupees} onChange={(e) => setAllowanceRupees(e.target.value)} />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500">PF Deduction (INR)</label>
                  <Input type="number" min="0" value={pfRupees} onChange={(e) => setPfRupees(e.target.value)} />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500">Prof. Tax (INR)</label>
                  <Input type="number" min="0" value={ptRupees} onChange={(e) => setPtRupees(e.target.value)} />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500">Overtime / Hr (INR)</label>
                  <Input type="number" min="0" value={otHourlyRupees} onChange={(e) => setOtHourlyRupees(e.target.value)} />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500">Annual Leave Days</label>
                  <Input type="number" min="0" value={annualLeave} onChange={(e) => setAnnualLeave(e.target.value)} />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500">Sick Leave Days</label>
                  <Input type="number" min="0" value={sickLeave} onChange={(e) => setSickLeave(e.target.value)} />
                </div>
                <div>
                  <label className="text-[11px] text-slate-500">Casual Leave Days</label>
                  <Input type="number" min="0" value={casualLeave} onChange={(e) => setCasualLeave(e.target.value)} />
                </div>
                <div className="flex items-end">
                  <Button type="submit" className="w-full">
                    {password ? 'Create Employee' : 'Invite Employee'}
                  </Button>
                </div>
              </div>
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
