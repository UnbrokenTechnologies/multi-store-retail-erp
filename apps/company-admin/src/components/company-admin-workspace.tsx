'use client';

import React, { useState } from 'react';
import { BarChart3, Building2, CreditCard, Shield, Store, Users, Warehouse } from 'lucide-react';
import { ErpShell, LoadingSkeleton, LoginScreen, useErp, type NavItem } from '@retail-erp/ui';
import { PermissionMatrixView } from '../features/rbac/permission-matrix-view';
import { CompanyProfileView } from '../features/company/company-profile-view';
import { EmployeesView } from '../features/employees/employees-view';
import { PaymentSettingsView } from '../features/payments/payment-settings-view';
import { CompanyReportsView } from '../features/reports/company-reports-view';

const NAV_ITEMS: NavItem[] = [
  { key: 'company', label: 'Company & Locations', icon: <Building2 className="h-4 w-4" /> },
  { key: 'stores', label: 'Stores & Registers', icon: <Store className="h-4 w-4" /> },
  { key: 'warehouses', label: 'Warehouses', icon: <Warehouse className="h-4 w-4" /> },
  { key: 'employees', label: 'Employees', icon: <Users className="h-4 w-4" /> },
  { key: 'rbac', label: 'Roles & Matrix', icon: <Shield className="h-4 w-4" /> },
  { key: 'payments', label: 'Payments & Devices', icon: <CreditCard className="h-4 w-4" /> },
  { key: 'reports', label: 'Company Reports', icon: <BarChart3 className="h-4 w-4" /> },
];

export function CompanyAdminWorkspace() {
  const { user, loading } = useErp();
  const [activeNav, setActiveNav] = useState('company');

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
      {(activeNav === 'company' || activeNav === 'stores' || activeNav === 'warehouses') && (
        <CompanyProfileView />
      )}
      {activeNav === 'employees' && <EmployeesView />}
      {activeNav === 'rbac' && <PermissionMatrixView />}
      {activeNav === 'payments' && <PaymentSettingsView />}
      {activeNav === 'reports' && <CompanyReportsView />}
    </ErpShell>
  );
}
