export type StockMovementReason =
  | 'opening_balance'
  | 'purchase_receipt'
  | 'purchase_return'
  | 'inward'
  | 'outward'
  | 'transfer_out'
  | 'transfer_in'
  | 'sale'
  | 'sale_return'
  | 'exchange_return'
  | 'exchange_sale'
  | 'audit_adjustment'
  | 'damaged'
  | 'expired'
  | 'lost';

export interface StockBalanceRecord {
  tenantId: string;
  locationId: string;
  variantId: string;
  quantity: number;
  reservedQuantity?: number;
}

export interface StockMovementInput {
  tenantId: string;
  locationId: string;
  variantId: string;
  quantityDelta: number;
  eventKey: string;
  reason: StockMovementReason;
  allowNegative?: boolean;
}

export interface StockMovementOutcome {
  applied: boolean;
  duplicate: boolean;
  previousQuantity: number;
  newQuantity: number;
  delta: number;
  eventKey: string;
}

export class InsufficientStockError extends Error {
  readonly status = 409;
  constructor(
    public readonly variantId: string,
    public readonly available: number,
    public readonly requested: number,
  ) {
    super(`Insufficient stock for variant ${variantId}: available ${available}, requested ${requested}`);
    this.name = 'InsufficientStockError';
  }
}

export interface StockLedgerStore {
  hasEvent(tenantId: string, eventKey: string): boolean;
  getBalance(tenantId: string, locationId: string, variantId: string): number;
  getReserved(tenantId: string, locationId: string, variantId: string): number;
  setBalance(tenantId: string, locationId: string, variantId: string, quantity: number): void;
  appendMovement(input: StockMovementInput): void;
}

/**
 * Pure atomic-compatible inventory movement processor.
 * Enforces idempotency via eventKey and prevents unauthorized negative stock.
 */
export function applyStockMovement(
  store: StockLedgerStore,
  input: StockMovementInput,
): StockMovementOutcome {
  if (!Number.isFinite(input.quantityDelta) || input.quantityDelta === 0) {
    throw new Error('Stock movement quantityDelta must be a non-zero finite number');
  }
  if (!input.eventKey || input.eventKey.trim().length === 0) {
    throw new Error('Stock movement eventKey is required for idempotency');
  }

  if (store.hasEvent(input.tenantId, input.eventKey)) {
    const current = store.getBalance(input.tenantId, input.locationId, input.variantId);
    return {
      applied: false,
      duplicate: true,
      previousQuantity: current,
      newQuantity: current,
      delta: 0,
      eventKey: input.eventKey,
    };
  }

  const previous = store.getBalance(input.tenantId, input.locationId, input.variantId);
  const reserved = store.getReserved(input.tenantId, input.locationId, input.variantId);
  const available = Math.max(0, previous - reserved);

  // Convert to milli-units to avoid decimal drift on fractional weights/volumes
  const prevMilli = Math.round(previous * 1000);
  const deltaMilli = Math.round(input.quantityDelta * 1000);
  const nextMilli = prevMilli + deltaMilli;
  const nextQuantity = nextMilli / 1000;

  if (!input.allowNegative && deltaMilli < 0) {
    const deduction = Math.abs(input.quantityDelta);
    if (deduction > available + 1e-9 || nextMilli < 0) {
      throw new InsufficientStockError(input.variantId, available, deduction);
    }
  }

  store.setBalance(input.tenantId, input.locationId, input.variantId, nextQuantity);
  store.appendMovement(input);

  return {
    applied: true,
    duplicate: false,
    previousQuantity: previous,
    newQuantity: nextQuantity,
    delta: input.quantityDelta,
    eventKey: input.eventKey,
  };
}

export function calculateStockValuationMinor(
  items: Array<{ quantity: number; unitCostMinor: number }>,
): number {
  let total = 0;
  for (const item of items) {
    const qtyMilli = Math.round(item.quantity * 1000);
    total += Math.round((qtyMilli * item.unitCostMinor) / 1000);
  }
  return total;
}

export function classifyStockHealth(params: {
  quantity: number;
  minStock: number;
  reorderLevel: number;
  daysSinceLastSale: number;
}): 'out_of_stock' | 'low_stock' | 'reorder' | 'dead_stock' | 'healthy' {
  if (params.quantity <= 0) return 'out_of_stock';
  if (params.quantity <= params.minStock) return 'low_stock';
  if (params.quantity <= params.reorderLevel) return 'reorder';
  if (params.daysSinceLastSale >= 90) return 'dead_stock';
  return 'healthy';
}
