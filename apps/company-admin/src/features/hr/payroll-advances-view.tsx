'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Printer } from 'lucide-react';
import {
  buildPrintablePayslipHtml,
  type MonthlyPayrollCalculation,
} from '@retail-erp/payroll-engine';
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

interface EmployeeRow {
  id: string;
  employee_code: string;
  name: string;
}

interface AdvanceRow {
  id: string;
  employeeId: string;
  amountMinor: number;
  recoveredMinor: number;
  monthlyInstallmentMinor: number;
  reason: string;
  status: string;
}

interface PayslipRow {
  id: string;
  payrollRunId: string;
  payslipNo: string;
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  year: number;
  month: number;
  calculation: MonthlyPayrollCalculation;
  status: string;
}

interface PayrollRunRow {
  id: string;
  year: number;
  month: number;
  status: string;
  totalGrossMinor: number;
  totalNetMinor: number;
  employeeCount: number;
}

export function PayrollAdvancesView() {
  const { user, pushToast } = useErp();
  const qc = useQueryClient();

  const now = new Date();
  const [year, setYear] = useState(String(now.getFullYear()));
  const [month, setMonth] = useState(String(now.getMonth() + 1));

  const [structEmpId, setStructEmpId] = useState('');
  const [basicRupees, setBasicRupees] = useState('18000');
  const [hraRupees, setHraRupees] = useState('5000');
  const [allowanceRupees, setAllowanceRupees] = useState('2000');
  const [pfRupees, setPfRupees] = useState('1800');
  const [ptRupees, setPtRupees] = useState('200');
  const [otRupees, setOtRupees] = useState('150');

  const [advEmpId, setAdvEmpId] = useState('');
  const [advAmountRupees, setAdvAmountRupees] = useState('5000');
  const [advInstallmentRupees, setAdvInstallmentRupees] = useState('2500');
  const [advReason, setAdvReason] = useState('');

  const [previewItems, setPreviewItems] = useState<
    Array<{
      employeeId: string;
      employeeCode: string;
      employeeName: string;
      calculation: MonthlyPayrollCalculation;
    }>
  >([]);

  const employeesQuery = useQuery({
    queryKey: ['employees-list'],
    queryFn: () => apiFetch<EmployeeRow[]>('/employees'),
  });
  const advancesQuery = useQuery({
    queryKey: ['hr-advances'],
    queryFn: () => apiFetch<AdvanceRow[]>('/hr/advances'),
  });
  const payrollQuery = useQuery({
    queryKey: ['hr-payroll'],
    queryFn: () => apiFetch<{ runs: PayrollRunRow[]; payslips: PayslipRow[] }>('/hr/payroll'),
  });

  const empNameById = new Map(
    (employeesQuery.data ?? []).map((e) => [e.id, `${e.employee_code} · ${e.name}`]),
  );

  async function saveSalaryStructure(e: React.FormEvent) {
    e.preventDefault();
    const targetEmp = structEmpId || employeesQuery.data?.[0]?.id;
    if (!targetEmp) return;
    try {
      await apiFetch('/hr/salary-structures', {
        method: 'POST',
        body: {
          employeeId: targetEmp,
          basicMinor: Math.round(Number(basicRupees || 0) * 100),
          hraMinor: Math.round(Number(hraRupees || 0) * 100),
          specialAllowanceMinor: Math.round(Number(allowanceRupees || 0) * 100),
          pfDeductionMinor: Math.round(Number(pfRupees || 0) * 100),
          professionalTaxMinor: Math.round(Number(ptRupees || 0) * 100),
          overtimeHourlyRateMinor: Math.round(Number(otRupees || 0) * 100),
          workingDaysBasis: 'calendar_days',
        },
      });
      await qc.invalidateQueries({ queryKey: ['hr-salary-structures'] });
      pushToast({ title: 'Salary structure updated', variant: 'success' });
    } catch (err) {
      pushToast({ title: 'Update failed', description: err instanceof Error ? err.message : 'Error', variant: 'error' });
    }
  }

  async function submitAdvance(e: React.FormEvent) {
    e.preventDefault();
    const targetEmp = advEmpId || employeesQuery.data?.[0]?.id || user?.employeeId;
    if (!targetEmp) return;
    try {
      await apiFetch('/hr/advances', {
        method: 'POST',
        body: {
          employeeId: targetEmp,
          amountMinor: Math.round(Number(advAmountRupees || 0) * 100),
          monthlyInstallmentMinor: Math.round(Number(advInstallmentRupees || 0) * 100),
          reason: advReason,
        },
      });
      setAdvReason('');
      await qc.invalidateQueries({ queryKey: ['hr-advances'] });
      pushToast({ title: 'Salary advance requested', variant: 'success' });
    } catch (err) {
      pushToast({ title: 'Advance request failed', description: err instanceof Error ? err.message : 'Error', variant: 'error' });
    }
  }

  async function decideAdvance(id: string, decision: 'approved' | 'rejected') {
    try {
      await apiFetch(`/hr/advances/${id}/decision`, { method: 'PATCH', body: { decision } });
      await qc.invalidateQueries({ queryKey: ['hr-advances'] });
      pushToast({ title: `Advance ${decision}`, variant: 'success' });
    } catch (err) {
      pushToast({ title: 'Decision failed', description: err instanceof Error ? err.message : 'Error', variant: 'error' });
    }
  }

  async function previewMonthlyPayroll() {
    try {
      const res = await apiFetch<{
        items: Array<{
          employeeId: string;
          employeeCode: string;
          employeeName: string;
          calculation: MonthlyPayrollCalculation;
        }>;
      }>('/hr/payroll/calculate', {
        method: 'POST',
        body: { year: Number(year), month: Number(month) },
      });
      setPreviewItems(res.items);
      pushToast({
        title: `Calculated ${res.items.length} employee salaries`,
        description: 'Review attendance days, deductions, and advance recovery below.',
        variant: 'success',
      });
    } catch (err) {
      pushToast({ title: 'Calculation failed', description: err instanceof Error ? err.message : 'Error', variant: 'error' });
    }
  }

  async function generatePayrollRun() {
    try {
      await apiFetch('/hr/payroll/run', {
        method: 'POST',
        body: { year: Number(year), month: Number(month) },
      });
      await qc.invalidateQueries({ queryKey: ['hr-payroll'] });
      pushToast({ title: 'Monthly payroll run & payslips generated', variant: 'success' });
    } catch (err) {
      pushToast({ title: 'Payroll run failed', description: err instanceof Error ? err.message : 'Error', variant: 'error' });
    }
  }

  async function approveRun(runId: string) {
    try {
      await apiFetch(`/hr/payroll/${runId}/approve`, { method: 'PATCH' });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['hr-payroll'] }),
        qc.invalidateQueries({ queryKey: ['hr-advances'] }),
      ]);
      pushToast({ title: 'Payroll approved & advance recoveries posted', variant: 'success' });
    } catch (err) {
      pushToast({ title: 'Approval failed', description: err instanceof Error ? err.message : 'Error', variant: 'error' });
    }
  }

  function printPayslip(slip: PayslipRow) {
    const html = buildPrintablePayslipHtml({
      companyName: user?.companyName || 'Retail ERP',
      employeeCode: slip.employeeCode,
      employeeName: slip.employeeName,
      payslipNo: slip.payslipNo,
      periodLabel: `${slip.year}-${String(slip.month).padStart(2, '0')}`,
      calc: slip.calculation,
    });
    const win = window.open('', '_blank', 'width=820,height=720');
    if (win) {
      win.document.write(html);
      win.document.close();
      win.print();
    }
  }

  const advColumns: ColumnDef<AdvanceRow, unknown>[] = [
    { id: 'emp', header: 'Employee', cell: ({ row }) => empNameById.get(row.original.employeeId) ?? row.original.employeeId.slice(0, 8) },
    { accessorKey: 'amountMinor', header: 'Advance', cell: ({ row }) => formatInrFromMinor(row.original.amountMinor) },
    { accessorKey: 'recoveredMinor', header: 'Recovered', cell: ({ row }) => formatInrFromMinor(row.original.recoveredMinor) },
    { accessorKey: 'monthlyInstallmentMinor', header: 'EMI / Month', cell: ({ row }) => formatInrFromMinor(row.original.monthlyInstallmentMinor) },
    { accessorKey: 'reason', header: 'Reason' },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => (
        <Badge variant={row.original.status === 'recovered' || row.original.status === 'approved' ? 'success' : row.original.status === 'rejected' ? 'error' : 'warning'}>
          {row.original.status}
        </Badge>
      ),
    },
    {
      id: 'actions',
      header: 'Action',
      cell: ({ row }) =>
        row.original.status === 'pending' ? (
          <div className="flex gap-1.5">
            <Button size="sm" onClick={() => void decideAdvance(row.original.id, 'approved')}>
              Approve
            </Button>
            <Button size="sm" variant="danger" onClick={() => void decideAdvance(row.original.id, 'rejected')}>
              Reject
            </Button>
          </div>
        ) : (
          <span className="text-xs text-slate-400">Processed</span>
        ),
    },
  ];

  const slipColumns: ColumnDef<PayslipRow, unknown>[] = [
    { accessorKey: 'payslipNo', header: 'Payslip #' },
    { id: 'emp', header: 'Employee', cell: ({ row }) => `${row.original.employeeCode} · ${row.original.employeeName}` },
    { id: 'period', header: 'Period', cell: ({ row }) => `${row.original.year}-${String(row.original.month).padStart(2, '0')}` },
    { id: 'days', header: 'Payable Days', cell: ({ row }) => `${row.original.calculation.payableDays}/${row.original.calculation.basisDays}` },
    { id: 'gross', header: 'Earned Gross', cell: ({ row }) => formatInrFromMinor(row.original.calculation.earnedGrossMinor) },
    { id: 'adv', header: 'Advance Ded.', cell: ({ row }) => formatInrFromMinor(row.original.calculation.advanceRecoveryMinor) },
    { id: 'net', header: 'Net Pay', cell: ({ row }) => <strong>{formatInrFromMinor(row.original.calculation.netPayMinor)}</strong> },
    {
      id: 'print',
      header: 'Payslip',
      cell: ({ row }) => (
        <Button size="sm" variant="outline" onClick={() => printPayslip(row.original)}>
          <Printer className="h-3.5 w-3.5" />
          Print
        </Button>
      ),
    },
  ];

  if (advancesQuery.isLoading || payrollQuery.isLoading) return <LoadingSkeleton rows={5} />;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Configure Employee Salary Structure</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveSalaryStructure} className="grid grid-cols-2 md:grid-cols-3 gap-2">
              <Select
                aria-label="Structure employee"
                value={structEmpId || employeesQuery.data?.[0]?.id || ''}
                onChange={(e) => setStructEmpId(e.target.value)}
                className="col-span-2 md:col-span-3"
              >
                {(employeesQuery.data ?? []).map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.employee_code} · {emp.name}
                  </option>
                ))}
              </Select>
              <Input type="number" min="0" placeholder="Basic (INR)" value={basicRupees} onChange={(e) => setBasicRupees(e.target.value)} />
              <Input type="number" min="0" placeholder="HRA (INR)" value={hraRupees} onChange={(e) => setHraRupees(e.target.value)} />
              <Input type="number" min="0" placeholder="Allowances" value={allowanceRupees} onChange={(e) => setAllowanceRupees(e.target.value)} />
              <Input type="number" min="0" placeholder="PF Ded." value={pfRupees} onChange={(e) => setPfRupees(e.target.value)} />
              <Input type="number" min="0" placeholder="Prof. Tax" value={ptRupees} onChange={(e) => setPtRupees(e.target.value)} />
              <Input type="number" min="0" placeholder="OT / Hr" value={otRupees} onChange={(e) => setOtRupees(e.target.value)} />
              <Button type="submit" className="col-span-2 md:col-span-3">Save Salary Structure</Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Salary Advance Request</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={submitAdvance} className="grid grid-cols-2 gap-2">
              <Select
                aria-label="Advance employee"
                value={advEmpId || employeesQuery.data?.[0]?.id || ''}
                onChange={(e) => setAdvEmpId(e.target.value)}
                className="col-span-2"
              >
                {(employeesQuery.data ?? []).map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.employee_code} · {emp.name}
                  </option>
                ))}
              </Select>
              <Input required type="number" min="1" placeholder="Amount (INR)" value={advAmountRupees} onChange={(e) => setAdvAmountRupees(e.target.value)} />
              <Input required type="number" min="0" placeholder="Monthly Recovery (INR)" value={advInstallmentRupees} onChange={(e) => setAdvInstallmentRupees(e.target.value)} />
              <Input required placeholder="Advance Reason" value={advReason} onChange={(e) => setAdvReason(e.target.value)} className="col-span-2" />
              <Button type="submit" className="col-span-2">Submit Advance Request</Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Monthly Salary Calculation (Attendance, Leaves &amp; Advances)</CardTitle>
          <div className="flex flex-wrap gap-2">
            <Input type="number" className="w-24 h-8 text-xs" value={year} onChange={(e) => setYear(e.target.value)} />
            <Select aria-label="Payroll month" className="w-28 h-8 text-xs" value={month} onChange={(e) => setMonth(e.target.value)}>
              {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
                <option key={m} value={String(m)}>
                  Month {m}
                </option>
              ))}
            </Select>
            <Button size="sm" variant="outline" onClick={() => void previewMonthlyPayroll()}>
              Preview Calculation
            </Button>
            <Button size="sm" onClick={() => void generatePayrollRun()}>
              Generate Payslips
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {previewItems.length > 0 && (
            <div className="space-y-2 text-xs">
              {previewItems.map((p) => (
                <div key={p.employeeId} className="flex flex-wrap justify-between border rounded px-3 py-2 border-[#E2E8F0] dark:border-slate-800">
                  <span>
                    <strong>{p.employeeCode}</strong> · {p.employeeName} (Payable {p.calculation.payableDays}/{p.calculation.basisDays}d, LOP {p.calculation.absentDays + p.calculation.unpaidLeaveDays}d)
                  </span>
                  <span>
                    Gross {formatInrFromMinor(p.calculation.earnedGrossMinor)} − Ded {formatInrFromMinor(p.calculation.totalDeductionsMinor)} ={' '}
                    <strong className="text-[#16A34A]">{formatInrFromMinor(p.calculation.netPayMinor)}</strong>
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-2">
            {(payrollQuery.data?.runs ?? []).map((run) => (
              <div key={run.id} className="flex items-center justify-between border rounded px-3 py-2 text-xs border-[#E2E8F0] dark:border-slate-800">
                <span>
                  <strong>{run.year}-{String(run.month).padStart(2, '0')}</strong> • {run.employeeCount} employees • Net {formatInrFromMinor(run.totalNetMinor)}
                </span>
                <div className="flex items-center gap-2">
                  <Badge variant={run.status === 'approved' ? 'success' : 'warning'}>{run.status}</Badge>
                  {run.status === 'draft' && (
                    <Button size="sm" onClick={() => void approveRun(run.id)}>
                      Approve Payroll &amp; Deduct Advances
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Employee Salary Advances</CardTitle>
        </CardHeader>
        <CardContent>
          <DataTable data={advancesQuery.data ?? []} columns={advColumns} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Generated Payslips</CardTitle>
        </CardHeader>
        <CardContent>
          <DataTable data={payrollQuery.data?.payslips ?? []} columns={slipColumns} />
        </CardContent>
      </Card>
    </div>
  );
}
