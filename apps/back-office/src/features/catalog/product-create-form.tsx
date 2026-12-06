'use client';

import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button, Card, CardContent, CardHeader, CardTitle, Input, useErp } from '@retail-erp/ui';
import { createProduct } from '../../services/back-office.service';

export function ProductCreateForm() {
  const { pushToast } = useErp();
  const qc = useQueryClient();
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [hsn, setHsn] = useState('');
  const [priceRupees, setPriceRupees] = useState('100');
  const [barcode, setBarcode] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await createProduct({
        name,
        sku,
        hsn: hsn || undefined,
        sellingPriceMinor: Math.round(Number(priceRupees) * 100),
        barcodes: barcode ? [barcode] : undefined,
      });
      setName('');
      setSku('');
      setHsn('');
      setBarcode('');
      await qc.invalidateQueries({ queryKey: ['back-office-products'] });
      pushToast({ title: 'Product created', variant: 'success' });
    } catch (err) {
      pushToast({
        title: 'Failed to save product',
        description: err instanceof Error ? err.message : 'Error',
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Add Product & Variant</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-6 gap-2">
          <Input required placeholder="Product Name" value={name} onChange={(e) => setName(e.target.value)} />
          <Input required placeholder="SKU" value={sku} onChange={(e) => setSku(e.target.value)} />
          <Input placeholder="HSN/SAC" value={hsn} onChange={(e) => setHsn(e.target.value)} />
          <Input
            required
            type="number"
            min="0"
            step="0.01"
            placeholder="Selling Price (INR)"
            value={priceRupees}
            onChange={(e) => setPriceRupees(e.target.value)}
          />
          <Input placeholder="Barcode (optional)" value={barcode} onChange={(e) => setBarcode(e.target.value)} />
          <Button type="submit" disabled={submitting}>
            {submitting ? 'Saving...' : 'Save Product'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
