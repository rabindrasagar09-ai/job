import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { CompanyPermission } from '@job-portal/shared';
import {
  AuthContextPayload,
  CurrentTenant,
  CurrentUser,
  RequireCompanyPermission,
  TenantContextPayload,
} from '../auth/decorators/auth.decorators';
import { CompanyTenantGuard } from '../auth/guards/company-tenant.guard';
import {
  CancelInterviewDto,
  RescheduleInterviewDto,
  ScheduleInterviewDto,
} from './interviews.dto';
import { InterviewsService } from './interviews.service';

@ApiTags('Interviews')
@UseGuards(CompanyTenantGuard)
@Controller()
export class InterviewsController {
  constructor(private readonly interviewsService: InterviewsService) {}

  @RequireCompanyPermission(CompanyPermission.INTERVIEWS_READ)
  @Get('employer/interviews')
  listEmployerInterviews(@CurrentTenant() tenant: TenantContextPayload) {
    return this.interviewsService.listEmployerInterviews(tenant);
  }

  @RequireCompanyPermission(CompanyPermission.INTERVIEWS_MANAGE)
  @Post('applications/:id/interviews')
  schedule(
    @CurrentTenant() tenant: TenantContextPayload,
    @CurrentUser() user: AuthContextPayload,
    @Param('id') applicationId: string,
    @Body() dto: ScheduleInterviewDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.interviewsService.scheduleInterview(
      tenant,
      applicationId,
      user.userId,
      dto,
      req.requestId,
    );
  }

  @RequireCompanyPermission(CompanyPermission.INTERVIEWS_MANAGE)
  @Post('interviews/:id/reschedule')
  reschedule(
    @CurrentTenant() tenant: TenantContextPayload,
    @CurrentUser() user: AuthContextPayload,
    @Param('id') interviewId: string,
    @Body() dto: RescheduleInterviewDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.interviewsService.rescheduleInterview(
      tenant,
      interviewId,
      user.userId,
      dto,
      req.requestId,
    );
  }

  @RequireCompanyPermission(CompanyPermission.INTERVIEWS_MANAGE)
  @Post('interviews/:id/complete')
  complete(
    @CurrentTenant() tenant: TenantContextPayload,
    @CurrentUser() user: AuthContextPayload,
    @Param('id') interviewId: string,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.interviewsService.completeInterview(
      tenant,
      interviewId,
      user.userId,
      req.requestId,
    );
  }

  @RequireCompanyPermission(CompanyPermission.INTERVIEWS_MANAGE)
  @Post('interviews/:id/cancel')
  cancel(
    @CurrentTenant() tenant: TenantContextPayload,
    @CurrentUser() user: AuthContextPayload,
    @Param('id') interviewId: string,
    @Body() dto: CancelInterviewDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.interviewsService.cancelInterview(
      tenant,
      interviewId,
      user.userId,
      dto,
      req.requestId,
    );
  }
}
