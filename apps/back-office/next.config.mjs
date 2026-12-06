/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || '.next',
  transpilePackages: [
    '@retail-erp/ui',
    '@retail-erp/config',
    '@retail-erp/types',
    '@retail-erp/utils',
    '@retail-erp/validation',
    '@retail-erp/inventory-engine',
    '@retail-erp/report-engine',
  ],
};

export default nextConfig;
