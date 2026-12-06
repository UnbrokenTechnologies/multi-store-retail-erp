'use client';

import React from 'react';
import type { ColumnDef } from '@tanstack/react-table';
import { Badge, Card, CardContent, CardHeader, CardTitle, DataTable, ErrorState, LoadingSkeleton } from '@retail-erp/ui';
import { useCatalog } from '../../hooks/use-catalog';
import { formatMoney } from '../../lib/formatters';
import type { CatalogProductRow } from '../../types/catalog';

const COLUMNS: ColumnDef<CatalogProductRow, unknown>[] = [
  { accessorKey: 'sku', header: 'SKU' },
  { accessorKey: 'name', header: 'Product Name' },
  { accessorKey: 'hsn', header: 'HSN/SAC', cell: ({ row }) => row.original.hsn || '—' },
  {
    accessorKey: 'sellingPriceMinor',
    header: 'Selling Price',
    cell: ({ row }) => formatMoney(row.original.sellingPriceMinor),
  },
  {
    accessorKey: 'active',
    header: 'Status',
    cell: ({ row }) => (
      <Badge variant={row.original.active ? 'success' : 'neutral'}>
        {row.original.active ? 'Active' : 'Inactive'}
      </Badge>
    ),
  },
];

export function CatalogView() {
  const query = useCatalog();

  return (
    <Card>
      <CardHeader>
        <CardTitle>Product Catalog & Variants</CardTitle>
      </CardHeader>
      <CardContent>
        {query.isLoading && <LoadingSkeleton rows={5} />}
        {query.isError && (
          <ErrorState
            message={query.error instanceof Error ? query.error.message : 'Failed to load catalog'}
            onRetry={() => void query.refetch()}
          />
        )}
        {query.data && (
          <DataTable
            data={query.data}
            columns={COLUMNS}
            searchPlaceholder="Search SKU, product name, HSN..."
          />
        )}
      </CardContent>
    </Card>
  );
}
