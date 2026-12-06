/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || '.next',
  transpilePackages: [
    '@retail-erp/ui',
    '@retail-erp/config',
    '@retail-erp/types',
    '@retail-erp/utils',
    '@retail-erp/validation',
    '@retail-erp/billing-engine',
    '@retail-erp/payment-engine',
    '@retail-erp/promotion-engine',
    '@retail-erp/report-engine',
    '@retail-erp/sync-engine',
    '@retail-erp/hardware',
  ],
};

export default nextConfig;
