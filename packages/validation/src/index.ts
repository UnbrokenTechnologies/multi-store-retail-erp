import { z } from 'zod';
import { isValidGstin, isValidPan } from '@retail-erp/utils';

export const UuidSchema = z.string().uuid();
export const NonNegativeMinorSchema = z.number().int().min(0);
export const PositiveMinorSchema = z.number().int().positive();
export const PositiveQuantitySchema = z.number().finite().positive();

export const LoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export const InviteEmployeeSchema = z.object({
  email: z.string().email(),
  name: z.string().min(2).max(120),
  employeeCode: z.string().min(2).max(40),
  designation: z.string().max(80).optional(),
  phone: z.string().max(24).optional(),
  password: z.string().min(12).optional(),
  roleIds: z.array(UuidSchema).min(1),
  locationIds: z.array(UuidSchema).min(1),
  registerIds: z.array(UuidSchema).optional(),
});

export const CreateRoleSchema = z.object({
  name: z.string().min(2).max(60),
  description: z.string().max(240).optional(),
  permissionCodes: z.array(z.string().min(2)).min(1),
});

export const UpdateCompanyProfileSchema = z.object({
  name: z.string().min(2).max(150).optional(),
  gstin: z
    .string()
    .refine((v) => !v || isValidGstin(v), 'Invalid GSTIN format')
    .nullable()
    .optional(),
  pan: z
    .string()
    .refine((v) => !v || isValidPan(v), 'Invalid PAN format')
    .nullable()
    .optional(),
  logoUrl: z.string().url().nullable().optional(),
  address: z.string().max(400).nullable().optional(),
  phone: z.string().max(30).nullable().optional(),
  email: z.string().email().nullable().optional(),
  stateCode: z.string().length(2).optional(),
  currency: z.string().length(3).optional(),
  financialYearStartMonth: z.number().int().min(1).max(12).optional(),
  invoicePrefix: z.string().min(1).max(16).optional(),
  businessVertical: z
    .enum([
      'supermarket',
      'grocery',
      'fashion',
      'electronics',
      'footwear',
      'pharmacy',
      'department',
      'wholesale',
      'general_retail',
    ])
    .optional(),
  branding: z.record(z.unknown()).optional(),
  taxSettings: z.record(z.unknown()).optional(),
  invoiceSettings: z.record(z.unknown()).optional(),
  businessSettings: z.record(z.unknown()).optional(),
});

export const CreateStoreSchema = z.object({
  name: z.string().min(2).max(120),
  code: z.string().min(2).max(24),
  branchId: UuidSchema.optional(),
  address: z.string().max(400).optional(),
  phone: z.string().max(30).optional(),
  stateCode: z.string().length(2).default('27'),
  gstin: z
    .string()
    .refine((v) => !v || isValidGstin(v), 'Invalid GSTIN format')
    .optional(),
  managerEmployeeId: UuidSchema.optional(),
  invoicePrefix: z.string().max(16).optional(),
  openingHours: z.string().max(80).optional(),
  hasStockroom: z.boolean().default(false),
});

export const CreateRegisterSchema = z.object({
  locationId: UuidSchema,
  code: z.string().min(2).max(32),
  name: z.string().max(80).optional(),
  assignedEmployeeId: UuidSchema.optional(),
  printerConfig: z.record(z.unknown()).optional(),
});

export const CreateProductSchema = z.object({
  name: z.string().min(1).max(200),
  sku: z.string().min(1).max(64),
  hsn: z.string().max(16).optional(),
  categoryId: UuidSchema.optional(),
  brandId: UuidSchema.optional(),
  unitId: UuidSchema.optional(),
  taxRateId: UuidSchema.optional(),
  sellingPriceMinor: NonNegativeMinorSchema,
  mrpMinor: NonNegativeMinorSchema.optional(),
  purchasePriceMinor: NonNegativeMinorSchema.optional(),
  wholesalePriceMinor: NonNegativeMinorSchema.optional(),
  minStock: z.number().min(0).default(0),
  reorderLevel: z.number().min(0).default(0),
  taxInclusive: z.boolean().default(true),
  trackBatches: z.boolean().default(false),
  trackSerials: z.boolean().default(false),
  barcodes: z.array(z.string().min(1).max(64)).optional(),
});

export const StoreProductOverrideSchema = z.object({
  locationId: UuidSchema,
  variantId: UuidSchema,
  available: z.boolean().default(true),
  sellingPriceMinor: NonNegativeMinorSchema.nullable().optional(),
  mrpMinor: NonNegativeMinorSchema.nullable().optional(),
  minStock: z.number().min(0).nullable().optional(),
  reorderLevel: z.number().min(0).nullable().optional(),
});

export const StockMovementRequestSchema = z.object({
  locationId: UuidSchema,
  destinationLocationId: UuidSchema.optional(),
  kind: z.enum(['inward', 'outward', 'transfer', 'adjustment']),
  idempotencyKey: z.string().min(8).max(120),
  reason: z.string().min(2).max(200),
  items: z
    .array(
      z.object({
        variantId: UuidSchema,
        quantity: PositiveQuantitySchema,
        unitCostMinor: NonNegativeMinorSchema.default(0),
        batchId: UuidSchema.optional(),
        serialNumberId: UuidSchema.optional(),
      }),
    )
    .min(1),
});

export const PaymentSplitLineSchema = z.object({
  method: z.enum([
    'cash',
    'upi',
    'debit_card',
    'credit_card',
    'wallet',
    'bank_transfer',
    'gift_voucher',
    'store_credit',
    'loyalty_points',
    'credit_sale',
  ]),
  provider: z
    .enum(['razorpay', 'phonepe', 'paytm', 'pinelabs', 'worldline', 'cashfree', 'bharatpe'])
    .optional(),
  amountMinor: PositiveMinorSchema,
  reference: z.string().max(120).optional(),
});

export const CreatePosInvoiceSchema = z.object({
  locationId: UuidSchema,
  registerId: UuidSchema.optional(),
  salespersonEmployeeId: UuidSchema.optional(),
  customerId: UuidSchema.optional(),
  invoiceType: z.enum(['B2B', 'B2C']).default('B2C'),
  placeOfSupply: z.string().length(2).optional(),
  couponCode: z.string().max(40).optional(),
  cartDiscountMinor: NonNegativeMinorSchema.default(0),
  idempotencyKey: z.string().min(8).max(120),
  items: z
    .array(
      z.object({
        variantId: UuidSchema,
        quantity: PositiveQuantitySchema,
        manualDiscountMinor: NonNegativeMinorSchema.default(0),
        overridePriceMinor: NonNegativeMinorSchema.optional(),
        batchId: UuidSchema.optional(),
        serialNumberId: UuidSchema.optional(),
      }),
    )
    .min(1),
  payments: z.array(PaymentSplitLineSchema),
});

export const CreateReturnSchema = z.object({
  invoiceId: UuidSchema,
  locationId: UuidSchema,
  reason: z.string().min(2).max(200),
  refundMode: z.enum(['refund', 'credit_note', 'store_credit', 'exchange']),
  items: z
    .array(
      z.object({
        invoiceItemId: UuidSchema,
        quantity: PositiveQuantitySchema,
        damaged: z.boolean().default(false),
      }),
    )
    .min(1),
});

export const CreateAuditCountSchema = z.object({
  sessionId: UuidSchema,
  variantId: UuidSchema,
  countedQuantity: z.number().finite().min(0),
  batchId: UuidSchema.optional(),
  notes: z.string().max(240).optional(),
});
