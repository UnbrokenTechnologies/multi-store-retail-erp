'use client';

import React, { useEffect, useState } from 'react';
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
  pan?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  stateCode?: string;
  currency?: string;
  financialYearStartMonth?: number;
  invoicePrefix?: string;
  businessVertical?: string;
  gstRegistrations?: Array<{ id: string; gstin: string; stateCode: string; legalName: string; isPrimary: boolean }>;
}

interface LocationItem {
  id: string;
  code: string;
  location_id: string;
  company_id: string;
  locations?: { name: string; kind: string } | null;
  metadata?: { stateCode?: string; address?: string; openingHours?: string; active?: boolean };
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

  const company = companiesQuery.data?.[0];

  const [companyName, setCompanyName] = useState('');
  const [gstin, setGstin] = useState('');
  const [pan, setPan] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [stateCode, setStateCode] = useState('27');
  const [invoicePrefix, setInvoicePrefix] = useState('INV');
  const [vertical, setVertical] = useState('general_retail');

  const [locKind, setLocKind] = useState<'store' | 'warehouse'>('store');
  const [locName, setLocName] = useState('');
  const [locCode, setLocCode] = useState('');
  const [locStateCode, setLocStateCode] = useState('27');
  const [locAddress, setLocAddress] = useState('');
  const [hasStockroom, setHasStockroom] = useState(false);

  const [extraGstin, setExtraGstin] = useState('');
  const [extraStateCode, setExtraStateCode] = useState('29');
  const [extraLegalName, setExtraLegalName] = useState('');

  useEffect(() => {
    if (!company) return;
    setCompanyName(company.name ?? '');
    setGstin(company.gstin ?? '');
    setPan(company.pan ?? '');
    setAddress(company.address ?? '');
    setPhone(company.phone ?? '');
    setEmail(company.email ?? '');
    setStateCode(company.stateCode ?? '27');
    setInvoicePrefix(company.invoicePrefix ?? 'INV');
    setVertical(company.businessVertical ?? 'general_retail');
  }, [company]);

