import type { SupabaseClient } from '@supabase/supabase-js';
import type { AuthenticatedContext } from '@retail-erp/types';
import { resolveAllowedApps } from '@retail-erp/rbac';

export interface VerifiedJwtClaims {
  sub: string;
  email?: string;
  session_id?: string;
  exp?: number;
}

export class SupabaseTokenVerifier {
  private jwks: unknown = null;

  constructor(
    private readonly supabaseUrl: string,
    private readonly jwtSecret?: string,
    private readonly supabaseAdmin?: SupabaseClient,
  ) {}

  async verifyAccessToken(token: string): Promise<VerifiedJwtClaims> {
    if (!token || token.split('.').length !== 3) {
      throw new Error('Malformed bearer token');
    }

    const { createRemoteJWKSet, jwtVerify } = await import('jose');

    if (this.jwtSecret) {
      const secret = new TextEncoder().encode(this.jwtSecret);
      const { payload } = await jwtVerify(token, secret, {
        algorithms: ['HS256'],
      });
      if (!payload.sub) throw new Error('Token missing subject');
      return {
        sub: payload.sub,
        email: typeof payload.email === 'string' ? payload.email : undefined,
        session_id: typeof payload.session_id === 'string' ? payload.session_id : undefined,
        exp: payload.exp,
      };
    }

    // Try JWKS first (asymmetric ES256/RS256 Supabase projects) and fallback to Supabase Auth getUser
    try {
      if (!this.jwks) {
        this.jwks = createRemoteJWKSet(
          new URL(`${this.supabaseUrl.replace(/\/$/, '')}/auth/v1/.well-known/jwks.json`),
        );
      }
      const { payload } = await jwtVerify(token, this.jwks as Parameters<typeof jwtVerify>[1]);
      if (!payload.sub) throw new Error('Token missing subject');
      return {
        sub: payload.sub,
        email: typeof payload.email === 'string' ? payload.email : undefined,
        session_id: typeof payload.session_id === 'string' ? payload.session_id : undefined,
        exp: payload.exp,
      };
    } catch {
      if (!this.supabaseAdmin) {
        throw new Error('Unable to verify Supabase token without JWT secret or admin client');
      }
      const { data, error } = await this.supabaseAdmin.auth.getUser(token);
      if (error || !data.user) {
        throw new Error('Invalid or expired Supabase session');
      }
      return {
        sub: data.user.id,
        email: data.user.email,
      };
    }
  }
}

export function buildAuthenticatedContext(params: {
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
}): AuthenticatedContext {
  return {
    ...params,
    allowedApps: resolveAllowedApps({
      isPlatformAdmin: params.isPlatformAdmin,
      permissions: params.permissions,
    }),
  };
}
