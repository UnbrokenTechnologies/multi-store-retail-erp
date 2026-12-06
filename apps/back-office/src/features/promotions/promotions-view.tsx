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
import { useCatalog } from '../../hooks/use-catalog';

export function PromotionsView() {
  const { selection, user, pushToast } = useErp();
  const qc = useQueryClient();
  const catalogQuery = useCatalog();

  const offersQuery = useQuery({
    queryKey: ['bo-offers', user?.companyId],
    enabled: Boolean(user?.companyId),
    queryFn: () => apiFetch<Array<{ id: string; name: string; active: boolean; rules: Record<string, unknown> }>>('/promotions/offers'),
  });

  const [offerName, setOfferName] = useState('');
  const [kind, setKind] = useState<'percentage' | 'fixed_amount' | 'bogo'>('percentage');
  const [percentOff, setPercentOff] = useState('10');

  const [overrideVariantId, setOverrideVariantId] = useState('');
  const [overridePriceRupees, setOverridePriceRupees] = useState('');
  const [overrideAvailable, setOverrideAvailable] = useState(true);

  async function createOffer(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/promotions/offers', {
        method: 'POST',
        body: {
          name: offerName,
          rules: {
            kind,
            percentOff: kind === 'percentage' ? Number(percentOff) : undefined,
            locationIds: selection.locationId ? [selection.locationId] : undefined,
            stackable: true,
          },
          active: true,
        },
      });
      setOfferName('');
      await qc.invalidateQueries({ queryKey: ['bo-offers'] });
      pushToast({ title: 'Promotion offer created', variant: 'success' });
    } catch (err) {
      pushToast({ title: 'Offer failed', description: err instanceof Error ? err.message : 'Error', variant: 'error' });
    }
  }

  async function saveStoreOverride(e: React.FormEvent) {
    e.preventDefault();
    const loc = selection.locationId || user?.locationIds[0];
    const varId = overrideVariantId || catalogQuery.data?.[0]?.variantId;
    if (!loc || !varId) return;
    try {
      await apiFetch(`/stores/${loc}/catalog-overrides`, {
        method: 'POST',
        body: {
          locationId: loc,
          variantId: varId,
          available: overrideAvailable,
          sellingPriceMinor: overridePriceRupees ? Math.round(Number(overridePriceRupees) * 100) : null,
        },
      });
      pushToast({ title: 'Store pricing & availability updated', variant: 'success' });
    } catch (err) {
      pushToast({ title: 'Override failed', description: err instanceof Error ? err.message : 'Error', variant: 'error' });
    }
  }

  if (offersQuery.isLoading) return <LoadingSkeleton rows={4} />;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Create Store / Company Promotion</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <form onSubmit={createOffer} className="grid grid-cols-3 gap-2">
              <Input required placeholder="Offer Name" value={offerName} onChange={(e) => setOfferName(e.target.value)} />
              <Select aria-label="Offer kind" value={kind} onChange={(e) => setKind(e.target.value as 'percentage' | 'fixed_amount' | 'bogo')}>
                <option value="percentage">Percentage Off</option>
                <option value="fixed_amount">Fixed Discount</option>
                <option value="bogo">Buy One Get One</option>
              </Select>
              <Input type="number" placeholder="% Off" value={percentOff} onChange={(e) => setPercentOff(e.target.value)} />
              <Button type="submit" className="col-span-3">Save Offer</Button>
            </form>
            <div className="space-y-1.5 pt-2">
              {(offersQuery.data ?? []).map((o) => (
                <div key={o.id} className="flex justify-between items-center text-xs border rounded px-3 py-2 border-[#E2E8F0] dark:border-slate-800">
                  <span className="font-medium">{o.name}</span>
                  <Badge variant={o.active ? 'success' : 'neutral'}>{o.active ? 'Active' : 'Inactive'}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Store-Specific Pricing &amp; Availability</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveStoreOverride} className="space-y-3">
              <Select
                aria-label="Product variant"
                value={overrideVariantId || catalogQuery.data?.[0]?.variantId || ''}
                onChange={(e) => setOverrideVariantId(e.target.value)}
              >
                {(catalogQuery.data ?? []).map((p) => (
                  <option key={p.variantId} value={p.variantId}>
                    {p.sku} — {p.name}
                  </option>
                ))}
              </Select>
              <Input
                type="number"
                step="0.01"
                placeholder="Store-specific Selling Price (INR, blank = central catalog)"
                value={overridePriceRupees}
                onChange={(e) => setOverridePriceRupees(e.target.value)}
              />
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={overrideAvailable}
                  onChange={(e) => setOverrideAvailable(e.target.checked)}
                />
                Available for billing in selected store
              </label>
              <Button type="submit">Save Store Override</Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
