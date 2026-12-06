import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  calculateAuditVariances,
  validateAuditApprovalDecision,
} from '../../packages/audit-engine/src/index';
import {
  calculateExchangeSettlement,
  calculateInvoiceTotals,
} from '../../packages/billing-engine/src/index';
import {
  applyStockMovement,
  assertTransferTransition,
  evaluateTransferReceiving,
  InsufficientStockError,
  type StockLedgerStore,
} from '../../packages/inventory-engine/src/index';
import {
  validateHybridPayments,
  verifyHmacSha256Signature,
} from '../../packages/payment-engine/src/index';
import { evaluatePromotions } from '../../packages/promotion-engine/src/index';
import {
  assertPoTransition,
  evaluateGoodsReceiptProgress,
} from '../../packages/purchase-engine/src/index';
import {
  formatFinancialYearInvoiceNo,
  summarizeTaxByHsn,
} from '../../packages/tax-engine/src/index';

function createMemoryLedger(): StockLedgerStore {
  const balances = new Map<string, number>();
  const events = new Set<string>();
  return {
    hasEvent: (t, k) => events.has(`${t}:${k}`),
    getBalance: (t, l, v) => balances.get(`${t}:${l}:${v}`) ?? 0,
    getReserved: () => 0,
    setBalance: (t, l, v, qty) => {
      balances.set(`${t}:${l}:${v}`, qty);
    },
    appendMovement: (input) => {
      events.add(`${input.tenantId}:${input.eventKey}`);
    },
  };
}

