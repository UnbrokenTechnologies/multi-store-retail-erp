import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/permissions.decorator';
import { SupabaseService } from '../../common/supabase.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly supabaseService: SupabaseService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Service and Supabase health probe' })
  async check() {
    let supabaseStatus: 'connected' | 'not_configured' | 'error' = 'not_configured';
    if (this.supabaseService.isConfigured) {
      try {
        const { error } = await this.supabaseService.admin
          .from('tenants')
          .select('id', { count: 'exact', head: true });
        supabaseStatus = error ? 'error' : 'connected';
      } catch {
        supabaseStatus = 'error';
      }
    }
    return {
      status: 'ok',
      service: 'retail-erp-api',
      timestamp: new Date().toISOString(),
      supabase: supabaseStatus,
      paymentMode: process.env.PAYMENT_MODE || 'MOCK',
    };
  }
}
