import type { GstBreakdown, InvoiceType } from '@retail-erp/types';
import {
  assertSafeIntegerMinor,
  multiplyQuantityMinor,
  roundToNearestRupeeMinor,
} from '@retail-erp/utils';

export interface BillingLineInput {
  variantId: string;
  sku: string;
  name: string;
  hsn?: string | null;
  quantity: number;
  unitPriceMinor: number;
  taxRatePercent: number;
  taxInclusive: boolean;
  discountMinor?: number;
}

export interface CalculatedLineItem extends BillingLineInput {
  grossMinor: number;
  discountMinor: number;
  netAfterDiscountMinor: number;
  gst: GstBreakdown;
  lineTotalMinor: number;
}

export interface InvoiceCalculationInput {
  invoiceType: InvoiceType;
  sellerStateCode: string;
  placeOfSupplyStateCode?: string | null;
  cartDiscountMinor?: number;
  enableRoundOff?: boolean;
  lines: BillingLineInput[];
}

export interface CalculatedInvoice {
  invoiceType: InvoiceType;
  isInterstate: boolean;
  subtotalMinor: number;
  lineDiscountTotalMinor: number;
  cartDiscountMinor: number;
  taxableTotalMinor: number;
  cgstTotalMinor: number;
  sgstTotalMinor: number;
  igstTotalMinor: number;
  taxTotalMinor: number;
  roundOffMinor: number;
  grandTotalMinor: number;
  lines: CalculatedLineItem[];
}

export function calculateGstBreakdown(params: {
  amountMinor: number;
  ratePercent: number;
  taxInclusive: boolean;
  isInterstate: boolean;
}): GstBreakdown {
  assertSafeIntegerMinor(params.amountMinor, 'amountMinor');
  if (params.ratePercent < 0 || params.ratePercent > 100) {
    throw new Error('GST ratePercent must be between 0 and 100');
  }

  let taxableMinor: number;
  let totalTaxMinor: number;

  if (params.ratePercent === 0 || params.amountMinor === 0) {
    taxableMinor = params.amountMinor;
    totalTaxMinor = 0;
  } else if (params.taxInclusive) {
    taxableMinor = Math.round((params.amountMinor * 100) / (100 + params.ratePercent));
    totalTaxMinor = params.amountMinor - taxableMinor;
  } else {
    taxableMinor = params.amountMinor;
    totalTaxMinor = Math.round((params.amountMinor * params.ratePercent) / 100);
  }

  let cgstMinor = 0;
  let sgstMinor = 0;
  let igstMinor = 0;

  if (params.isInterstate) {
    igstMinor = totalTaxMinor;
  } else {
    cgstMinor = Math.floor(totalTaxMinor / 2);
    sgstMinor = totalTaxMinor - cgstMinor;
  }

  return {
    taxableMinor,
    cgstMinor,
    sgstMinor,
    igstMinor,
    totalTaxMinor,
    isInterstate: params.isInterstate,
    ratePercent: params.ratePercent,
  };
}

export function calculateInvoiceTotals(input: InvoiceCalculationInput): CalculatedInvoice {
  if (!input.lines.length) {
    throw new Error('Invoice must contain at least one line item');
  }

  const posState = (input.placeOfSupplyStateCode || input.sellerStateCode).trim().toUpperCase();
  const sellerState = input.sellerStateCode.trim().toUpperCase();
  const isInterstate = posState !== sellerState;

  const preLines = input.lines.map((line) => {
    if (!Number.isFinite(line.quantity) || line.quantity <= 0) {
      throw new Error(`Invalid quantity for SKU ${line.sku}`);
    }
    const grossMinor = multiplyQuantityMinor(line.quantity, line.unitPriceMinor);
    const discountMinor = Math.min(grossMinor, Math.max(0, line.discountMinor ?? 0));
    return {
      ...line,
      grossMinor,
      discountMinor,
      netAfterLineDiscount: grossMinor - discountMinor,
    };
  });

  const subtotalMinor = preLines.reduce((s, l) => s + l.grossMinor, 0);
  const lineDiscountTotalMinor = preLines.reduce((s, l) => s + l.discountMinor, 0);
  const netBeforeCartDiscount = preLines.reduce((s, l) => s + l.netAfterLineDiscount, 0);
  const cartDiscountMinor = Math.min(netBeforeCartDiscount, Math.max(0, input.cartDiscountMinor ?? 0));

  let distributedCartDiscount = 0;
  const lines: CalculatedLineItem[] = preLines.map((line, index) => {
    const proRataCartDiscount =
      netBeforeCartDiscount === 0
        ? 0
        : index === preLines.length - 1
          ? cartDiscountMinor - distributedCartDiscount
          : Math.round((cartDiscountMinor * line.netAfterLineDiscount) / netBeforeCartDiscount);

    distributedCartDiscount += proRataCartDiscount;
    const netAfterDiscountMinor = Math.max(0, line.netAfterLineDiscount - proRataCartDiscount);
    const gst = calculateGstBreakdown({
      amountMinor: netAfterDiscountMinor,
      ratePercent: line.taxRatePercent,
      taxInclusive: line.taxInclusive,
      isInterstate,
    });
    const lineTotalMinor = line.taxInclusive
      ? netAfterDiscountMinor
      : netAfterDiscountMinor + gst.totalTaxMinor;

    return {
      ...line,
      discountMinor: line.discountMinor + proRataCartDiscount,
      netAfterDiscountMinor,
      gst,
      lineTotalMinor,
    };
  });

  const taxableTotalMinor = lines.reduce((s, l) => s + l.gst.taxableMinor, 0);
  const cgstTotalMinor = lines.reduce((s, l) => s + l.gst.cgstMinor, 0);
  const sgstTotalMinor = lines.reduce((s, l) => s + l.gst.sgstMinor, 0);
  const igstTotalMinor = lines.reduce((s, l) => s + l.gst.igstMinor, 0);
  const taxTotalMinor = cgstTotalMinor + sgstTotalMinor + igstTotalMinor;
  const rawTotal = lines.reduce((s, l) => s + l.lineTotalMinor, 0);

  const { roundedMinor, roundOffMinor } = input.enableRoundOff
    ? roundToNearestRupeeMinor(rawTotal)
    : { roundedMinor: rawTotal, roundOffMinor: 0 };

  return {
    invoiceType: input.invoiceType,
    isInterstate,
    subtotalMinor,
    lineDiscountTotalMinor,
    cartDiscountMinor,
    taxableTotalMinor,
    cgstTotalMinor,
    sgstTotalMinor,
    igstTotalMinor,
    taxTotalMinor,
    roundOffMinor,
    grandTotalMinor: roundedMinor,
    lines,
  };
}
