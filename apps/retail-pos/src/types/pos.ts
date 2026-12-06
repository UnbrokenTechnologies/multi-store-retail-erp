import type { InvoiceType, PaymentMethod, PaymentProviderCode, PrintPaperFormat } from '@retail-erp/types';

export interface PosCatalogProduct {
  variantId: string;
  productId: string;
  sku: string;
  barcode?: string | null;
  name: string;
  categoryName?: string | null;
  hsn?: string | null;
  sellingPriceMinor: number;
  taxRatePercent: number;
  taxInclusive: boolean;
  availableStock: number;
}

export interface PosCartItem extends PosCatalogProduct {
  quantity: number;
  manualDiscountMinor: number;
  overridePriceMinor?: number;
  batchId?: string;
  serialNumberId?: string;
}

export interface PosSplitTender {
  id: string;
  method: PaymentMethod;
  provider?: PaymentProviderCode;
  amountMinor: number;
  reference?: string;
}

export interface PosPrintPreference {
  format: PrintPaperFormat;
  invoiceType: InvoiceType;
}
