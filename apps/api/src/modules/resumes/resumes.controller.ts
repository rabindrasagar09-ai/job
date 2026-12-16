import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { CompanyPermission, PlatformRole } from '@job-portal/shared';
import {
  AuthContextPayload,
  CurrentTenant,
  CurrentUser,
  RequireCompanyPermission,
  RequirePlatformRoles,
  TenantContextPayload,
} from '../auth/decorators/auth.decorators';
import { CompanyTenantGuard } from '../auth/guards/company-tenant.guard';
import { CompleteResumeUploadDto, PresignResumeDto } from './resumes.dto';
import { ResumesService } from './resumes.service';

@ApiTags('Resumes')
@Controller()
export class ResumesController {
  constructor(private readonly resumesService: ResumesService) {}

  @RequirePlatformRoles(PlatformRole.CANDIDATE)
  @Post('resumes/presign')
  presign(
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: PresignResumeDto,
  ) {
    return this.resumesService.presignUpload(user.userId, dto);
  }

  @RequirePlatformRoles(PlatformRole.CANDIDATE)
  @Post('resumes/complete')
  complete(
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: CompleteResumeUploadDto,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.resumesService.completeUpload(
      user.userId,
      dto,
      req.requestId,
    );
  }

  @RequirePlatformRoles(PlatformRole.CANDIDATE)
  @Get('candidate/resumes')
  listOwn(@CurrentUser() user: AuthContextPayload) {
    return this.resumesService.listOwnResumes(user.userId);
  }

  @RequirePlatformRoles(PlatformRole.CANDIDATE)
  @Patch('candidate/resumes/:id/default')
  setDefault(
    @CurrentUser() user: AuthContextPayload,
    @Param('id') id: string,
  ) {
    return this.resumesService.setDefaultResume(user.userId, id);
  }

  @RequirePlatformRoles(PlatformRole.CANDIDATE)
  @Get('candidate/resumes/:id/download')
  downloadOwn(
    @CurrentUser() user: AuthContextPayload,
    @Param('id') id: string,
  ) {
    return this.resumesService.getSignedDownloadForCandidate(user.userId, id);
  }

  @RequirePlatformRoles(PlatformRole.CANDIDATE)
  @Delete('candidate/resumes/:id')
  deleteOwn(
    @CurrentUser() user: AuthContextPayload,
    @Param('id') id: string,
    @Req() req: Request & { requestId?: string },
  ) {
    return this.resumesService.deleteOwnResume(
      user.userId,
      id,
      req.requestId,
    );
  }

  @UseGuards(CompanyTenantGuard)
  @RequireCompanyPermission(CompanyPermission.RESUMES_READ)
  @Get('employer/applications/:applicationId/resume-download')
  downloadForEmployer(
    @CurrentTenant() tenant: TenantContextPayload,
    @Param('applicationId') applicationId: string,
  ) {
    return this.resumesService.getSignedDownloadForEmployerApplication(
      tenant,
      applicationId,
    );
  }
}
