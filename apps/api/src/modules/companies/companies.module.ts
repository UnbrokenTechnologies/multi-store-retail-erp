import { Body, Controller, ForbiddenException, Get, Module, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedContext } from '@retail-erp/types';
import { UpdateCompanyProfileSchema } from '@retail-erp/validation';
import { z } from 'zod';
import { CurrentUser } from '../../common/current-user.decorator';
import { RequirePermissions } from '../../common/permissions.decorator';
import { SingleCompanyService } from '../../common/single-company.service';
import { SupabaseService } from '../../common/supabase.service';
import { resolveCompanyId, resolveTenantId, unwrapSupabase } from '../../common/tenant-db.helper';
import { ZodValidationPipe } from '../../common/zod-validation.pipe';

const GstRegSchema = z.object({
  gstin: z.string().min(15).max(15),
  stateCode: z.string().length(2),
  legalName: z.string().min(2).max(160),
  isPrimary: z.boolean().default(false),
});

@ApiTags('Company')
@ApiBearerAuth()
@Controller('companies')
export class CompaniesController {
  constructor(
    private readonly supabaseService: SupabaseService,
    private readonly singleCompanyService: SingleCompanyService,
  ) {}

  @Get()
  @RequirePermissions('company.profile:view')
  @ApiOperation({ summary: 'Get the single company profile and extended configuration' })
  async getSingleCompany(@CurrentUser() user: AuthenticatedContext) {
    const tid = resolveTenantId(user);
    const cid = resolveCompanyId(user);
    const db = this.supabaseService.admin;

    const [compRes, profileRes, gstRes] = await Promise.all([
      db.from('companies').select('id, name, gstin, created_at').eq('tenant_id', tid).eq('id', cid).single(),
      db.from('settings').select('value').eq('tenant_id', tid).eq('key', 'company.profile').maybeSingle(),
      db
        .from('settings')
        .select('value')
        .eq('tenant_id', tid)
        .eq('key', 'company.gst_registrations')
        .maybeSingle(),
    ]);

    const company = unwrapSupabase(compRes, 'Get single company');
    const extended = (profileRes.data?.value ?? {}) as Record<string, unknown>;
    const gstRegistrations =
      ((gstRes.data?.value as { items?: unknown[] } | null)?.items ?? []) as unknown[];

    return [
      {
        ...company,
        pan: extended.pan ?? null,
        logoUrl: extended.logoUrl ?? null,
        address: extended.address ?? null,
        phone: extended.phone ?? null,
        email: extended.email ?? null,
        stateCode: extended.stateCode ?? '27',
        currency: extended.currency ?? 'INR',
        financialYearStartMonth: extended.financialYearStartMonth ?? 4,
        invoicePrefix: extended.invoicePrefix ?? 'INV',
        businessVertical: extended.businessVertical ?? 'general_retail',
        branding: extended.branding ?? {},
        taxSettings: extended.taxSettings ?? {
          gstEnabled: true,
          defaultPlaceOfSupply: '27',
          taxInclusiveDefault: true,
        },
        invoiceSettings: extended.invoiceSettings ?? {
          enableRoundOff: true,
          defaultPaperFormat: '80mm',
        },
        businessSettings: extended.businessSettings ?? {
          allowCrossStoreReturns: true,
          allowNegativeStock: false,
        },
        gstRegistrations,
      },
    ];
  }

  @Post()
  @RequirePermissions('company.profile:create')
  @ApiOperation({ summary: 'Disabled: single-company ERP forbids creating additional companies' })
  createDisabled(): never {
    throw new ForbiddenException('Creating additional companies is disabled in Single-Company Retail ERP');
  }

  @Patch('profile')
  @RequirePermissions('company.profile:edit')
  @ApiOperation({ summary: 'Update single company profile, tax, invoice, and branding settings' })
  async updateProfile(
    @CurrentUser() user: AuthenticatedContext,
    @Body(new ZodValidationPipe(UpdateCompanyProfileSchema))
    body: z.infer<typeof UpdateCompanyProfileSchema>,
  ) {
    return this.applyUpdate(user, resolveCompanyId(user), body);
  }

