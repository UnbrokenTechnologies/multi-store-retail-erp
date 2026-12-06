import { Controller, Get, Module, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedContext } from '@retail-erp/types';
import { CurrentUser } from '../../common/current-user.decorator';
import { RequirePermissions } from '../../common/permissions.decorator';
import { SupabaseService } from '../../common/supabase.service';
import { resolveLocationAccess, resolveTenantId, unwrapSupabase } from '../../common/tenant-db.helper';

@ApiTags('Reports & Analytics')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly supabaseService: SupabaseService) {}

  @Get('sales')
  @RequirePermissions('reports.pos:view', 'reports.company:view')
  @ApiOperation({ summary: 'Authorized daily sales report from central database' })
  async salesReport(@CurrentUser() user: AuthenticatedContext, @Query('locationId') locationId?: string) {
    const tid = resolveTenantId(user);
    let q = this.supabaseService.admin.from('report_sales').select('*').eq('tenant_id', tid);
    if (locationId) {
      resolveLocationAccess(user, locationId);
      q = q.eq('location_id', locationId);
    }
    return unwrapSupabase(await q, 'Report sales');
  }

  @Get('stock')
  @RequirePermissions('reports.inventory:view', 'reports.company:view')
  @ApiOperation({ summary: 'Authorized stock report from central database' })
  async stockReport(@CurrentUser() user: AuthenticatedContext, @Query('locationId') locationId?: string) {
    const tid = resolveTenantId(user);
    let q = this.supabaseService.admin.from('report_stock').select('*').eq('tenant_id', tid);
    if (locationId) {
      resolveLocationAccess(user, locationId);
      q = q.eq('location_id', locationId);
    }
    return unwrapSupabase(await q, 'Report stock');
  }

  @Get('audit')
  @RequirePermissions('reports.audit:view', 'reports.company:view')
  @ApiOperation({ summary: 'Authorized stock audit variance report' })
  async auditReport(@CurrentUser() user: AuthenticatedContext, @Query('locationId') locationId?: string) {
    const tid = resolveTenantId(user);
    let q = this.supabaseService.admin.from('report_audit').select('*').eq('tenant_id', tid);
    if (locationId) {
      resolveLocationAccess(user, locationId);
      q = q.eq('location_id', locationId);
    }
    return unwrapSupabase(await q, 'Report audit');
  }
}

@Module({ controllers: [ReportsController] })
export class ReportsModule {}
