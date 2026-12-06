import { Global, Module } from '@nestjs/common';
import { SupabaseService } from './supabase.service';
import { JwtAuthGuard } from './auth.guard';
import { PermissionsGuard } from './permissions.guard';

@Global()
@Module({
  providers: [SupabaseService, JwtAuthGuard, PermissionsGuard],
  exports: [SupabaseService, JwtAuthGuard, PermissionsGuard],
})
export class CommonModule {}
