import { z } from 'zod';
import type { AppCode } from '@retail-erp/types';

export const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1).optional(),
  SUPABASE_SECRET_KEY: z.string().min(1).optional(),
  SUPABASE_JWT_SECRET: z.string().min(1).optional(),
  DATABASE_URL: z.string().min(1).optional(),
  POS_PORT: z.coerce.number().int().positive().default(3000),
  BACK_OFFICE_PORT: z.coerce.number().int().positive().default(3001),
  STOCK_AUDIT_PORT: z.coerce.number().int().positive().default(3002),
  COMPANY_ADMIN_PORT: z.coerce.number().int().positive().default(3003),
  SUPER_ADMIN_PORT: z.coerce.number().int().positive().default(3004),
  API_PORT: z.coerce.number().int().positive().default(4000),
  API_HOST: z.string().default('127.0.0.1'),
  CORS_ORIGINS: z
    .string()
    .default(
      'http://localhost:3000,http://localhost:3001,http://localhost:3002,http://localhost:3003,http://localhost:3004',
    ),
  RATE_LIMIT_TTL_MS: z.coerce.number().int().positive().default(60000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(120),
  PAYMENT_MODE: z.enum(['MOCK', 'SANDBOX', 'LIVE']).default('MOCK'),
  OFFLINE_SESSION_TTL_HOURS: z.coerce.number().int().positive().default(12),
});

export type AppEnvConfig = z.infer<typeof EnvSchema>;

export function loadServerEnv(env: Record<string, string | undefined> = process.env): AppEnvConfig {
  return EnvSchema.parse(env);
}

export interface AppDescriptor {
  code: AppCode;
  name: string;
  shortName: string;
  description: string;
  defaultPort: number;
  urlEnvKey: string;
}

export const ERP_APPS: AppDescriptor[] = [
  {
    code: 'retail-pos',
    name: 'Retail POS',
    shortName: 'POS',
    description: 'High-speed billing, GST invoicing, returns, exchanges & cash register',
    defaultPort: 3000,
    urlEnvKey: 'NEXT_PUBLIC_POS_URL',
  },
  {
    code: 'back-office',
    name: 'Back Office',
    shortName: 'Back Office',
    description: 'Catalog, suppliers, procurement, stock transfers & inventory control',
    defaultPort: 3001,
    urlEnvKey: 'NEXT_PUBLIC_BACK_OFFICE_URL',
  },
  {
    code: 'stock-audit',
    name: 'Stock Audit',
    shortName: 'Audit',
    description: 'Blind physical counts, variance verification & approved adjustments',
    defaultPort: 3002,
    urlEnvKey: 'NEXT_PUBLIC_STOCK_AUDIT_URL',
  },
  {
    code: 'company-admin',
    name: 'Company Admin',
    shortName: 'Company',
    description: 'Stores, warehouses, registers, employees, RBAC matrix & tax rules',
    defaultPort: 3003,
    urlEnvKey: 'NEXT_PUBLIC_COMPANY_ADMIN_URL',
  },
  {
    code: 'super-admin',
    name: 'SaaS Super Admin',
    shortName: 'Super Admin',
    description: 'Platform tenants, plans, subscriptions, health & SaaS revenue',
    defaultPort: 3004,
    urlEnvKey: 'NEXT_PUBLIC_SUPER_ADMIN_URL',
  },
];

export function getAppUrl(code: AppCode): string {
  const app = ERP_APPS.find((a) => a.code === code);
  if (!app) return 'http://localhost:3000';
  if (typeof process !== 'undefined' && process.env && process.env[app.urlEnvKey]) {
    return process.env[app.urlEnvKey] as string;
  }
  return `http://localhost:${app.defaultPort}`;
}

export function getApiBaseUrl(): string {
  if (typeof process !== 'undefined' && process.env?.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL;
  }
  return 'http://127.0.0.1:4000/api/v1';
}
