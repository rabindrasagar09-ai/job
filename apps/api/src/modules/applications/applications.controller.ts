import {
  Body,
  Controller,
  Delete,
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
  ApplicationStatus,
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
  CreateApplicationDto,
  CreateApplicationNoteDto,
  CreateJobAlertDto,
  UpdateApplicationStatusDto,
  UpdateJobAlertDto,
} from './applications.dto';
import { ApplicationsService } from './applications.service';

@ApiTags('Applications & Saved Jobs')
@Controller()
export class ApplicationsController {
  constructor(private readonly appsService: ApplicationsService) {}

  @RequirePlatformRoles(PlatformRole.CANDIDATE)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('jobs/:id/applications')
  apply(
    @CurrentUser() user: AuthContextPayload,
    @Param('id') jobId: string,
    @Body() dto: CreateApplicationDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.appsService.applyToJob(user.userId, jobId, dto, req.requestId);
  }

  @RequirePlatformRoles(PlatformRole.CANDIDATE)
  @Get('candidate/applications')
  async listCandidateApps(
    @CurrentUser() user: AuthContextPayload,
    @Query('page') pageStr?: string,
    @Query('limit') limitStr?: string,
  ) {
    const page = Math.max(1, Number(pageStr) || 1);
    const limit = Math.min(
      FIELD_LIMITS.PAGINATION_MAX_LIMIT,
      Math.max(1, Number(limitStr) || FIELD_LIMITS.PAGINATION_DEFAULT_LIMIT),
    );
    const res = await this.appsService.listCandidateApplications(
      user.userId,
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

  @RequirePlatformRoles(PlatformRole.CANDIDATE)
  @Post('applications/:id/withdraw')
  withdraw(
    @CurrentUser() user: AuthContextPayload,
    @Param('id') id: string,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.appsService.withdrawApplication(
      user.userId,
      id,
      req.requestId,
    );
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.APPLICATIONS_READ)
  @Get('employer/applications')
  async listEmployerApps(
    @CurrentTenant() tenant: TenantContextPayload,
    @Query('jobId') jobId?: string,
    @Query('status') status?: ApplicationStatus,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
    @Query('page') pageStr?: string,
    @Query('limit') limitStr?: string,
  ) {
    const page = Math.max(1, Number(pageStr) || 1);
    const limit = Math.min(
      FIELD_LIMITS.PAGINATION_MAX_LIMIT,
      Math.max(1, Number(limitStr) || FIELD_LIMITS.PAGINATION_DEFAULT_LIMIT),
    );
    const res = await this.appsService.listEmployerApplications(tenant, {
      jobId,
      status,
      fromDate,
      toDate,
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
  @RequireCompanyPermission(CompanyPermission.APPLICATIONS_READ)
  @Get('applications/:id')
  getEmployerApp(
    @CurrentTenant() tenant: TenantContextPayload,
    @Param('id') id: string,
  ) {
    return this.appsService.getEmployerApplication(tenant, id);
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.APPLICATIONS_MANAGE)
  @Patch('applications/:id/status')
  updateStatus(
    @CurrentTenant() tenant: TenantContextPayload,
    @CurrentUser() user: AuthContextPayload,
    @Param('id') id: string,
    @Body() dto: UpdateApplicationStatusDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.appsService.updateApplicationStatus(
      tenant,
      id,
      user.userId,
      dto,
      req.requestId,
    );
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.APPLICATIONS_NOTES)
  @Get('applications/:id/notes')
  listNotes(
    @CurrentTenant() tenant: TenantContextPayload,
    @Param('id') id: string,
  ) {
    return this.appsService.listNotes(tenant, id);
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.APPLICATIONS_NOTES)
  @Post('applications/:id/notes')
  addNote(
    @CurrentTenant() tenant: TenantContextPayload,
    @CurrentUser() user: AuthContextPayload,
    @Param('id') id: string,
    @Body() dto: CreateApplicationNoteDto,
  ) {
    return this.appsService.addNote(tenant, id, user.userId, dto);
  }

  // Saved Jobs
  @RequirePlatformRoles(PlatformRole.CANDIDATE)
  @Get('candidate/saved-jobs')
  listSavedJobs(@CurrentUser() user: AuthContextPayload) {
    return this.appsService.listSavedJobs(user.userId);
  }

  @RequirePlatformRoles(PlatformRole.CANDIDATE)
  @Post('candidate/saved-jobs/:jobId')
  saveJob(
    @CurrentUser() user: AuthContextPayload,
    @Param('jobId') jobId: string,
  ) {
    return this.appsService.saveJob(user.userId, jobId);
  }

  @RequirePlatformRoles(PlatformRole.CANDIDATE)
  @Delete('candidate/saved-jobs/:jobId')
  unsaveJob(
    @CurrentUser() user: AuthContextPayload,
    @Param('jobId') jobId: string,
  ) {
    return this.appsService.unsaveJob(user.userId, jobId);
  }

  // Job Alerts
  @RequirePlatformRoles(PlatformRole.CANDIDATE)
  @Get('candidate/job-alerts')
  listJobAlerts(@CurrentUser() user: AuthContextPayload) {
    return this.appsService.listJobAlerts(user.userId);
  }

  @RequirePlatformRoles(PlatformRole.CANDIDATE)
  @Post('candidate/job-alerts')
  createJobAlert(
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: CreateJobAlertDto,
  ) {
    return this.appsService.createJobAlert(user.userId, dto);
  }

  @RequirePlatformRoles(PlatformRole.CANDIDATE)
  @Patch('candidate/job-alerts/:id')
  updateJobAlert(
    @CurrentUser() user: AuthContextPayload,
    @Param('id') id: string,
    @Body() dto: UpdateJobAlertDto,
  ) {
    return this.appsService.updateJobAlert(user.userId, id, dto);
  }

  @RequirePlatformRoles(PlatformRole.CANDIDATE)
  @Delete('candidate/job-alerts/:id')
  deleteJobAlert(
    @CurrentUser() user: AuthContextPayload,
    @Param('id') id: string,
  ) {
    return this.appsService.deleteJobAlert(user.userId, id);
  }

  @Public()
  @Post('job-alerts/unsubscribe/:token')
  unsubscribeAlert(@Param('token') token: string) {
    return this.appsService.unsubscribeAlertByToken(token);
  }
}
