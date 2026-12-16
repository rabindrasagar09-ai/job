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
import { Request } from 'express';
import {
  CompanyPermission,
  FIELD_LIMITS,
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
import {
  AttachMediaDto,
  AttachVerificationDocDto,
  CreateCompanyDto,
  PresignCompanyAssetDto,
  UpdateCompanyDto,
} from './companies.dto';
import { CompaniesService } from './companies.service';

@ApiTags('Companies')
@Controller('companies')
export class CompaniesController {
  constructor(private readonly companiesService: CompaniesService) {}

  @Public()
  @Get()
  async listPublic(
    @Query('q') q?: string,
    @Query('industryId') industryId?: string,
    @Query('page') pageStr?: string,
    @Query('limit') limitStr?: string,
  ) {
    const page = Math.max(1, Number(pageStr) || 1);
    const limit = Math.min(
      FIELD_LIMITS.PAGINATION_MAX_LIMIT,
      Math.max(1, Number(limitStr) || FIELD_LIMITS.PAGINATION_DEFAULT_LIMIT),
    );
    const result = await this.companiesService.listPublicCompanies({
      q,
      industryId,
      page,
      limit,
    });
    return paginated(result.items, {
      page,
      limit,
      total: result.total,
      totalPages: Math.ceil(result.total / limit),
    });
  }

  @RequirePlatformRoles(PlatformRole.EMPLOYER)
  @Post()
  createCompany(
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: CreateCompanyDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.companiesService.createCompany(
      user.userId,
      user.sessionId,
      dto,
      req.requestId,
    );
  }

  @RequirePlatformRoles(PlatformRole.EMPLOYER)
  @Get('me')
  getMyCompanies(@CurrentUser() user: AuthContextPayload) {
    return this.companiesService.getMyCompanies(user.userId);
  }

  @Public()
  @Get('public/:slug')
  getPublicBySlug(@Param('slug') slug: string) {
    return this.companiesService.getPublicCompanyBySlug(slug);
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.COMPANY_READ)
  @Get(':companyId')
  getCompany(@CurrentTenant() tenant: TenantContextPayload) {
    return this.companiesService.getCompanyForTenant(tenant.companyId);
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.COMPANY_UPDATE)
  @Patch(':companyId')
  updateCompany(
    @CurrentUser() user: AuthContextPayload,
    @CurrentTenant() tenant: TenantContextPayload,
    @Body() dto: UpdateCompanyDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.companiesService.updateCompany(
      tenant.companyId,
      user.userId,
      dto,
      req.requestId,
    );
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.COMPANY_UPDATE)
  @Post(':companyId/assets/presign')
  presignAsset(
    @CurrentTenant() tenant: TenantContextPayload,
    @Body() dto: PresignCompanyAssetDto,
  ) {
    return this.companiesService.presignAssetUpload(tenant.companyId, dto);
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.COMPANY_UPDATE)
  @Post(':companyId/assets/attach')
  attachMedia(
    @CurrentUser() user: AuthContextPayload,
    @CurrentTenant() tenant: TenantContextPayload,
    @Body() dto: AttachMediaDto,
  ) {
    return this.companiesService.attachMedia(
      tenant.companyId,
      user.userId,
      dto,
    );
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.COMPANY_SUBMIT_VERIFICATION)
  @Post(':companyId/verification-documents')
  attachVerificationDoc(
    @CurrentUser() user: AuthContextPayload,
    @CurrentTenant() tenant: TenantContextPayload,
    @Body() dto: AttachVerificationDocDto,
  ) {
    return this.companiesService.attachVerificationDoc(
      tenant.companyId,
      user.userId,
      dto,
    );
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.COMPANY_SUBMIT_VERIFICATION)
  @Post(':companyId/submit-verification')
  submitVerification(
    @CurrentUser() user: AuthContextPayload,
    @CurrentTenant() tenant: TenantContextPayload,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.companiesService.submitVerification(
      tenant.companyId,
      user.userId,
      req.requestId,
    );
  }
}
