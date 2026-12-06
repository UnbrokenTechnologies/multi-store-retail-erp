import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'erp:isPublic';
export const REQUIRED_PERMISSIONS_KEY = 'erp:requiredPermissions';
export const PLATFORM_ONLY_KEY = 'erp:platformOnly';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, permissions);
export const PlatformOnly = () => SetMetadata(PLATFORM_ONLY_KEY, true);
