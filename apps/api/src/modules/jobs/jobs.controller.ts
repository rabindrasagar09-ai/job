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
import { Types } from 'mongoose';
import {
  ApiErrorCode,
  CompanyPermission,
  EmploymentType,
  FIELD_LIMITS,
  JobStatus,
  PlatformRole,
  WorkMode,
} from '@job-portal/shared';
import { AppException } from '../../common/errors/app.exception';
import { paginated } from '../../common/interceptors/response-envelope.interceptor';
import {
  AuthContextPayload,
  CurrentTenant,
  CurrentUser,
  Public,
  RequireCompanyPermission,
  TenantContextPayload,
} from '../auth/decorators/auth.decorators';
import { CompanyTenantGuard } from '../auth/guards/company-tenant.guard';
import { CreateJobDraftDto, UpdateJobDto } from './jobs.dto';
import { JobsService } from './jobs.service';

@ApiTags('Jobs')
@Controller()
export class JobsController {
  constructor(private readonly jobsService: JobsService) {}

  @Public()
  @Get('jobs')
  async searchPublic(
    @CurrentUser() user: AuthContextPayload | undefined,
    @Query('q') q?: string,
    @Query('city') city?: string,
    @Query('category') category?: string,
    @Query('industry') industry?: string,
    @Query('minSalary') minSalaryStr?: string,
    @Query('maxSalary') maxSalaryStr?: string,
    @Query('currency') currency?: string,
    @Query('minExperienceMonths') minExpStr?: string,
    @Query('maxExperienceMonths') maxExpStr?: string,
    @Query('workMode') workMode?: WorkMode,
    @Query('employmentType') employmentType?: EmploymentType,
    @Query('qualification') qualification?: string,
    @Query('postedWindow') postedWindow?: '24h' | '7d' | '30d',
    @Query('companySlug') companySlug?: string,
    @Query('sort') sort?: 'relevance' | 'newest' | 'salary_desc' | 'salary_asc',
    @Query('page') pageStr?: string,
    @Query('limit') limitStr?: string,
  ) {
    const page = Math.max(1, Number(pageStr) || 1);
    const limit = Math.min(
      FIELD_LIMITS.PAGINATION_MAX_LIMIT,
      Math.max(1, Number(limitStr) || FIELD_LIMITS.PAGINATION_DEFAULT_LIMIT),
    );

    const res = await this.jobsService.searchPublicJobs(
      {
        q,
        city,
        category,
        industry,
        minSalary: minSalaryStr ? Number(minSalaryStr) : undefined,
        maxSalary: maxSalaryStr ? Number(maxSalaryStr) : undefined,
        currency,
        minExperienceMonths: minExpStr ? Number(minExpStr) : undefined,
        maxExperienceMonths: maxExpStr ? Number(maxExpStr) : undefined,
        workMode,
        employmentType,
        qualification,
        postedWindow,
        companySlug,
        sort: sort || 'newest',
        page,
        limit,
      },
      user?.userId,
    );

    return paginated(res.items, {
      page,
      limit,
      total: res.total,
      totalPages: Math.ceil(res.total / limit),
    });
  }

