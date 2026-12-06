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
  gstRegistrations?: Array<{
    id: string;
    gstin: string;
    stateCode: string;
    legalName: string;
    isPrimary: boolean;
  }>;
}

export function CompanyProfileView() {
  const { pushToast } = useErp();
  const qc = useQueryClient();

  const companiesQuery = useQuery({
    queryKey: ['companies'],
    queryFn: () => apiFetch<CompanyItem[]>('/companies'),
  });

  const company = companiesQuery.data?.[0];

  const [companyName, setCompanyName] = useState('');
  const [gstin, setGstin] = useState('');
  const [pan, setPan] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [stateCode, setStateCode] = useState('27');
  const [fyStartMonth, setFyStartMonth] = useState('4');
  const [invoicePrefix, setInvoicePrefix] = useState('INV');
  const [vertical, setVertical] = useState('general_retail');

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
    setFyStartMonth(String(company.financialYearStartMonth ?? 4));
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
          financialYearStartMonth: Number(fyStartMonth),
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

  if (companiesQuery.isLoading) return <LoadingSkeleton rows={4} />;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Company Identity, Tax &amp; Invoice Settings</CardTitle>
          <Badge variant="primary">Single Company Authority</Badge>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveCompany} className="space-y-3">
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
              <Input
                type="email"
                placeholder="Corporate Email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <Input
                placeholder="Invoice Prefix"
                value={invoicePrefix}
                onChange={(e) => setInvoicePrefix(e.target.value.toUpperCase())}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Select
                aria-label="Financial year start month"
                value={fyStartMonth}
                onChange={(e) => setFyStartMonth(e.target.value)}
              >
                <option value="4">Financial Year: Apr – Mar (India)</option>
                <option value="1">Financial Year: Jan – Dec</option>
              </Select>
              <Input readOnly value="Currency: INR (₹)" />
            </div>
            <Input
              placeholder="Registered Corporate Address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
            <Button type="submit">Save Company Profile</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>State-Wise GST Registrations</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <form onSubmit={handleAddGst} className="space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <Input
                required
                maxLength={15}
                placeholder="15-char GSTIN"
                value={extraGstin}
                onChange={(e) => setExtraGstin(e.target.value.toUpperCase())}
                className="col-span-2"
              />
              <Input
                required
                maxLength={2}
                placeholder="State Code"
                value={extraStateCode}
                onChange={(e) => setExtraStateCode(e.target.value)}
              />
            </div>
            <div className="flex gap-2">
              <Input
                placeholder="Registered Legal Trade Name"
                value={extraLegalName}
                onChange={(e) => setExtraLegalName(e.target.value)}
              />
              <Button type="submit" variant="outline">
                Add GSTIN
              </Button>
            </div>
          </form>

          <div className="space-y-1.5 pt-2 border-t border-[#E2E8F0] dark:border-slate-800">
            {(company?.gstRegistrations ?? []).length === 0 ? (
              <div className="text-xs text-slate-500">
                No additional state GST registrations configured yet.
              </div>
            ) : (
              (company?.gstRegistrations ?? []).map((g) => (
                <div
                  key={g.id}
                  className="flex items-center justify-between text-xs border rounded px-3 py-2 border-[#E2E8F0] dark:border-slate-800"
                >
                  <div>
                    <div className="font-mono font-semibold">{g.gstin}</div>
                    <div className="text-slate-500">{g.legalName}</div>
                  </div>
                  <Badge variant="neutral">State {g.stateCode}</Badge>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
