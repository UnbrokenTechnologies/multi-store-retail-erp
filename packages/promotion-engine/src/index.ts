import { multiplyQuantityMinor, percentOfMinor } from '@retail-erp/utils';

export type PromotionKind =
  | 'percentage'
  | 'fixed_amount'
  | 'bogo'
  | 'bxgy'
  | 'quantity_tier'
  | 'bundle'
  | 'min_cart_value';

export interface PromotionRule {
  id: string;
  name: string;
  kind: PromotionKind;
  active: boolean;
  priority: number;
  stackable: boolean;
  startsAt?: string | null;
  endsAt?: string | null;
  couponCode?: string | null;
  locationIds?: string[];
  customerGroupIds?: string[];
  customerIds?: string[];
  productIds?: string[];
  categoryIds?: string[];
  brandIds?: string[];
  percentOff?: number;
  fixedAmountMinor?: number;
  buyQty?: number;
  getQty?: number;
  minQty?: number;
  minCartMinor?: number;
  maxDiscountMinor?: number;
}

export interface CartEvaluationItem {
  variantId: string;
  productId: string;
  categoryId?: string | null;
  brandId?: string | null;
  quantity: number;
  unitPriceMinor: number;
}

export interface CartEvaluationContext {
  locationId: string;
  customerId?: string | null;
  customerGroupId?: string | null;
  couponCode?: string | null;
  now?: Date;
  items: CartEvaluationItem[];
}

export interface AppliedPromotion {
  promotionId: string;
  name: string;
  discountMinor: number;
  lineAllocations: Record<string, number>;
}

export interface PromotionEvaluationResult {
  totalDiscountMinor: number;
  appliedPromotions: AppliedPromotion[];
  lineDiscountsMinor: Record<string, number>;
  rejectedReason?: string;
}

function isRuleEligible(rule: PromotionRule, ctx: CartEvaluationContext, now: Date): boolean {
  if (!rule.active) return false;
  if (rule.startsAt && now < new Date(rule.startsAt)) return false;
  if (rule.endsAt && now > new Date(rule.endsAt)) return false;
  if (rule.locationIds?.length && !rule.locationIds.includes(ctx.locationId)) return false;
  if (rule.customerIds?.length && (!ctx.customerId || !rule.customerIds.includes(ctx.customerId))) {
    return false;
  }
  if (
    rule.customerGroupIds?.length &&
    (!ctx.customerGroupId || !rule.customerGroupIds.includes(ctx.customerGroupId))
  ) {
    return false;
  }
  if (rule.couponCode) {
    if (!ctx.couponCode) return false;
    if (rule.couponCode.trim().toUpperCase() !== ctx.couponCode.trim().toUpperCase()) return false;
  }
  return true;
}

function itemMatchesScope(rule: PromotionRule, item: CartEvaluationItem): boolean {
  const hasProductScope = Boolean(rule.productIds?.length);
  const hasCategoryScope = Boolean(rule.categoryIds?.length);
  const hasBrandScope = Boolean(rule.brandIds?.length);

  if (!hasProductScope && !hasCategoryScope && !hasBrandScope) return true;
  if (rule.productIds?.includes(item.productId)) return true;
  if (item.categoryId && rule.categoryIds?.includes(item.categoryId)) return true;
  if (item.brandId && rule.brandIds?.includes(item.brandId)) return true;
  return false;
}

