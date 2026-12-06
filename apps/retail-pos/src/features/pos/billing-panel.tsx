'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Barcode,
  CreditCard,
  Minus,
  PauseCircle,
  Plus,
  Printer,
  RefreshCw,
  ShoppingCart,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { calculateInvoiceTotals } from '@retail-erp/billing-engine';
import { formatInrFromMinor, generateIdempotencyKey } from '@retail-erp/utils';
import { assertOfflinePaymentAllowed } from '@retail-erp/sync-engine';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Select, useErp } from '@retail-erp/ui';
import { usePosCart } from '../../hooks/use-pos-cart';
import { fetchPosCatalog, holdPosBill, submitPosInvoice } from '../../services/pos.service';
import {
  cacheCatalogItems,
  enqueueOfflineEvent,
  listOfflineEvents,
  readCachedCatalog,
} from '../../lib/indexeddb-offline';
import type { PosCatalogProduct } from '../../types/pos';
import type { PaymentMethod, PaymentProviderCode } from '@retail-erp/types';

export function BillingPanel() {
  const { selection, pushToast } = useErp();
  const locationId = selection.locationId || '';
  const barcodeInputRef = useRef<HTMLInputElement>(null);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [online, setOnline] = useState(true);
  const [pendingOfflineCount, setPendingOfflineCount] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  const {
    items,
    customerId,
    customerName,
    invoiceType,
    placeOfSupply,
    cartDiscountMinor,
    paperFormat,
    tenders,
    addItem,
    updateQty,
    removeItem,
    setInvoiceType,
    setPlaceOfSupply,
    setCartDiscountMinor,
    setPaperFormat,
    setTenders,
    clearCart,
  } = usePosCart();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setOnline(window.navigator.onLine);
    const onUp = () => setOnline(true);
    const onDown = () => setOnline(false);
    window.addEventListener('online', onUp);
    window.addEventListener('offline', onDown);
    return () => {
      window.removeEventListener('online', onUp);
      window.removeEventListener('offline', onDown);
    };
  }, []);

  useEffect(() => {
    void listOfflineEvents().then((ev) =>
      setPendingOfflineCount(ev.filter((e) => e.status !== 'synced').length),
    );
  }, [items.length]);

  const catalogQuery = useQuery({
    queryKey: ['pos-catalog', locationId],
    enabled: Boolean(locationId),
    queryFn: async () => {
      try {
        const fresh = await fetchPosCatalog(locationId);
        await cacheCatalogItems(fresh);
        return fresh;
      } catch {
        return readCachedCatalog<PosCatalogProduct>();
      }
    },
  });

  const catalog = catalogQuery.data ?? [];
  const categories = useMemo(
    () => ['ALL', ...Array.from(new Set(catalog.map((p) => p.categoryName || 'General')))],
    [catalog],
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((p) => {
      const catMatch = categoryFilter === 'ALL' || (p.categoryName || 'General') === categoryFilter;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.barcode ?? '').toLowerCase().includes(q)
      );
    });
  }, [catalog, categoryFilter, search]);

  const invoiceTotals = useMemo(() => {
    if (items.length === 0) return null;
    return calculateInvoiceTotals({
      invoiceType,
      sellerStateCode: '27',
      placeOfSupplyStateCode: placeOfSupply,
      cartDiscountMinor,
      enableRoundOff: true,
      lines: items.map((i) => ({
        variantId: i.variantId,
        sku: i.sku,
        name: i.name,
        hsn: i.hsn,
        quantity: i.quantity,
        unitPriceMinor: i.overridePriceMinor ?? i.sellingPriceMinor,
        taxRatePercent: i.taxRatePercent,
        taxInclusive: i.taxInclusive,
        discountMinor: i.manualDiscountMinor,
      })),
    });
  }, [cartDiscountMinor, invoiceType, items, placeOfSupply]);

  const grandTotalMinor = invoiceTotals?.grandTotalMinor ?? 0;
  const paidMinor = tenders.reduce((sum, t) => sum + t.amountMinor, 0);
  const remainingMinor = Math.max(0, grandTotalMinor - paidMinor);

  function handleBarcodeScan(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const q = search.trim().toLowerCase();
    const match = catalog.find(
      (p) => p.sku.toLowerCase() === q || (p.barcode ?? '').toLowerCase() === q,
    );
    if (match) {
      addItem(match, 1);
      setSearch('');
      barcodeInputRef.current?.focus();
    } else {
      pushToast({ title: 'Item not found', description: `No SKU/barcode matching "${search}"`, variant: 'warning' });
    }
  }

  async function handleCheckout() {
    if (!locationId || items.length === 0 || !invoiceTotals) return;
    setSubmitting(true);
    const idempotencyKey = generateIdempotencyKey('pos-inv');
    const payload = {
      locationId,
      registerId: selection.registerId ?? undefined,
      customerId: customerId ?? undefined,
      invoiceType,
      placeOfSupply,
      cartDiscountMinor,
      idempotencyKey,
      items: items.map((i) => ({
        variantId: i.variantId,
        quantity: i.quantity,
        manualDiscountMinor: i.manualDiscountMinor,
        overridePriceMinor: i.overridePriceMinor,
      })),
      payments: tenders.filter((t) => t.amountMinor > 0).map(({ method, provider, amountMinor, reference }) => ({
        method,
        provider,
        amountMinor,
        reference,
      })),
    };

    try {
      if (!online) {
        assertOfflinePaymentAllowed(payload.payments.map((p) => p.method));
        await enqueueOfflineEvent({
          localId: idempotencyKey,
          eventKey: idempotencyKey,
          deviceId: 'browser-pos-local',
          locationId,
          operation: 'offline_cash_sale',
          payload,
          createdAt: new Date().toISOString(),
          attempts: 0,
          status: 'queued',
        });
        setPendingOfflineCount((c) => c + 1);
        clearCart();
        pushToast({
          title: 'Queued offline cash bill',
          description: 'Invoice saved locally in IndexedDB outbox for synchronization.',
          variant: 'warning',
        });
        return;
      }

      const res = await submitPosInvoice(payload);
      clearCart();
      pushToast({
        title: `Invoice ${res.invoiceNo} posted`,
        description: `Total ${formatInrFromMinor(res.grandTotalMinor)} • ${res.status}`,
        variant: 'success',
      });
      void catalogQuery.refetch();
    } catch (err) {
      pushToast({
        title: 'Checkout failed',
        description: err instanceof Error ? err.message : 'Unable to complete checkout',
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleHoldBill() {
    if (!locationId || items.length === 0) return;
    try {
      await holdPosBill({ locationId, payload: { items, customerName, cartDiscountMinor } });
      clearCart();
      pushToast({ title: 'Bill held', description: 'Saved to held bills queue.', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Hold failed',
        description: err instanceof Error ? err.message : 'Unable to hold bill',
        variant: 'error',
      });
    }
  }

  return (
    <div className="space-y-3">
      {/* Compact POS Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2">
        <div className="flex items-center gap-2">
          <Badge variant={online ? 'success' : 'warning'}>
            {online ? <Wifi className="h-3 w-3 mr-1" /> : <WifiOff className="h-3 w-3 mr-1" />}
            {online ? 'Online Central Sync' : 'Offline Cash Mode'}
          </Badge>
          {pendingOfflineCount > 0 && (
            <Badge variant="warning">{pendingOfflineCount} pending sync</Badge>
          )}
        </div>
        <div className="flex items-center gap-2">
          <Select
            aria-label="Invoice paper format"
            value={paperFormat}
            onChange={(e) => setPaperFormat(e.target.value as '58mm' | '80mm' | 'A4')}
            className="h-8 w-28 text-xs"
          >
            <option value="58mm">58mm Thermal</option>
            <option value="80mm">80mm Thermal</option>
            <option value="A4">A4 Tax Inv</option>
          </Select>
          <Button size="sm" variant="outline" onClick={() => void catalogQuery.refetch()}>
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Three-Panel Retail Billing Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Panel: Barcode, Search, Categories, Product Grid */}
        <Card className="lg:col-span-4 flex flex-col">
          <CardHeader className="py-3 space-y-2">
            <div className="relative">
              <Barcode className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
              <Input
                ref={barcodeInputRef}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={handleBarcodeScan}
                placeholder="Scan barcode / SKU or search product..."
                className="pl-9"
              />
            </div>
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium shrink-0 cursor-pointer ${
                    categoryFilter === cat
                      ? 'bg-[#2563EB] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </CardHeader>
          <CardContent className="p-3 grid grid-cols-2 gap-2 max-h-[600px] overflow-y-auto">
            {filteredProducts.length === 0 ? (
              <div className="col-span-2 text-center text-xs text-slate-500 py-8">
                {locationId
                  ? 'No matching products in catalog for this location.'
                  : 'Select an active store location in the top bar.'}
              </div>
            ) : (
              filteredProducts.map((p) => (
                <button
                  key={p.variantId}
                  type="button"
                  onClick={() => addItem(p, 1)}
                  className="text-left rounded-md border border-[#E2E8F0] dark:border-slate-800 p-2.5 hover:border-[#2563EB] hover:bg-blue-50/40 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-[#0F172A] dark:text-slate-100 truncate">
                    {p.name}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">SKU: {p.sku}</div>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-xs font-bold text-[#2563EB]">
                      {formatInrFromMinor(p.sellingPriceMinor)}
                    </span>
                    <Badge variant={p.availableStock > 0 ? 'success' : 'error'}>
                      Qty {p.availableStock}
                    </Badge>
                  </div>
                </button>
              ))
            )}
          </CardContent>
        </Card>

        {/* Center Panel: Active Billing Cart */}
        <Card className="lg:col-span-5 flex flex-col">
          <CardHeader className="py-3 flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <ShoppingCart className="h-4 w-4 text-[#2563EB]" />
              Active Cart ({items.length})
            </CardTitle>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={handleHoldBill} disabled={items.length === 0}>
                <PauseCircle className="h-3.5 w-3.5" />
                Hold
              </Button>
              <Button size="sm" variant="ghost" onClick={clearCart} disabled={items.length === 0}>
                Clear
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0 flex-1 overflow-y-auto max-h-[600px]">
            {items.length === 0 ? (
              <div className="py-16 text-center text-xs text-slate-500">
                Scan a barcode or tap a product on the left to start billing.
              </div>
            ) : (
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-900 border-b border-[#E2E8F0] dark:border-slate-800">
                  <tr>
                    <th className="px-3 py-2 text-left">Item</th>
                    <th className="px-2 py-2 text-center">Qty</th>
                    <th className="px-2 py-2 text-right">Rate</th>
                    <th className="px-2 py-2 text-right">GST</th>
                    <th className="px-3 py-2 text-right">Total</th>
                    <th className="px-2 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-slate-800">
                  {items.map((item, idx) => {
                    const calc = invoiceTotals?.lines[idx];
                    return (
                      <tr key={item.variantId}>
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-slate-900 dark:text-slate-100">
                            {item.name}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {item.sku} {item.hsn ? `• HSN ${item.hsn}` : ''}
                          </div>
                        </td>
                        <td className="px-2 py-2.5">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              aria-label="Decrease quantity"
                              onClick={() => updateQty(item.variantId, item.quantity - 1)}
                              className="h-6 w-6 rounded border border-slate-300 dark:border-slate-700 flex items-center justify-center cursor-pointer"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="w-7 text-center font-semibold">{item.quantity}</span>
                            <button
                              type="button"
                              aria-label="Increase quantity"
                              onClick={() => updateQty(item.variantId, item.quantity + 1)}
                              className="h-6 w-6 rounded border border-slate-300 dark:border-slate-700 flex items-center justify-center cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          {formatInrFromMinor(item.sellingPriceMinor)}
                        </td>
                        <td className="px-2 py-2.5 text-right text-slate-500">
                          {calc ? formatInrFromMinor(calc.gst.totalTaxMinor) : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold">
                          {calc ? formatInrFromMinor(calc.lineTotalMinor) : '—'}
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          <button
                            type="button"
                            aria-label="Remove item"
                            onClick={() => removeItem(item.variantId)}
                            className="text-slate-400 hover:text-[#DC2626] cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </CardContent>
        </Card>

        {/* Right Panel: Customer, GST Summary, Hybrid Tender & Checkout */}
        <Card className="lg:col-span-3 flex flex-col">
          <CardHeader className="py-3">
            <CardTitle>Checkout & GST Summary</CardTitle>
          </CardHeader>
          <CardContent className="p-4 space-y-4">
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Customer: <strong className="text-slate-900 dark:text-slate-100">{customerName}</strong>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Select
                  aria-label="Invoice type"
                  value={invoiceType}
                  onChange={(e) => setInvoiceType(e.target.value as 'B2B' | 'B2C')}
                  className="h-8 text-xs"
                >
                  <option value="B2C">B2C Invoice</option>
                  <option value="B2B">B2B GST</option>
                </Select>
                <Input
                  aria-label="Place of supply state code"
                  value={placeOfSupply}
                  maxLength={2}
                  onChange={(e) => setPlaceOfSupply(e.target.value.toUpperCase())}
                  placeholder="POS State (27)"
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div className="rounded-md bg-slate-50 dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 p-3 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Subtotal</span>
                <span>{formatInrFromMinor(invoiceTotals?.subtotalMinor ?? 0)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Cart Discount (₹)</span>
                <Input
                  type="number"
                  min={0}
                  step="1"
                  value={Math.round(cartDiscountMinor / 100)}
                  onChange={(e) => setCartDiscountMinor(Math.max(0, Number(e.target.value) * 100))}
                  className="h-7 w-20 text-right text-xs"
                />
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">CGST</span>
                <span>{formatInrFromMinor(invoiceTotals?.cgstTotalMinor ?? 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">SGST</span>
                <span>{formatInrFromMinor(invoiceTotals?.sgstTotalMinor ?? 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">IGST</span>
                <span>{formatInrFromMinor(invoiceTotals?.igstTotalMinor ?? 0)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Round Off</span>
                <span>{formatInrFromMinor(invoiceTotals?.roundOffMinor ?? 0)}</span>
              </div>
              <div className="pt-2 border-t border-[#E2E8F0] dark:border-slate-800 flex justify-between text-sm font-bold text-[#0F172A] dark:text-white">
                <span>Grand Total</span>
                <span>{formatInrFromMinor(grandTotalMinor)}</span>
              </div>
            </div>

            {/* Hybrid Split Payment Controls */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">Payment Splits</span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setTenders([
                      ...tenders,
                      {
                        id: `${Date.now()}`,
                        method: 'upi',
                        provider: 'razorpay',
                        amountMinor: remainingMinor,
                      },
                    ])
                  }
                >
                  + Add Tender
                </Button>
              </div>
              {tenders.map((t, index) => (
                <div key={t.id} className="grid grid-cols-12 gap-1.5 items-center">
                  <Select
                    aria-label="Payment method"
                    value={t.method}
                    onChange={(e) => {
                      const next = [...tenders];
                      next[index] = {
                        ...t,
                        method: e.target.value as PaymentMethod,
                        provider:
                          e.target.value === 'upi' ||
                          e.target.value === 'debit_card' ||
                          e.target.value === 'credit_card'
                            ? t.provider ?? 'razorpay'
                            : undefined,
                      };
                      setTenders(next);
                    }}
                    className="col-span-5 h-8 text-xs"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI QR</option>
                    <option value="debit_card">Debit Card</option>
                    <option value="credit_card">Credit Card</option>
                    <option value="store_credit">Store Credit</option>
                    <option value="gift_voucher">Gift Voucher</option>
                  </Select>
                  {t.method === 'upi' || t.method === 'debit_card' || t.method === 'credit_card' ? (
                    <Select
                      aria-label="Payment provider"
                      value={t.provider ?? 'razorpay'}
                      onChange={(e) => {
                        const next = [...tenders];
                        next[index] = { ...t, provider: e.target.value as PaymentProviderCode };
                        setTenders(next);
                      }}
                      className="col-span-3 h-8 text-xs"
                    >
                      <option value="razorpay">Razorpay</option>
                      <option value="phonepe">PhonePe</option>
                      <option value="paytm">Paytm</option>
                      <option value="pinelabs">Pine Labs</option>
                      <option value="worldline">Worldline</option>
                      <option value="cashfree">Cashfree</option>
                      <option value="bharatpe">BharatPe</option>
                    </Select>
                  ) : (
                    <div className="col-span-3 text-[11px] text-slate-400 text-center">Direct</div>
                  )}
                  <Input
                    aria-label="Tender amount"
                    type="number"
                    min={0}
                    step="0.01"
                    value={(t.amountMinor / 100).toFixed(2)}
                    onChange={(e) => {
                      const next = [...tenders];
                      next[index] = {
                        ...t,
                        amountMinor: Math.max(0, Math.round(Number(e.target.value) * 100)),
                      };
                      setTenders(next);
                    }}
                    className="col-span-4 h-8 text-xs text-right"
                  />
                </div>
              ))}
              <div className="flex justify-between text-xs pt-1">
                <span className="text-slate-500">Paid: {formatInrFromMinor(paidMinor)}</span>
                <span className={remainingMinor === 0 ? 'text-[#16A34A] font-semibold' : 'text-[#F59E0B] font-semibold'}>
                  Remaining: {formatInrFromMinor(remainingMinor)}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => window.print()}
                disabled={items.length === 0}
              >
                <Printer className="h-4 w-4" />
                Print
              </Button>
              <Button
                onClick={() => void handleCheckout()}
                disabled={submitting || items.length === 0 || (online && remainingMinor > 0)}
              >
                <CreditCard className="h-4 w-4" />
                {submitting ? 'Posting...' : 'Complete Sale'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