  async function handleSaveCompany(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/companies/profile', {
        method: 'PATCH',
        body: {
          name: companyName,
          gstin: gstin || null,
          pan: pan || null,
          address: address || null,
          phone: phone || null,
          email: email || null,
          stateCode,
          invoicePrefix,
          businessVertical: vertical,
        },
      });
      await qc.invalidateQueries({ queryKey: ['companies'] });
      pushToast({ title: 'Company profile updated', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Failed to update company profile',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    }
  }

  async function handleAddGst(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/companies/gst-registrations', {
        method: 'POST',
        body: {
          gstin: extraGstin.toUpperCase(),
          stateCode: extraStateCode,
          legalName: extraLegalName || companyName,
        },
      });
      setExtraGstin('');
      setExtraLegalName('');
      await qc.invalidateQueries({ queryKey: ['companies'] });
      pushToast({ title: 'GST registration added', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Failed to add GSTIN',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    }
  }

  async function handleCreateLocation(e: React.FormEvent) {
    e.preventDefault();
    try {
      if (locKind === 'store') {
        await apiFetch('/stores', {
          method: 'POST',
          body: {
            name: locName,
            code: locCode,
            stateCode: locStateCode,
            address: locAddress || undefined,
            hasStockroom,
          },
        });
      } else {
        await apiFetch('/warehouses', {
          method: 'POST',
          body: { name: locName, code: locCode },
        });
      }
      setLocName('');
      setLocCode('');
      setLocAddress('');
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
            <CardTitle>Single Company Profile &amp; Tax Settings</CardTitle>
            <Badge variant="primary">Single Company Authority</Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleSaveCompany} className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <Input
                  required
                  placeholder="Company Legal Name"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                />
                <Select
                  aria-label="Business vertical"
                  value={vertical}
                  onChange={(e) => setVertical(e.target.value)}
                >
                  <option value="general_retail">General Retail</option>
                  <option value="supermarket">Supermarket</option>
                  <option value="grocery">Grocery</option>
                  <option value="fashion">Fashion</option>
                  <option value="electronics">Electronics</option>
                  <option value="footwear">Footwear</option>
                  <option value="pharmacy">Pharmacy</option>
                  <option value="department">Department Store</option>
                  <option value="wholesale">Wholesale</option>
                </Select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <Input
                  placeholder="Primary GSTIN"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                />
                <Input
                  placeholder="PAN"
                  value={pan}
                  onChange={(e) => setPan(e.target.value.toUpperCase())}
                />
                <Input
                  placeholder="State Code (27)"
                  maxLength={2}
                  value={stateCode}
                  onChange={(e) => setStateCode(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <Input placeholder="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
                <Input type="email" placeholder="Corporate Email" value={email} onChange={(e) => setEmail(e.target.value)} />
                <Input placeholder="Invoice Prefix" value={invoicePrefix} onChange={(e) => setInvoicePrefix(e.target.value.toUpperCase())} />
              </div>
              <Input
                placeholder="Registered Corporate Address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
              <Button type="submit">Save Company Profile</Button>
            </form>

            <div className="border-t border-[#E2E8F0] dark:border-slate-800 pt-3">
              <div className="text-xs font-semibold mb-2">Additional GST Registrations</div>
              <form onSubmit={handleAddGst} className="grid grid-cols-4 gap-2 mb-2">
                <Input
                  required
                  placeholder="GSTIN"
                  value={extraGstin}
                  onChange={(e) => setExtraGstin(e.target.value.toUpperCase())}
                  className="col-span-2"
                />
                <Input
                  required
                  maxLength={2}
                  placeholder="State"
                  value={extraStateCode}
                  onChange={(e) => setExtraStateCode(e.target.value)}
                />
                <Button type="submit" variant="outline">Add GST</Button>
              </form>
              <div className="space-y-1">
                {(company?.gstRegistrations ?? []).map((g) => (
                  <div key={g.id} className="flex justify-between text-xs border rounded px-2.5 py-1.5 border-[#E2E8F0] dark:border-slate-800">
                    <span className="font-mono">{g.gstin}</span>
                    <Badge variant="neutral">State {g.stateCode}</Badge>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Add Store or Optional Stockroom</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <form onSubmit={handleCreateLocation} className="space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <Select
                  aria-label="Location type"
                  value={locKind}
                  onChange={(e) => setLocKind(e.target.value as 'store' | 'warehouse')}
                >
                  <option value="store">Retail Store</option>
                  <option value="warehouse">Warehouse / Stockroom</option>
                </Select>
                <Input
                  required
                  maxLength={2}
                  placeholder="State Code (27)"
                  value={locStateCode}
                  onChange={(e) => setLocStateCode(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Input
                  required
                  placeholder="Store / Stockroom Name"
                  value={locName}
                  onChange={(e) => setLocName(e.target.value)}
                />
                <Input
                  required
                  placeholder="Unique Code (STR-002)"
                  value={locCode}
                  onChange={(e) => setLocCode(e.target.value.toUpperCase())}
                />
              </div>
              <Input
                placeholder="Store Address"
                value={locAddress}
                onChange={(e) => setLocAddress(e.target.value)}
              />
              {locKind === 'store' && (
                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={hasStockroom}
                    onChange={(e) => setHasStockroom(e.target.checked)}
                  />
                  Provision paired store stockroom location
                </label>
              )}
              <Button type="submit">Create {locKind === 'store' ? 'Store' : 'Warehouse'}</Button>
            </form>

            <div className="space-y-1.5 pt-2 border-t border-[#E2E8F0] dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-500 uppercase">Active Stores</div>
              {(storesQuery.data ?? []).map((s) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between rounded border border-[#E2E8F0] dark:border-slate-800 px-3 py-1.5 text-xs"
                >
                  <span>
                    <strong className="font-mono">{s.code}</strong> — {s.locations?.name ?? 'Store'}
                  </span>
                  <Badge variant="success">Store</Badge>
                </div>
              ))}
              {(warehousesQuery.data ?? []).map((w) => (
                <div
                  key={w.id}
                  className="flex items-center justify-between rounded border border-[#E2E8F0] dark:border-slate-800 px-3 py-1.5 text-xs"
                >
                  <span>
                    <strong className="font-mono">{w.code}</strong> — {w.locations?.name ?? 'Warehouse'}
                  </span>
                  <Badge variant="neutral">Stockroom</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
