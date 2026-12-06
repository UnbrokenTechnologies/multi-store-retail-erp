import { apiFetch } from '@retail-erp/ui';
import type { PosCatalogProduct } from '../types/pos';

export async function fetchPosCatalog(locationId: string): Promise<PosCatalogProduct[]> {
  return apiFetch<PosCatalogProduct[]>(`/pos/catalog?locationId=${encodeURIComponent(locationId)}`);
}

export async function submitPosInvoice(payload: unknown) {
  return apiFetch<{
    invoiceId: string;
    invoiceNo: string;
    grandTotalMinor: number;
    status: string;
  }>('/pos/invoices', {
    method: 'POST',
    body: payload,
  });
}

export async function holdPosBill(payload: { locationId: string; payload: unknown }) {
  return apiFetch<{ id: string }>('/pos/held-bills', {
    method: 'POST',
    body: payload,
  });
}

export async function listHeldBills(locationId: string) {
  return apiFetch<Array<{ id: string; createdAt: string; payload: unknown }>>(
    `/pos/held-bills?locationId=${encodeURIComponent(locationId)}`,
  );
}
