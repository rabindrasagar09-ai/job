import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import {
  AccountStatus,
  CompanyPermission,
  FIELD_LIMITS,
  LegalDocType,
  PlatformRole,
} from '@job-portal/shared';
import { paginated } from '../../common/interceptors/response-envelope.interceptor';
import {
  AuthContextPayload,
  CurrentTenant,
  CurrentUser,
  Public,
  RequireCompanyPermission,
  RequirePlatformRoles,
  TenantContextPayload,
} from '../auth/decorators/auth.decorators';
import { CompanyTenantGuard } from '../auth/guards/company-tenant.guard';
import { AuditService } from '../audit/audit.service';
import {
  ContactSubmissionDto,
  UpdatePlatformSettingDto,
  UpdateUserStatusDto,
  UpsertCouponDto,
  UpsertLegalDocDto,
  UpsertNotificationTemplateDto,
  UpsertPlanDto,
  UpsertTaxonomyDto,
} from './admin.dto';
import { AdminService } from './admin.service';

@ApiTags('Admin, Analytics & Public Config')
@Controller()
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly auditService: AuditService,
  ) {}

  // Public Taxonomy, Legal, Config & Contact endpoints
  @Public()
  @Get('public/taxonomy')
  listPublicTaxonomy() {
    return this.adminService.listPublicTaxonomy();
  }

  @Public()
  @Get('public/categories/:slug')
  getPublicCategory(@Param('slug') slug: string) {
    return this.adminService.getPublicCategoryBySlug(slug);
  }

  @Public()
  @Get('public/config')
  getPublicConfig() {
    return this.adminService.getPublicConfig();
  }

  @Public()
  @Get('public/legal/:type')
  getLegalDoc(@Param('type') type: LegalDocType) {
    return this.adminService.getPublicLegalDocument(type);
  }

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('public/contact')
  submitContact(@Body() dto: ContactSubmissionDto, @Req() req: Request) {
    return this.adminService.submitContactForm(dto, req.ip);
  }

  // Employer Analytics
  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.ANALYTICS_READ)
  @Get('employer/analytics')
  getEmployerAnalytics(@CurrentTenant() tenant: TenantContextPayload) {
    return this.adminService.getEmployerDashboardMetrics(tenant);
  }

  // Admin Console Endpoints
  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Get('admin/dashboard')
  getDashboard() {
    return this.adminService.getAdminDashboard();
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Get('admin/users')
  async listUsers(
    @Query('q') q?: string,
    @Query('status') status?: AccountStatus,
    @Query('page') pageStr?: string,
    @Query('limit') limitStr?: string,
  ) {
    const page = Math.max(1, Number(pageStr) || 1);
    const limit = Math.min(
      FIELD_LIMITS.PAGINATION_MAX_LIMIT,
      Math.max(1, Number(limitStr) || FIELD_LIMITS.PAGINATION_DEFAULT_LIMIT),
    );
    const res = await this.adminService.listUsers(q, status, page, limit);
    return paginated(res.items, {
      page,
      limit,
      total: res.total,
      totalPages: Math.ceil(res.total / limit),
    });
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Patch('admin/users/:id/status')
  updateUserStatus(
    @Param('id') id: string,
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: UpdateUserStatusDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.adminService.updateUserStatus(
      id,
      user.userId,
      dto,
      req.requestId,
    );
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Get('admin/taxonomy/:kind')
  listTaxonomy(@Param('kind') kind: 'categories' | 'industries' | 'skills') {
    return this.adminService.listAllTaxonomy(kind);
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Post('admin/taxonomy/:kind')
  createTaxonomy(
    @Param('kind') kind: 'categories' | 'industries' | 'skills',
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: UpsertTaxonomyDto,
  ) {
    return this.adminService.upsertTaxonomy(kind, null, dto, user.userId);
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Patch('admin/taxonomy/:kind/:id')
  updateTaxonomy(
    @Param('kind') kind: 'categories' | 'industries' | 'skills',
    @Param('id') id: string,
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: UpsertTaxonomyDto,
  ) {
    return this.adminService.upsertTaxonomy(kind, id, dto, user.userId);
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Get('admin/plans')
  listPlans() {
    return this.adminService.listAllPlans();
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Post('admin/plans')
  createPlan(
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: UpsertPlanDto,
  ) {
    return this.adminService.upsertPlan(null, dto, user.userId);
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Patch('admin/plans/:id')
  updatePlan(
    @Param('id') id: string,
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: UpsertPlanDto,
  ) {
    return this.adminService.upsertPlan(id, dto, user.userId);
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Get('admin/coupons')
  listCoupons() {
    return this.adminService.listCoupons();
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Post('admin/coupons')
  createCoupon(
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: UpsertCouponDto,
  ) {
    return this.adminService.createCoupon(dto, user.userId);
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Get('admin/payments')
  async listPayments(
    @Query('page') pageStr?: string,
    @Query('limit') limitStr?: string,
  ) {
    const page = Math.max(1, Number(pageStr) || 1);
    const limit = Math.min(
      FIELD_LIMITS.PAGINATION_MAX_LIMIT,
      Math.max(1, Number(limitStr) || FIELD_LIMITS.PAGINATION_DEFAULT_LIMIT),
    );
    const res = await this.adminService.listPaymentsForAdmin(page, limit);
    return paginated(res.items, {
      page,
      limit,
      total: res.total,
      totalPages: Math.ceil(res.total / limit),
    });
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Get('admin/settings')
  listSettings() {
    return this.adminService.listPlatformSettings();
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Patch('admin/settings/:key')
  updateSetting(
    @Param('key') key: string,
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: UpdatePlatformSettingDto,
  ) {
    return this.adminService.updatePlatformSetting(key, dto, user.userId);
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Post('admin/legal/:type')
  publishLegal(
    @Param('type') type: LegalDocType,
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: UpsertLegalDocDto,
  ) {
    return this.adminService.publishLegalDocumentVersion(
      type,
      dto,
      user.userId,
    );
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Get('admin/templates')
  listTemplates() {
    return this.adminService.listNotificationTemplates();
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Post('admin/templates')
  publishTemplate(
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: UpsertNotificationTemplateDto,
  ) {
    return this.adminService.publishNotificationTemplate(dto, user.userId);
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Get('admin/audit-logs')
  async searchAuditLogs(
    @Query('companyId') companyId?: string,
    @Query('actorId') actorId?: string,
    @Query('action') action?: string,
    @Query('resource') resource?: string,
    @Query('page') pageStr?: string,
    @Query('limit') limitStr?: string,
  ) {
    const page = Math.max(1, Number(pageStr) || 1);
    const limit = Math.min(
      FIELD_LIMITS.PAGINATION_MAX_LIMIT,
      Math.max(1, Number(limitStr) || FIELD_LIMITS.PAGINATION_DEFAULT_LIMIT),
    );
    const res = await this.auditService.search({
      companyId,
      actorId,
      action,
      resource,
      page,
      limit,
    });
    return paginated(res.items, {
      page,
      limit,
      total: res.total,
      totalPages: Math.ceil(res.total / limit),
    });
  }
}
