import { BadGatewayException, ForbiddenException, NotFoundException } from '@nestjs/common';
import type { AuthenticatedContext } from '@retail-erp/types';
import { assertLocationAccess, assertTenantScope } from '@retail-erp/rbac';

export function resolveTenantId(user: AuthenticatedContext, requestedTenantId?: string | null): string {
  try {
    return assertTenantScope(user, requestedTenantId);
  } catch (err) {
    throw new ForbiddenException(err instanceof Error ? err.message : 'Tenant scope denied');
  }
}

export function resolveLocationAccess(user: AuthenticatedContext, locationId: string): void {
  try {
    assertLocationAccess(user, locationId);
  } catch (err) {
    throw new ForbiddenException(err instanceof Error ? err.message : 'Location access denied');
  }
}

export function unwrapSupabase<T>(
  result: { data: T; error: { message: string } | null },
  context: string,
): NonNullable<T> {
  if (result.error) {
    throw new BadGatewayException(`${context}: ${result.error.message}`);
  }
  if (result.data === null || result.data === undefined) {
    throw new NotFoundException(`${context}: record not found`);
  }
  return result.data as NonNullable<T>;
}
