export interface CatalogProductRow {
  id: string;
  variantId: string;
  name: string;
  sku: string;
  hsn: string | null;
  sellingPriceMinor: number;
  active: boolean;
}
