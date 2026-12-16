import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import {
  CompanyVerificationStatus,
  FIELD_LIMITS,
  JobReportStatus,
  JobStatus,
  PlatformRole,
} from '@job-portal/shared';
import { paginated } from '../../common/interceptors/response-envelope.interceptor';
import {
  AuthContextPayload,
  CurrentUser,
  Public,
  RequirePlatformRoles,
} from '../auth/decorators/auth.decorators';
import {
  CreateJobReportDto,
  ModerationReasonDto,
  RequiredModerationReasonDto,
  ResolveJobReportDto,
  ReviewCompanyVerificationDto,
} from './moderation.dto';
import { ModerationService } from './moderation.service';

@ApiTags('Moderation & Reports')
@Controller()
export class ModerationController {
  constructor(private readonly moderationService: ModerationService) {}

  @Public()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @Post('jobs/:id/report')
  reportJob(
    @Param('id') jobId: string,
    @CurrentUser() user: AuthContextPayload | undefined,
    @Body() dto: CreateJobReportDto,
  ) {
    return this.moderationService.reportJob(jobId, user?.userId, dto);
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Get('admin/companies')
  async listCompanies(
    @Query('status') status?: CompanyVerificationStatus,
    @Query('page') pageStr?: string,
    @Query('limit') limitStr?: string,
  ) {
    const page = Math.max(1, Number(pageStr) || 1);
    const limit = Math.min(
      FIELD_LIMITS.PAGINATION_MAX_LIMIT,
      Math.max(1, Number(limitStr) || FIELD_LIMITS.PAGINATION_DEFAULT_LIMIT),
    );
    const res = await this.moderationService.listCompaniesForAdmin(
      status,
      page,
      limit,
    );
    return paginated(res.items, {
      page,
      limit,
      total: res.total,
      totalPages: Math.ceil(res.total / limit),
    });
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Get('admin/companies/:companyId/documents/:docId/download')
  getVerificationDocUrl(
    @Param('companyId') companyId: string,
    @Param('docId') docId: string,
  ) {
    return this.moderationService.getVerificationDocSignedUrl(companyId, docId);
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Post('admin/companies/:companyId/review')
  reviewCompany(
    @Param('companyId') companyId: string,
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: ReviewCompanyVerificationDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.moderationService.reviewCompanyVerification(
      companyId,
      user.userId,
      dto,
      req.requestId,
    );
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Get('admin/jobs')
  async listJobs(
    @Query('status') status?: JobStatus,
    @Query('page') pageStr?: string,
    @Query('limit') limitStr?: string,
  ) {
    const page = Math.max(1, Number(pageStr) || 1);
    const limit = Math.min(
      FIELD_LIMITS.PAGINATION_MAX_LIMIT,
      Math.max(1, Number(limitStr) || FIELD_LIMITS.PAGINATION_DEFAULT_LIMIT),
    );
    const res = await this.moderationService.listJobsForModeration(
      status,
      page,
      limit,
    );
    return paginated(res.items, {
      page,
      limit,
      total: res.total,
      totalPages: Math.ceil(res.total / limit),
    });
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Get('admin/jobs/:id/history')
  getJobHistory(@Param('id') jobId: string) {
    return this.moderationService.getJobStatusHistoryForAdmin(jobId);
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Post('admin/jobs/:id/approve')
  approveJob(
    @Param('id') jobId: string,
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: ModerationReasonDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.moderationService.moderateJob(
      jobId,
      user.userId,
      'approve',
      dto.reason,
      req.requestId,
    );
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Post('admin/jobs/:id/reject')
  rejectJob(
    @Param('id') jobId: string,
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: RequiredModerationReasonDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.moderationService.moderateJob(
      jobId,
      user.userId,
      'reject',
      dto.reason,
      req.requestId,
    );
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Post('admin/jobs/:id/request-changes')
  requestJobChanges(
    @Param('id') jobId: string,
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: RequiredModerationReasonDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.moderationService.moderateJob(
      jobId,
      user.userId,
      'request_changes',
      dto.reason,
      req.requestId,
    );
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Get('admin/reports/jobs')
  async listReports(
    @Query('status') status?: JobReportStatus,
    @Query('page') pageStr?: string,
    @Query('limit') limitStr?: string,
  ) {
    const page = Math.max(1, Number(pageStr) || 1);
    const limit = Math.min(
      FIELD_LIMITS.PAGINATION_MAX_LIMIT,
      Math.max(1, Number(limitStr) || FIELD_LIMITS.PAGINATION_DEFAULT_LIMIT),
    );
    const res = await this.moderationService.listJobReports(
      status,
      page,
      limit,
    );
    return paginated(res.items, {
      page,
      limit,
      total: res.total,
      totalPages: Math.ceil(res.total / limit),
    });
  }

  @RequirePlatformRoles(PlatformRole.PLATFORM_ADMIN)
  @Post('admin/reports/jobs/:id/resolve')
  resolveReport(
    @Param('id') reportId: string,
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: ResolveJobReportDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.moderationService.resolveJobReport(
      reportId,
      user.userId,
      dto,
      req.requestId,
    );
  }
}
