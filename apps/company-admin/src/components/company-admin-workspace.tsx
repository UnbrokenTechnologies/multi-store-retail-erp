'use client';

import React, { useState } from 'react';
import {
  BarChart3,
  Building2,
  CreditCard,
  LayoutDashboard,
  Shield,
  Store,
  Users,
  Warehouse,
} from 'lucide-react';
import { ErpShell, LoadingSkeleton, LoginScreen, useErp, type NavItem } from '@retail-erp/ui';
import { CompanyDashboardView } from '../features/dashboard/company-dashboard-view';
import { CompanyProfileView } from '../features/company/company-profile-view';
import { StoresCountersView } from '../features/stores/stores-counters-view';
import { WarehousesView } from '../features/warehouses/warehouses-view';
import { EmployeesView } from '../features/employees/employees-view';
import { PermissionMatrixView } from '../features/rbac/permission-matrix-view';
import { PaymentSettingsView } from '../features/payments/payment-settings-view';
import { CompanyReportsView } from '../features/reports/company-reports-view';

const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', label: 'Company Dashboard', icon: <LayoutDashboard className="h-4 w-4" /> },
  { key: 'company', label: 'Company & Tax Profile', icon: <Building2 className="h-4 w-4" /> },
  { key: 'stores', label: 'Stores & Counters', icon: <Store className="h-4 w-4" /> },
  { key: 'warehouses', label: 'Warehouses', icon: <Warehouse className="h-4 w-4" /> },
  { key: 'employees', label: 'Employees & Sessions', icon: <Users className="h-4 w-4" /> },
  { key: 'rbac', label: 'Roles & Matrix', icon: <Shield className="h-4 w-4" /> },
  { key: 'payments', label: 'Payments & Devices', icon: <CreditCard className="h-4 w-4" /> },
  { key: 'reports', label: 'Company Reports', icon: <BarChart3 className="h-4 w-4" /> },
];

export function CompanyAdminWorkspace() {
  const { user, loading } = useErp();
  const [activeNav, setActiveNav] = useState('dashboard');

  if (loading) {
    return (
      <div className="p-8 max-w-4xl mx-auto">
        <LoadingSkeleton rows={6} />
      </div>
    );
  }
  if (!user) return <LoginScreen appTitle="Company Admin" />;

  return (
    <ErpShell
      appTitle="Company Admin"
      currentApp="company-admin"
      navItems={NAV_ITEMS}
      activeNav={activeNav}
      onSelectNav={setActiveNav}
      breadcrumbs={[activeNav]}
    >
      {activeNav === 'dashboard' && <CompanyDashboardView />}
      {activeNav === 'company' && <CompanyProfileView />}
      {activeNav === 'stores' && <StoresCountersView />}
      {activeNav === 'warehouses' && <WarehousesView />}
      {activeNav === 'employees' && <EmployeesView />}
      {activeNav === 'rbac' && <PermissionMatrixView />}
      {activeNav === 'payments' && <PaymentSettingsView />}
      {activeNav === 'reports' && <CompanyReportsView />}
    </ErpShell>
  );
}
