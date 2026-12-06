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
  Input,
  LoadingSkeleton,
  Select,
  useErp,
} from '@retail-erp/ui';

interface CompanyItem {
  id: string;
  name: string;
  gstin: string | null;
}
interface LocationItem {
  id: string;
  code: string;
  location_id: string;
  company_id: string;
  locations?: { name: string; kind: string } | null;
}

export function CompanyProfileView() {
  const { pushToast } = useErp();
  const qc = useQueryClient();

  const companiesQuery = useQuery({
    queryKey: ['companies'],
    queryFn: () => apiFetch<CompanyItem[]>('/companies'),
  });
  const storesQuery = useQuery({
    queryKey: ['stores'],
    queryFn: () => apiFetch<LocationItem[]>('/stores'),
  });
  const warehousesQuery = useQuery({
    queryKey: ['warehouses'],
    queryFn: () => apiFetch<LocationItem[]>('/warehouses'),
  });

  const [companyName, setCompanyName] = useState('');
  const [gstin, setGstin] = useState('');
  const [locKind, setLocKind] = useState<'store' | 'warehouse'>('store');
  const [locCompanyId, setLocCompanyId] = useState('');
  const [locName, setLocName] = useState('');
  const [locCode, setLocCode] = useState('');

  async function handleCreateCompany(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/companies', {
        method: 'POST',
        body: { name: companyName, gstin: gstin || undefined },
      });
      setCompanyName('');
      setGstin('');
      await qc.invalidateQueries({ queryKey: ['companies'] });
      pushToast({ title: 'Company created', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Failed to create company',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    }
  }

  async function handleCreateLocation(e: React.FormEvent) {
    e.preventDefault();
    const targetCompany = locCompanyId || companiesQuery.data?.[0]?.id;
    if (!targetCompany) return;
    try {
      await apiFetch(locKind === 'store' ? '/stores' : '/warehouses', {
        method: 'POST',
        body: { companyId: targetCompany, name: locName, code: locCode },
      });
      setLocName('');
      setLocCode('');
      await qc.invalidateQueries({ queryKey: [locKind === 'store' ? 'stores' : 'warehouses'] });
      pushToast({ title: `${locKind === 'store' ? 'Store' : 'Warehouse'} created`, variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Location creation failed',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    }
  }

  if (companiesQuery.isLoading) return <LoadingSkeleton rows={4} />;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Add Company Entity</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateCompany} className="space-y-3">
              <Input
                required
                placeholder="Company Legal Name"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
              />
              <Input
                placeholder="GSTIN (15-char)"
                value={gstin}
                onChange={(e) => setGstin(e.target.value.toUpperCase())}
              />
              <Button type="submit">Create Company</Button>
            </form>
            <div className="mt-4 space-y-2">
              {(companiesQuery.data ?? []).map((c) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded border border-[#E2E8F0] dark:border-slate-800 px-3 py-2 text-xs"
                >
                  <span className="font-medium">{c.name}</span>
                  <Badge variant="primary">{c.gstin || 'No GSTIN'}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Add Store or Warehouse</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateLocation} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <Select
                  aria-label="Location type"
                  value={locKind}
                  onChange={(e) => setLocKind(e.target.value as 'store' | 'warehouse')}
                >
                  <option value="store">Retail Store</option>
                  <option value="warehouse">Warehouse</option>
                </Select>
                <Select
                  aria-label="Parent company"
                  value={locCompanyId || companiesQuery.data?.[0]?.id || ''}
                  onChange={(e) => setLocCompanyId(e.target.value)}
                >
                  {(companiesQuery.data ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  required
                  placeholder="Location Name"
                  value={locName}
                  onChange={(e) => setLocName(e.target.value)}
                />
                <Input
                  required
                  placeholder="Code (e.g. STR-02)"
                  value={locCode}
                  onChange={(e) => setLocCode(e.target.value.toUpperCase())}
                />
              </div>
              <Button type="submit">Create Location</Button>
            </form>
            <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
              <div className="rounded border border-[#E2E8F0] dark:border-slate-800 p-2">
                <div className="font-semibold mb-1">Stores ({storesQuery.data?.length ?? 0})</div>
                {(storesQuery.data ?? []).map((s) => (
                  <div key={s.id} className="text-slate-500">
                    {s.code} • {s.locations?.name}
                  </div>
                ))}
              </div>
              <div className="rounded border border-[#E2E8F0] dark:border-slate-800 p-2">
                <div className="font-semibold mb-1">Warehouses ({warehousesQuery.data?.length ?? 0})</div>
                {(warehousesQuery.data ?? []).map((w) => (
                  <div key={w.id} className="text-slate-500">
                    {w.code} • {w.locations?.name}
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
