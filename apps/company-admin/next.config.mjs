/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir: process.env.NEXT_DIST_DIR || '.next',
  transpilePackages: [
    '@retail-erp/ui',
    '@retail-erp/config',
    '@retail-erp/payroll-engine',
    '@retail-erp/rbac',
    '@retail-erp/types',
    '@retail-erp/utils',
    '@retail-erp/validation',
  ],
};

export default nextConfig;
