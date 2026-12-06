import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthenticatedContext } from '@retail-erp/types';
import { PLATFORM_ONLY_KEY, REQUIRED_PERMISSIONS_KEY } from './permissions.decorator';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const platformOnly = this.reflector.getAllAndOverride<boolean>(PLATFORM_ONLY_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
      REQUIRED_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!platformOnly && (!requiredPermissions || requiredPermissions.length === 0)) {
      return true;
    }

    const req = context.switchToHttp().getRequest<{ user?: AuthenticatedContext }>();
    const user = req.user;
    if (!user) {
      throw new ForbiddenException('Missing authenticated user context');
    }

    if (platformOnly && !user.isPlatformAdmin) {
      throw new ForbiddenException('SaaS Platform Administrator privileges required');
    }

    if (user.isPlatformAdmin) {
      return true;
    }

    if (requiredPermissions && requiredPermissions.length > 0) {
      const hasAny = requiredPermissions.some((p) => user.permissions.includes(p));
      if (!hasAny) {
        throw new ForbiddenException(
          `Missing required permission (${requiredPermissions.join(' or ')})`,
        );
      }
    }

    return true;
  }
}