  @Patch(':id')
  @RequirePermissions('company.profile:edit')
  @ApiOperation({ summary: 'Update the single company profile by ID' })
  async updateById(
    @CurrentUser() user: AuthenticatedContext,
    @Param('id') id: string,
    @Body(new ZodValidationPipe(UpdateCompanyProfileSchema))
    body: z.infer<typeof UpdateCompanyProfileSchema>,
  ) {
    const cid = resolveCompanyId(user, id);
    return this.applyUpdate(user, cid, body);
  }

  @Post('gst-registrations')
  @RequirePermissions('company.profile:edit')
  @ApiOperation({ summary: 'Add or update a GST registration for the single company' })
  async addGstRegistration(
    @CurrentUser() user: AuthenticatedContext,
    @Body(new ZodValidationPipe(GstRegSchema)) body: z.infer<typeof GstRegSchema>,
  ) {
    const tid = resolveTenantId(user);
    const db = this.supabaseService.admin;
    const existing = await db
      .from('settings')
      .select('value')
      .eq('tenant_id', tid)
      .eq('key', 'company.gst_registrations')
      .maybeSingle();

    const currentItems =
      ((existing.data?.value as { items?: Array<z.infer<typeof GstRegSchema> & { id: string }> } | null)
        ?.items ?? []);
    const nextItems = [
      ...currentItems.filter((i) => i.gstin !== body.gstin.toUpperCase()),
      {
        id: `gst-${Date.now().toString(36)}`,
        ...body,
        gstin: body.gstin.toUpperCase(),
      },
    ];

    await db
      .from('settings')
      .upsert(
        { tenant_id: tid, key: 'company.gst_registrations', value: { items: nextItems } },
        { onConflict: 'tenant_id,key' },
      );

    return nextItems;
  }

  private async applyUpdate(
    user: AuthenticatedContext,
    companyId: string,
    body: z.infer<typeof UpdateCompanyProfileSchema>,
  ) {
    const tid = resolveTenantId(user);
    const db = this.supabaseService.admin;

    if (body.name || body.gstin !== undefined) {
      unwrapSupabase(
        await db
          .from('companies')
          .update({
            ...(body.name ? { name: body.name } : {}),
            ...(body.gstin !== undefined ? { gstin: body.gstin } : {}),
          })
          .eq('tenant_id', tid)
          .eq('id', companyId)
          .select()
          .single(),
        'Update single company',
      );
      this.singleCompanyService.invalidateCache();
    }

    const existing = await db
      .from('settings')
      .select('value')
      .eq('tenant_id', tid)
      .eq('key', 'company.profile')
      .maybeSingle();

    const prev = (existing.data?.value ?? {}) as Record<string, unknown>;
    const merged = {
      ...prev,
      ...(body.pan !== undefined ? { pan: body.pan } : {}),
      ...(body.logoUrl !== undefined ? { logoUrl: body.logoUrl } : {}),
      ...(body.address !== undefined ? { address: body.address } : {}),
      ...(body.phone !== undefined ? { phone: body.phone } : {}),
      ...(body.email !== undefined ? { email: body.email } : {}),
      ...(body.stateCode !== undefined ? { stateCode: body.stateCode } : {}),
      ...(body.currency !== undefined ? { currency: body.currency } : {}),
      ...(body.financialYearStartMonth !== undefined
        ? { financialYearStartMonth: body.financialYearStartMonth }
        : {}),
      ...(body.invoicePrefix !== undefined ? { invoicePrefix: body.invoicePrefix } : {}),
      ...(body.businessVertical !== undefined ? { businessVertical: body.businessVertical } : {}),
      ...(body.branding !== undefined ? { branding: body.branding } : {}),
      ...(body.taxSettings !== undefined ? { taxSettings: body.taxSettings } : {}),
      ...(body.invoiceSettings !== undefined ? { invoiceSettings: body.invoiceSettings } : {}),
      ...(body.businessSettings !== undefined ? { businessSettings: body.businessSettings } : {}),
    };

    await db
      .from('settings')
      .upsert({ tenant_id: tid, key: 'company.profile', value: merged }, { onConflict: 'tenant_id,key' });

    if (user.employeeId) {
      await db.from('activity_logs').insert({
        tenant_id: tid,
        employee_id: user.employeeId,
        action: 'company:profile:update',
        details: { companyId, updatedFields: Object.keys(body) },
      });
    }

    return this.getSingleCompany(user);
  }
}

@Module({ controllers: [CompaniesController] })
export class CompaniesModule {}
