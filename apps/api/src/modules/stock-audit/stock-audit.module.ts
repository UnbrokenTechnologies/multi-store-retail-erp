import { Body, ConflictException, Controller, Get, Module, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedContext } from '@retail-erp/types';
import { CreateAuditCountSchema } from '@retail-erp/validation';
import { z } from 'zod';
import { CurrentUser } from '../../common/current-user.decorator';
import { RequirePermissions } from '../../common/permissions.decorator';
import { SupabaseService } from '../../common/supabase.service';
import { resolveLocationAccess, resolveTenantId, unwrapSupabase } from '../../common/tenant-db.helper';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';
import { InventoryModule, InventoryService } from '../inventory/inventory.module';

const CreateAuditSessionSchema = z.object({
  locationId: z.string().uuid(),
  blind: z.boolean().default(true),
  auditorEmployeeIds: z.array(z.string().uuid()).optional(),
});

const DecisionSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  notes: z.string().max(300).optional(),
});

@ApiTags('Stock Audit')
@ApiBearerAuth()
@Controller('stock-audit')
export class StockAuditController {
  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly inventoryService: InventoryService,
  ) {}

  @Get('sessions')
  @RequirePermissions('audit.sessions:view', 'audit.approvals:view')
  @ApiOperation({ summary: 'List stock audit sessions' })
  async listSessions(@CurrentUser() user: AuthenticatedContext) {
    const tid = resolveTenantId(user);
    const sessions = unwrapSupabase(
      await this.supabaseService.admin
        .from('audit_sessions')
        .select('*')
        .eq('tenant_id', tid)
        .order('created_at', { ascending: false }),
      'List audit sessions',
    );
    return sessions.map((s) => ({
      id: s.id,
      locationId: s.location_id,
      status: s.status,
      blind: s.blind,
      createdAt: s.created_at,
    }));
  }

  @Post('sessions')
  @RequirePermissions('audit.sessions:create')
  @ApiOperation({ summary: 'Create stock audit session and assign auditors' })
  async createSession(
    @CurrentUser() user: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreateAuditSessionSchema))
    body: z.infer<typeof CreateAuditSessionSchema>,
  ) {
    const tid = resolveTenantId(user);
    resolveLocationAccess(user, body.locationId);
    const db = this.supabaseService.admin;
    const session = unwrapSupabase(
      await db
        .from('audit_sessions')
        .insert({
          tenant_id: tid,
          location_id: body.locationId,
          blind: body.blind,
          status: 'in_progress',
        })
        .select()
        .single(),
      'Create audit session',
    );
    if (body.auditorEmployeeIds?.length) {
      await db.from('audit_assignments').insert(
        body.auditorEmployeeIds.map((employeeId) => ({
          tenant_id: tid,
          session_id: session.id,
          employee_id: employeeId,
        })),
      );
    }
    return session;
  }

  @Post('counts')
  @RequirePermissions('audit.counts:create')
  @ApiOperation({ summary: 'Submit physical stock count without altering central stock until approved' })
  async submitCount(
    @CurrentUser() user: AuthenticatedContext,
    @Body(new ZodValidationPipe(CreateAuditCountSchema))
    body: z.infer<typeof CreateAuditCountSchema>,
  ) {
    const tid = resolveTenantId(user);
    const db = this.supabaseService.admin;
    const session = unwrapSupabase(
      await db.from('audit_sessions').select('*').eq('tenant_id', tid).eq('id', body.sessionId).single(),
      'Lookup audit session',
    );
    resolveLocationAccess(user, session.location_id as string);

    const { data: bal } = await db
      .from('stock_balances')
      .select('quantity')
      .eq('tenant_id', tid)
      .eq('location_id', session.location_id)
      .eq('variant_id', body.variantId)
      .maybeSingle();

    const expectedQty = Number(bal?.quantity ?? 0);
    return unwrapSupabase(
      await db
        .from('audit_counts')
        .insert({
          tenant_id: tid,
          session_id: body.sessionId,
          location_id: session.location_id,
          variant_id: body.variantId,
          expected: expectedQty,
          counted: body.countedQuantity,
          status: 'pending',
        })
        .select()
        .single(),
      'Submit audit count',
    );
  }

  @Post('sessions/:id/decision')
  @RequirePermissions('audit.approvals:approve', 'audit.approvals:reject')
  @ApiOperation({ summary: 'Approve or reject stock audit session; prevents duplicate adjustment on retry' })
  async decide(
    @CurrentUser() user: AuthenticatedContext,
    @Param('id') sessionId: string,
    @Body(new ZodValidationPipe(DecisionSchema)) body: z.infer<typeof DecisionSchema>,
  ) {
    const tid = resolveTenantId(user);
    const db = this.supabaseService.admin;
    const session = unwrapSupabase(
      await db.from('audit_sessions').select('*').eq('tenant_id', tid).eq('id', sessionId).single(),
      'Lookup audit session',
    );
    if (session.status === 'approved' || session.status === 'rejected') {
      throw new ConflictException(`Audit session already ${session.status}; duplicate decision blocked`);
    }
    resolveLocationAccess(user, session.location_id as string);

    if (user.employeeId) {
      await db.from('audit_approvals').insert({
        tenant_id: tid,
        session_id: sessionId,
        employee_id: user.employeeId,
        decision: body.decision,
        notes: body.notes ?? null,
      });
    }

    if (body.decision === 'approved') {
      const counts = unwrapSupabase(
        await db.from('audit_counts').select('*').eq('tenant_id', tid).eq('session_id', sessionId),
        'Fetch session counts',
      );
      for (const count of counts) {
        const { data: bal } = await db
          .from('stock_balances')
          .select('quantity')
          .eq('tenant_id', tid)
          .eq('location_id', count.location_id)
          .eq('variant_id', count.variant_id)
          .maybeSingle();
        const currentQty = Number(bal?.quantity ?? 0);
        if (currentQty !== Number(count.expected)) {
          throw new ConflictException(
            `Stock changed since count for variant ${count.variant_id}; recount required`,
          );
        }
        const delta = Math.round((Number(count.counted) - currentQty) * 1000) / 1000;
        if (delta !== 0) {
          await this.inventoryService.applyMovement({
            tenantId: tid,
            locationId: count.location_id as string,
            variantId: count.variant_id as string,
            quantityDelta: delta,
            eventKey: `audit:${sessionId}:${count.id}`,
            reason: 'audit_adjustment',
          });
        }
        await db.from('audit_counts').update({ status: 'approved' }).eq('id', count.id);
      }
    }

    return unwrapSupabase(
      await db
        .from('audit_sessions')
        .update({ status: body.decision })
        .eq('tenant_id', tid)
        .eq('id', sessionId)
        .select()
        .single(),
      'Finalize audit session',
    );
  }
}

@Module({ imports: [InventoryModule], controllers: [StockAuditController] })
export class StockAuditModule {}
