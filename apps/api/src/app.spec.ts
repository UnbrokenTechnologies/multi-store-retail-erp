import { Reflector } from '@nestjs/core';
import { ForbiddenException } from '@nestjs/common';
import { PermissionsGuard } from './common/permissions.guard';
import { HealthController } from './modules/health/health.controller';
import type { SupabaseService } from './common/supabase.service';

describe('NestJS API Guards & HealthController', () => {
  it('blocks non-platform user on platform-only routes', () => {
    const reflector = {
      getAllAndOverride: (key: string) => key === 'erp:platformOnly',
    } as unknown as Reflector;
    const guard = new PermissionsGuard(reflector);
    const ctx = {
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user: { isPlatformAdmin: false, permissions: [] } }),
      }),
    };
    expect(() => guard.canActivate(ctx as never)).toThrow(ForbiddenException);
  });

  it('returns healthy status when Supabase is not configured in unit isolation', async () => {
    const ctrl = new HealthController({ isConfigured: false } as unknown as SupabaseService);
    const res = await ctrl.check();
    expect(res.status).toBe('ok');
    expect(res.supabase).toBe('not_configured');
  });
});