describe('Core Domain Engines', () => {
  it('computes intrastate CGST+SGST, interstate IGST, HSN summary, and FY invoice numbers', () => {
    const intra = calculateInvoiceTotals({
      invoiceType: 'B2C',
      sellerStateCode: '27',
      placeOfSupplyStateCode: '27',
      lines: [
        {
          variantId: 'v1',
          sku: 'SKU-1',
          name: 'T-shirt',
          hsn: '6109',
          quantity: 2,
          unitPriceMinor: 50000,
          taxRatePercent: 18,
          taxInclusive: false,
        },
      ],
    });
    expect(intra.isInterstate).toBe(false);
    expect(intra.taxableTotalMinor).toBe(100000);
    expect(intra.cgstTotalMinor).toBe(9000);
    expect(intra.sgstTotalMinor).toBe(9000);
    expect(intra.igstTotalMinor).toBe(0);
    expect(intra.grandTotalMinor).toBe(118000);
    expect(summarizeTaxByHsn(intra.lines)[0]?.hsn).toBe('6109');

    const inter = calculateInvoiceTotals({
      invoiceType: 'B2B',
      sellerStateCode: '27',
      placeOfSupplyStateCode: '29',
      lines: [
        {
          variantId: 'v1',
          sku: 'SKU-1',
          name: 'T-shirt',
          quantity: 1,
          unitPriceMinor: 11800,
          taxRatePercent: 18,
          taxInclusive: true,
        },
      ],
    });
    expect(inter.isInterstate).toBe(true);
    expect(inter.taxableTotalMinor).toBe(10000);
    expect(inter.igstTotalMinor).toBe(1800);
    expect(inter.grandTotalMinor).toBe(11800);

    const invNo = formatFinancialYearInvoiceNo({
      prefix: 'INV',
      storeCode: 'STR-001',
      registerCode: 'POS1',
      sequenceNumber: 42,
      date: new Date('2026-12-06T10:00:00Z'),
    });
    expect(invNo).toBe('INV/2026-27/STR-001/POS1/000042');
  });

  it('prevents negative stock, deduplicates movements, and enforces transfer state machine', () => {
    const store = createMemoryLedger();
    const res1 = applyStockMovement(store, {
      tenantId: 't1',
      locationId: 'loc1',
      variantId: 'v1',
      quantityDelta: 10,
      eventKey: 'inward-1',
      reason: 'inward',
    });
    expect(res1.newQuantity).toBe(10);

    const dup = applyStockMovement(store, {
      tenantId: 't1',
      locationId: 'loc1',
      variantId: 'v1',
      quantityDelta: 10,
      eventKey: 'inward-1',
      reason: 'inward',
    });
    expect(dup.duplicate).toBe(true);

    expect(() =>
      applyStockMovement(store, {
        tenantId: 't1',
        locationId: 'loc1',
        variantId: 'v1',
        quantityDelta: -15,
        eventKey: 'sale-1',
        reason: 'sale',
      }),
    ).toThrow(InsufficientStockError);

    expect(() => assertTransferTransition('draft', 'pending_approval')).not.toThrow();
    expect(() => assertTransferTransition('received', 'cancelled')).toThrow();

    const partial = evaluateTransferReceiving({
      orderedByVariant: { v1: 100 },
      alreadyReceivedByVariant: { v1: 0 },
      receivingByVariant: { v1: 60 },
    });
    expect(partial.nextStatus).toBe('partially_received');
    expect(partial.remainingByVariant.v1).toBe(40);
  });

  it('validates partial GRN, exchange differences, and audit dual-control guards', () => {
    expect(() => assertPoTransition('draft', 'approved')).not.toThrow();
    const grn = evaluateGoodsReceiptProgress(
      [{ variantId: 'v1', orderedQuantity: 10, receivedSoFarQuantity: 0, unitCostMinor: 5000 }],
      [{ variantId: 'v1', receiveQuantity: 4 }],
    );
    expect(grn.nextStatus).toBe('partially_received');
    expect(grn.totalReceiptMinor).toBe(20000);

    const exch = calculateExchangeSettlement({
      returnedTotalMinor: 50000,
      replacementTotalMinor: 75000,
    });
    expect(exch).toEqual({ settlementType: 'customer_pays', differenceMinor: 25000 });

    const variance = calculateAuditVariances([
      { variantId: 'v1', expectedQuantity: 10, countedQuantity: 8, unitCostMinor: 10000 },
    ]);
    expect(variance.missingCount).toBe(1);
    expect(variance.totalVarianceValueMinor).toBe(-20000);

    expect(() =>
      validateAuditApprovalDecision({
        currentStatus: 'approved',
        countedByEmployeeIds: ['e1'],
        approverEmployeeId: 'e2',
      }),
    ).toThrow();
    expect(() =>
      validateAuditApprovalDecision({
        currentStatus: 'submitted',
        countedByEmployeeIds: ['e1'],
        approverEmployeeId: 'e1',
      }),
    ).toThrow();
  });

  it('evaluates promotions with expiry, coupon validation, and stacking caps', () => {
    const promoRes = evaluatePromotions(
      [
        {
          id: 'p1',
          name: '10% Off',
          kind: 'percentage',
          active: true,
          priority: 1,
          stackable: true,
          percentOff: 10,
          maxDiscountMinor: 5000,
        },
        {
          id: 'p2',
          name: 'Expired Coupon',
          kind: 'fixed_amount',
          active: true,
          priority: 2,
          stackable: true,
          couponCode: 'OLD50',
          endsAt: '2020-01-01T00:00:00Z',
          fixedAmountMinor: 5000,
        },
      ],
      {
        locationId: 'loc1',
        couponCode: 'OLD50',
        now: new Date('2026-01-01T00:00:00Z'),
        items: [{ variantId: 'v1', productId: 'prod1', quantity: 1, unitPriceMinor: 100000 }],
      },
    );
    expect(promoRes.totalDiscountMinor).toBe(5000);
    expect(promoRes.rejectedReason).toBe('Coupon has expired');
  });

  it('validates hybrid payments and HMAC webhook signatures', () => {
    const split = validateHybridPayments(
      [
        { method: 'cash', amountMinor: 100000 },
        { method: 'upi', provider: 'razorpay', amountMinor: 200000 },
        { method: 'credit_card', provider: 'pinelabs', amountMinor: 150000 },
        { method: 'store_credit', amountMinor: 50000 },
      ],
      500000,
    );
    expect(split.invoicePaid).toBe(true);

    const payload = JSON.stringify({ event: 'payment.captured', amount: 200000 });
    const sig = createHmac('sha256', 'whsec_test').update(payload).digest('hex');
    expect(verifyHmacSha256Signature(payload, sig, 'whsec_test')).toBe(true);
    expect(verifyHmacSha256Signature(payload, 'deadbeef', 'whsec_test')).toBe(false);
  });
});
