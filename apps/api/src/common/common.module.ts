import { Global, Module } from '@nestjs/common';
import { SingleCompanyService } from './single-company.service';
import { SupabaseService } from './supabase.service';

@Global()
@Module({
  providers: [SupabaseService, SingleCompanyService],
  exports: [SupabaseService, SingleCompanyService],
})
export class CommonModule {}
