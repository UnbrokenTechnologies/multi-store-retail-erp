import { Body, Controller, Get, Module, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedContext } from '@retail-erp/types';
import { z } from 'zod';
import { CurrentUser } from '../../common/current-user.decorator';
import { RequirePermissions } from '../../common/permissions.decorator';
import { SupabaseService } from '../../common/supabase.service';
import { resolveTenantId, unwrapSupabase } from '../../common/tenant-db.helper';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';

const CustomerSchema = z.object({
  name: z.string().min(2).max(150),
  phone: z.string().max(20).optional(),
  email: z.string().email().optional(),
  gstin: z.string().max(20).optional(),
  group: z.string().optional(),
});

const LoyaltySchema = z.object({
  pointsDelta: z.number().int().refine((v) => v !== 0, 'pointsDelta cannot be zero'),
});

@ApiTags('Customers & Loyalty')
@ApiBearerAuth()
@Controller('customers')
export class CustomersController {
  constructor(private readonly supabaseService: SupabaseService) {}

  @Get()
  @RequirePermissions('customers.loyalty:view', 'pos.billing:view')
  @ApiOperation({ summary: 'List customers in tenant' })
  async list(@CurrentUser() user: AuthenticatedContext) {
    const tid = resolveTenantId(user);
    return unwrapSupabase(
      await this.supabaseService.admin.from('customers').select('*').eq('tenant_id', tid),
      'List customers',
    );
  }

  @Post()
  @RequirePermissions('customers.loyalty:create')
  @ApiOperation({ summary: 'Create customer profile' })
  async create(
    @CurrentUser() user: AuthenticatedContext,
    @Body(new ZodValidationPipe(CustomerSchema)) body: z.infer<typeof CustomerSchema>,
  ) {
    const tid = resolveTenantId(user);
    return unwrapSupabase(
      await this.supabaseService.admin
        .from('customers')
        .insert({
          tenant_id: tid,
          name: body.name,
          details: { phone: body.phone, email: body.email, gstin: body.gstin, group: body.group },
        })
        .select()
        .single(),
      'Create customer',
    );
  }

  @Get(':id/ledger')
  @RequirePermissions('customers.loyalty:view')
  @ApiOperation({ summary: 'Get customer loyalty points and store credit balances' })
  async ledger(@CurrentUser() user: AuthenticatedContext, @Param('id') id: string) {
    const tid = resolveTenantId(user);
    const db = this.supabaseService.admin;
    const [loyalty, credit] = await Promise.all([
      db.from('loyalty_transactions').select('points_delta, created_at').eq('tenant_id', tid).eq('customer_id', id),
      db.from('store_credit_ledger').select('delta_minor, created_at').eq('tenant_id', tid).eq('customer_id', id),
    ]);
    const loyaltyRows = unwrapSupabase(loyalty, 'Loyalty ledger');
    const creditRows = unwrapSupabase(credit, 'Store credit ledger');
    return {
      loyaltyPointsBalance: loyaltyRows.reduce((s, r) => s + Number(r.points_delta), 0),
      storeCreditMinor: creditRows.reduce((s, r) => s + Number(r.delta_minor), 0),
      loyaltyTransactions: loyaltyRows,
      storeCreditTransactions: creditRows,
    };
  }

  @Post(':id/loyalty')
  @RequirePermissions('customers.loyalty:edit')
  @ApiOperation({ summary: 'Record loyalty points earn or redemption' })
  async addLoyalty(
    @CurrentUser() user: AuthenticatedContext,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(LoyaltySchema)) body: z.infer<typeof LoyaltySchema>,
  ) {
    const tid = resolveTenantId(user);
    return unwrapSupabase(
      await this.supabaseService.admin
        .from('loyalty_transactions')
        .insert({ tenant_id: tid, customer_id: id, points_delta: body.pointsDelta })
        .select()
        .single(),
      'Record loyalty transaction',
    );
  }
}

@Module({ controllers: [CustomersController] })
export class CustomersModule {}
