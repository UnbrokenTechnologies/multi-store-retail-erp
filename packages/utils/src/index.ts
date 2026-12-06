/**
 * Exact integer minor-unit (paise) currency, GSTIN/PAN, financial year, and idempotency helpers.
 * All financial math uses safe integer paise to prevent floating-point drift.
 */

export function assertSafeIntegerMinor(value: number, label = 'amountMinor'): number {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`${label} must be a safe integer in minor units`);
  }
  return value;
}

export function toMinorUnits(majorAmount: number | string): number {
  const num = typeof majorAmount === 'string' ? Number(majorAmount) : majorAmount;
  if (!Number.isFinite(num)) {
    throw new Error('Invalid monetary amount');
  }
  return Math.round(num * 100);
}

export function formatInrFromMinor(amountMinor: number): string {
  const safe = Number.isFinite(amountMinor) ? amountMinor : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe / 100);
}

export function percentOfMinor(
  amountMinor: number,
  basisPointsOrPercent: number,
  isBasisPoints = false,
): number {
  assertSafeIntegerMinor(amountMinor, 'amountMinor');
  if (!Number.isFinite(basisPointsOrPercent) || basisPointsOrPercent < 0) {
    throw new Error('Invalid percentage');
  }
  const scale = isBasisPoints ? 10000 : 100;
  const scaledRate = isBasisPoints
    ? Math.round(basisPointsOrPercent)
    : Math.round(basisPointsOrPercent * 100);
  const divisor = isBasisPoints ? scale : 10000;
  return Math.round((amountMinor * scaledRate) / divisor);
}

export function multiplyQuantityMinor(quantity: number, unitMinor: number): number {
  assertSafeIntegerMinor(unitMinor, 'unitMinor');
  if (!Number.isFinite(quantity) || quantity < 0) {
    throw new Error('Invalid quantity');
  }
  const milliQty = Math.round(quantity * 1000);
  return Math.round((milliQty * unitMinor) / 1000);
}

export function roundToNearestRupeeMinor(amountMinor: number): {
  roundedMinor: number;
  roundOffMinor: number;
} {
  assertSafeIntegerMinor(amountMinor, 'amountMinor');
  const roundedMinor = Math.round(amountMinor / 100) * 100;
  return {
    roundedMinor,
    roundOffMinor: roundedMinor - amountMinor,
  };
}

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;

export function isValidGstin(gstin: string): boolean {
  return GSTIN_REGEX.test(gstin.trim().toUpperCase());
}

export function isValidPan(pan: string): boolean {
  return PAN_REGEX.test(pan.trim().toUpperCase());
}

export function extractStateCodeFromGstin(gstin?: string | null): string | null {
  if (!gstin) return null;
  const normalized = gstin.trim().toUpperCase();
  if (!isValidGstin(normalized)) return null;
  return normalized.slice(0, 2);
}

/**
 * Returns Indian Financial Year label (April-March by default), e.g., "2026-27".
 */
export function getFinancialYearLabel(date = new Date(), startMonth = 4): string {
  const month = date.getMonth() + 1;
  const year = date.getFullYear();
  const fyStart = month >= startMonth ? year : year - 1;
  const fyEndShort = String((fyStart + 1) % 100).padStart(2, '0');
  return `${fyStart}-${fyEndShort}`;
}

export function generateIdempotencyKey(prefix = 'erp'): string {
  const uuid =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
  return `${prefix}:${uuid}`;
}