  @Public()
  @Get('jobs/slug/:slug')
  getPublicBySlug(
    @Param('slug') slug: string,
    @CurrentUser() user: AuthContextPayload | undefined,
  ) {
    return this.jobsService.getPublicJobBySlug(slug, user?.userId);
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.JOBS_READ)
  @Get('employer/jobs')
  async listEmployerJobs(
    @CurrentTenant() tenant: TenantContextPayload,
    @Query('status') status?: JobStatus,
    @Query('q') q?: string,
    @Query('page') pageStr?: string,
    @Query('limit') limitStr?: string,
  ) {
    const page = Math.max(1, Number(pageStr) || 1);
    const limit = Math.min(
      FIELD_LIMITS.PAGINATION_MAX_LIMIT,
      Math.max(1, Number(limitStr) || FIELD_LIMITS.PAGINATION_DEFAULT_LIMIT),
    );
    const res = await this.jobsService.listEmployerJobs(tenant, {
      status,
      q,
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

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.JOBS_CREATE)
  @Post('jobs')
  createDraft(
    @CurrentTenant() tenant: TenantContextPayload,
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: CreateJobDraftDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.jobsService.createDraft(
      tenant,
      user.userId,
      dto,
      req.requestId,
    );
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.JOBS_READ)
  @Get('employer/jobs/:id')
  getEmployerJobById(
    @CurrentTenant() tenant: TenantContextPayload,
    @Param('id') id: string,
  ) {
    return this.jobsService.getPrivateJob(tenant, id);
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.JOBS_READ)
  @Get('jobs/:id/history')
  getJobHistory(
    @CurrentTenant() tenant: TenantContextPayload,
    @Param('id') id: string,
  ) {
    return this.jobsService.getJobStatusHistory(tenant, id);
  }

  @Public()
  @Get('jobs/:idOrSlug')
  async getJobByIdOrSlug(
    @Param('idOrSlug') idOrSlug: string,
    @CurrentUser() user: AuthContextPayload | undefined,
    @Req() req: Request,
  ) {
    if (Types.ObjectId.isValid(idOrSlug)) {
      if (!user || user.platformRole !== PlatformRole.EMPLOYER) {
        throw new AppException(
          ApiErrorCode.UNAUTHENTICATED,
          'Employer authentication required for private job view.',
        );
      }
      const requestedCompanyId =
        req.header('x-company-id') || user.activeCompanyId;
      return this.jobsService.getPrivateJobForUser(
        user.userId,
        requestedCompanyId,
        idOrSlug,
      );
    }
    return this.jobsService.getPublicJobBySlug(idOrSlug, user?.userId);
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.JOBS_EDIT)
  @Patch('jobs/:id')
  updateJob(
    @CurrentTenant() tenant: TenantContextPayload,
    @CurrentUser() user: AuthContextPayload,
    @Param('id') id: string,
    @Body() dto: UpdateJobDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.jobsService.updateJob(
      tenant,
      id,
      user.userId,
      dto,
      req.requestId,
    );
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.JOBS_LIFECYCLE)
  @Post('jobs/:id/submit')
  submitJob(
    @CurrentTenant() tenant: TenantContextPayload,
    @CurrentUser() user: AuthContextPayload,
    @Param('id') id: string,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.jobsService.submitForModeration(
      tenant,
      id,
      user.userId,
      req.requestId,
    );
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.JOBS_LIFECYCLE)
  @Post('jobs/:id/pause')
  pauseJob(
    @CurrentTenant() tenant: TenantContextPayload,
    @CurrentUser() user: AuthContextPayload,
    @Param('id') id: string,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.jobsService.transitionLifecycle(
      tenant,
      id,
      JobStatus.PAUSED,
      user.userId,
      req.requestId,
    );
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.JOBS_LIFECYCLE)
  @Post('jobs/:id/resume')
  resumeJob(
    @CurrentTenant() tenant: TenantContextPayload,
    @CurrentUser() user: AuthContextPayload,
    @Param('id') id: string,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.jobsService.transitionLifecycle(
      tenant,
      id,
      JobStatus.PUBLISHED,
      user.userId,
      req.requestId,
    );
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.JOBS_LIFECYCLE)
  @Post('jobs/:id/close')
  closeJob(
    @CurrentTenant() tenant: TenantContextPayload,
    @CurrentUser() user: AuthContextPayload,
    @Param('id') id: string,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.jobsService.transitionLifecycle(
      tenant,
      id,
      JobStatus.CLOSED,
      user.userId,
      req.requestId,
    );
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.JOBS_LIFECYCLE)
  @Post('jobs/:id/archive')
  archiveJob(
    @CurrentTenant() tenant: TenantContextPayload,
    @CurrentUser() user: AuthContextPayload,
    @Param('id') id: string,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.jobsService.transitionLifecycle(
      tenant,
      id,
      JobStatus.ARCHIVED,
      user.userId,
      req.requestId,
    );
  }
}