function computeRuleDiscount(
  rule: PromotionRule,
  ctx: CartEvaluationContext,
  remainingLineSubtotals: Record<string, number>,
): { discountMinor: number; allocations: Record<string, number> } {
  const matchingItems = ctx.items.filter((item) => itemMatchesScope(rule, item));
  if (matchingItems.length === 0) return { discountMinor: 0, allocations: {} };

  const matchingSubtotal = matchingItems.reduce(
    (sum, item) => sum + (remainingLineSubtotals[item.variantId] ?? 0),
    0,
  );
  if (matchingSubtotal <= 0) return { discountMinor: 0, allocations: {} };

  if (rule.minCartMinor && matchingSubtotal < rule.minCartMinor) {
    return { discountMinor: 0, allocations: {} };
  }

  let rawDiscount = 0;
  const allocations: Record<string, number> = {};

  if (rule.kind === 'percentage' || rule.kind === 'quantity_tier' || rule.kind === 'min_cart_value') {
    if (rule.kind === 'quantity_tier') {
      const totalMatchingQty = matchingItems.reduce((s, i) => s + i.quantity, 0);
      if (rule.minQty && totalMatchingQty < rule.minQty) {
        return { discountMinor: 0, allocations: {} };
      }
    }
    const pct = rule.percentOff ?? 0;
    for (const item of matchingItems) {
      const rem = remainingLineSubtotals[item.variantId] ?? 0;
      const lineDisc = Math.min(rem, percentOfMinor(rem, pct));
      if (lineDisc > 0) {
        allocations[item.variantId] = (allocations[item.variantId] ?? 0) + lineDisc;
        rawDiscount += lineDisc;
      }
    }
  } else if (rule.kind === 'fixed_amount' || rule.kind === 'bundle') {
    const target = Math.min(matchingSubtotal, rule.fixedAmountMinor ?? 0);
    let distributed = 0;
    matchingItems.forEach((item, idx) => {
      const rem = remainingLineSubtotals[item.variantId] ?? 0;
      const share =
        idx === matchingItems.length - 1
          ? target - distributed
          : Math.round((target * rem) / matchingSubtotal);
      const clamped = Math.min(rem, Math.max(0, share));
      allocations[item.variantId] = (allocations[item.variantId] ?? 0) + clamped;
      distributed += clamped;
    });
    rawDiscount = distributed;
  } else if (rule.kind === 'bogo' || rule.kind === 'bxgy') {
    const buyQty = rule.kind === 'bogo' ? 1 : Math.max(1, rule.buyQty ?? 1);
    const getQty = rule.kind === 'bogo' ? 1 : Math.max(1, rule.getQty ?? 1);
    const groupSize = buyQty + getQty;

    for (const item of matchingItems) {
      const wholeQty = Math.floor(item.quantity);
      const freeUnits = Math.floor(wholeQty / groupSize) * getQty;
      if (freeUnits > 0) {
        const rem = remainingLineSubtotals[item.variantId] ?? 0;
        const disc = Math.min(rem, multiplyQuantityMinor(freeUnits, item.unitPriceMinor));
        allocations[item.variantId] = (allocations[item.variantId] ?? 0) + disc;
        rawDiscount += disc;
      }
    }
  }

  if (rule.maxDiscountMinor && rawDiscount > rule.maxDiscountMinor) {
    const scale = rule.maxDiscountMinor / rawDiscount;
    let cappedTotal = 0;
    const keys = Object.keys(allocations);
    keys.forEach((key, idx) => {
      const val =
        idx === keys.length - 1
          ? rule.maxDiscountMinor! - cappedTotal
          : Math.round(allocations[key] * scale);
      allocations[key] = Math.max(0, val);
      cappedTotal += allocations[key];
    });
    rawDiscount = cappedTotal;
  }

  return { discountMinor: rawDiscount, allocations };
}

export function evaluatePromotions(
  rules: PromotionRule[],
  ctx: CartEvaluationContext,
): PromotionEvaluationResult {
  const now = ctx.now ?? new Date();
  let rejectedReason: string | undefined;

  if (ctx.couponCode) {
    const matchingCoupon = rules.find(
      (r) => r.couponCode && r.couponCode.trim().toUpperCase() === ctx.couponCode!.trim().toUpperCase(),
    );
    if (!matchingCoupon) {
      rejectedReason = 'Invalid coupon code';
    } else if (!matchingCoupon.active) {
      rejectedReason = 'Coupon is inactive';
    } else if (matchingCoupon.endsAt && now > new Date(matchingCoupon.endsAt)) {
      rejectedReason = 'Coupon has expired';
    } else if (matchingCoupon.startsAt && now < new Date(matchingCoupon.startsAt)) {
      rejectedReason = 'Coupon is not active yet';
    }
  }

  const remainingLineSubtotals: Record<string, number> = {};
  for (const item of ctx.items) {
    remainingLineSubtotals[item.variantId] =
      (remainingLineSubtotals[item.variantId] ?? 0) +
      multiplyQuantityMinor(item.quantity, item.unitPriceMinor);
  }

  const eligible = rules
    .filter((r) => isRuleEligible(r, ctx, now))
    .sort((a, b) => a.priority - b.priority);

  const appliedPromotions: AppliedPromotion[] = [];
  const lineDiscountsMinor: Record<string, number> = {};
  let totalDiscountMinor = 0;

  for (const rule of eligible) {
    if (appliedPromotions.length > 0 && !rule.stackable) {
      continue;
    }
    const { discountMinor, allocations } = computeRuleDiscount(rule, ctx, remainingLineSubtotals);
    if (discountMinor <= 0) continue;

    for (const [variantId, amt] of Object.entries(allocations)) {
      remainingLineSubtotals[variantId] = Math.max(0, (remainingLineSubtotals[variantId] ?? 0) - amt);
      lineDiscountsMinor[variantId] = (lineDiscountsMinor[variantId] ?? 0) + amt;
    }

    appliedPromotions.push({
      promotionId: rule.id,
      name: rule.name,
      discountMinor,
      lineAllocations: allocations,
    });
    totalDiscountMinor += discountMinor;

    if (!rule.stackable) {
      break;
    }
  }

  return {
    totalDiscountMinor,
    appliedPromotions,
    lineDiscountsMinor,
    rejectedReason,
  };
}
