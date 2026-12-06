'use client';

import React from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ColumnDef } from '@tanstack/react-table';
import {
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  ClipboardCheck,
  IndianRupee,
  Monitor,
  PackageCheck,
  Store,
  TrendingUp,
  Users,
} from 'lucide-react';
import { formatInrFromMinor } from '@retail-erp/utils';
import {
  apiFetch,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataTable,
  KpiCard,
  LoadingSkeleton,
  useErp,
} from '@retail-erp/ui';

interface DashboardMetrics {
  totalStores: number;
  totalEmployees: number;
  activeBillingCounters: number;
  todaySalesMinor: number;
  monthlySalesMinor: number;
  totalPurchasesMinor: number;
  inventoryValuationMinor: number;
  lowStockProducts: number;
  pendingStockTransfers: number;
  inTransitTransfers: number;
  pendingStockAudits: number;
  cashCollectionMinor: number;
  totalCollectionMinor: number;
  storePerformance: Array<{
    storeId: string;
    storeCode: string;
    storeName: string;
    invoiceCount: number;
    salesMinor: number;
  }>;
}

const STORE_COLS: ColumnDef<DashboardMetrics['storePerformance'][number], unknown>[] = [
  { accessorKey: 'storeCode', header: 'Code' },
  { accessorKey: 'storeName', header: 'Store Name' },
  { accessorKey: 'invoiceCount', header: 'Invoices' },
  {
    accessorKey: 'salesMinor',
    header: 'Total Sales',
    cell: ({ row }) => formatInrFromMinor(row.original.salesMinor),
  },
];

export function CompanyDashboardView() {
  const { user } = useErp();

  const dashboardQuery = useQuery({
    queryKey: ['company-dashboard', user?.companyId],
    enabled: Boolean(user?.companyId),
    queryFn: () => apiFetch<DashboardMetrics>('/reports/company-dashboard'),
  });

  if (dashboardQuery.isLoading) return <LoadingSkeleton rows={6} />;

  const m = dashboardQuery.data;
  if (!m) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-sm text-slate-500">
          Unable to load company dashboard metrics.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Today's Sales"
          value={formatInrFromMinor(m.todaySalesMinor)}
          icon={<IndianRupee className="h-4 w-4" />}
        />
        <KpiCard
          label="Monthly Sales"
          value={formatInrFromMinor(m.monthlySalesMinor)}
          icon={<TrendingUp className="h-4 w-4" />}
        />
        <KpiCard
          label="Inventory Valuation"
          value={formatInrFromMinor(m.inventoryValuationMinor)}
          icon={<PackageCheck className="h-4 w-4" />}
        />
        <KpiCard
          label="Total Purchases"
          value={formatInrFromMinor(m.totalPurchasesMinor)}
          icon={<Building2 className="h-4 w-4" />}
        />
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        <KpiCard label="Total Stores" value={m.totalStores} icon={<Store className="h-4 w-4" />} />
        <KpiCard label="Active Employees" value={m.totalEmployees} icon={<Users className="h-4 w-4" />} />
        <KpiCard label="Billing Counters" value={m.activeBillingCounters} icon={<Monitor className="h-4 w-4" />} />
        <KpiCard label="Low-Stock Alerts" value={m.lowStockProducts} icon={<AlertTriangle className="h-4 w-4 text-[#F59E0B]" />} />
        <KpiCard
          label="Pending / Transit Transfers"
          value={`${m.pendingStockTransfers} / ${m.inTransitTransfers}`}
          icon={<ArrowLeftRight className="h-4 w-4" />}
        />
        <KpiCard label="Pending Audits" value={m.pendingStockAudits} icon={<ClipboardCheck className="h-4 w-4" />} />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Store Performance Comparison</CardTitle>
          </CardHeader>
          <CardContent>
            <DataTable data={m.storePerformance} columns={STORE_COLS} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Payment &amp; Cash Collection</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between border-b border-[#E2E8F0] dark:border-slate-800 pb-2">
              <span className="text-slate-500">Total Collection</span>
              <span className="font-semibold">{formatInrFromMinor(m.totalCollectionMinor)}</span>
            </div>
            <div className="flex justify-between border-b border-[#E2E8F0] dark:border-slate-800 pb-2">
              <span className="text-slate-500">Cash Collection</span>
              <span className="font-semibold text-[#16A34A]">{formatInrFromMinor(m.cashCollectionMinor)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Digital / Non-Cash</span>
              <span className="font-semibold">
                {formatInrFromMinor(Math.max(0, m.totalCollectionMinor - m.cashCollectionMinor))}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
