'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import { Activity, Building2, Download, IndianRupee } from 'lucide-react';
import { toCsv } from '@retail-erp/report-engine';
import { formatInrFromMinor } from '@retail-erp/utils';
import {
  apiFetch,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataTable,
  KpiCard,
  LoadingSkeleton,
  useErp,
} from '@retail-erp/ui';

interface ActivityLogsResp {
  activityLogs: Array<{ id: string; action: string; employee_id: string; created_at: string }>;
  employeeLogs: Array<{ id: string; action: string; employee_id: string; created_at: string }>;
}

const LOG_COLS: ColumnDef<{ id: string; action: string; employee_id: string; created_at: string }, unknown>[] = [
  { accessorKey: 'created_at', header: 'Timestamp', cell: ({ row }) => new Date(row.original.created_at).toLocaleString() },
  { accessorKey: 'action', header: 'Action' },
  { accessorKey: 'employee_id', header: 'Actor', cell: ({ row }) => row.original.employee_id.slice(0, 8) },
];

export function CompanyReportsView() {
  const { user } = useErp();

  const salesQuery = useQuery({
    queryKey: ['company-sales-report', user?.companyId],
    enabled: Boolean(user?.companyId),
    queryFn: () => apiFetch<Array<{ total_minor: number; invoices: number }>>('/reports/sales'),
  });
  const stockQuery = useQuery({
    queryKey: ['company-stock-report', user?.companyId],
    enabled: Boolean(user?.companyId),
    queryFn: () => apiFetch<Array<{ variant_id: string; quantity: number }>>('/reports/stock'),
  });
  const logsQuery = useQuery({
    queryKey: ['company-activity-logs', user?.companyId],
    enabled: Boolean(user?.companyId),
    queryFn: () => apiFetch<ActivityLogsResp>('/activity-logs'),
  });

  if (salesQuery.isLoading || stockQuery.isLoading || logsQuery.isLoading) {
    return <LoadingSkeleton rows={5} />;
  }

  const totalRevenueMinor = (salesQuery.data ?? []).reduce((s, r) => s + Number(r.total_minor), 0);
  const logs = [...(logsQuery.data?.employeeLogs ?? []), ...(logsQuery.data?.activityLogs ?? [])];

  function exportLogs() {
    const csv = toCsv(logs);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'company-activity-logs.csv';
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <KpiCard
          label="Company Sales Revenue"
          value={formatInrFromMinor(totalRevenueMinor)}
          icon={<IndianRupee className="h-4 w-4" />}
        />
        <KpiCard
          label="Stocked Variants"
          value={stockQuery.data?.length ?? 0}
          icon={<Building2 className="h-4 w-4" />}
        />
        <KpiCard
          label="Audit Events"
          value={logs.length}
          icon={<Activity className="h-4 w-4" />}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Employee &amp; Administrative Activity Logs</CardTitle>
          <Button size="sm" variant="outline" onClick={exportLogs}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
        </CardHeader>
        <CardContent>
          <DataTable data={logs} columns={LOG_COLS} />
        </CardContent>
      </Card>
    </div>
  );
}
