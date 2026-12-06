export type AppCode =
  | 'retail-pos'
  | 'back-office'
  | 'stock-audit'
  | 'company-admin'
  | 'super-admin';

export type LocationKind = 'store' | 'warehouse' | 'transit';

export type BusinessVertical =
  | 'supermarket'
  | 'grocery'
  | 'fashion'
  | 'electronics'
  | 'pharmacy'
  | 'restaurant'
  | 'wholesale'
  | 'general_retail';

export type PermissionAction =
  | 'view'
  | 'create'
  | 'edit'
  | 'delete'
  | 'approve'
  | 'reject'
  | 'export'
  | 'print'
  | 'cancel'
  | 'refund'
  | 'apply_discount'
  | 'override_price'
  | 'manage_settings';

export type DefaultRoleName =
  | 'SaaS Super Admin'
  | 'Company Administrator'
  | 'Store Manager'
  | 'Cashier'
  | 'Accountant'
  | 'Inventory Manager'
  | 'Warehouse Manager'
  | 'Purchase Manager'
  | 'Stock Auditor'
  | 'Sales Executive'
  | 'Report Viewer';

export type PaymentMethod =
  | 'cash'
  | 'upi'
  | 'debit_card'
  | 'credit_card'
  | 'wallet'
  | 'bank_transfer'
  | 'gift_voucher'
  | 'store_credit'
  | 'loyalty_points'
  | 'credit_sale';

export type PaymentProviderCode =
  | 'razorpay'
  | 'phonepe'
  | 'paytm'
  | 'pinelabs'
  | 'worldline'
  | 'cashfree'
  | 'bharatpe';

export type PaymentExecutionMode = 'MOCK' | 'SANDBOX' | 'LIVE';

export type PaymentOrderStatus =
  | 'draft'
  | 'pending'
  | 'authorized'
  | 'partially_paid'
  | 'paid'
  | 'failed'
  | 'expired'
  | 'cancelled'
  | 'refunded'
  | 'partially_refunded';

export type InvoiceType = 'B2B' | 'B2C';
export type PrintPaperFormat = '58mm' | '80mm' | 'A4';

export interface AuthenticatedContext {
  userId: string;
  email: string;
  isPlatformAdmin: boolean;
  employeeId: string | null;
  employeeName: string;
  employeeCode: string | null;
  tenantId: string | null;
  tenantName: string | null;
  roles: string[];
  permissions: string[];
  companyIds: string[];
  locationIds: string[];
  storeIds: string[];
  warehouseIds: string[];
  allowedApps: AppCode[];
}

export interface MinorCurrency {
  amountMinor: number;
  currency: 'INR';
}

export interface GstBreakdown {
  taxableMinor: number;
  cgstMinor: number;
  sgstMinor: number;
  igstMinor: number;
  totalTaxMinor: number;
  isInterstate: boolean;
  ratePercent: number;
}

export interface PaginationParams {
  page?: number;
  pageSize?: number;
  search?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
