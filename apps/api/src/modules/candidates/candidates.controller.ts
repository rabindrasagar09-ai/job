import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { PlatformRole } from '@job-portal/shared';
import {
  AuthContextPayload,
  CurrentUser,
  RequirePlatformRoles,
} from '../auth/decorators/auth.decorators';
import {
  AddCandidateSkillDto,
  UpdateCandidateProfileDto,
  UpsertEducationDto,
  UpsertExperienceDto,
} from './candidates.dto';
import { CandidatesService } from './candidates.service';

@ApiTags('Candidate Profile')
@RequirePlatformRoles(PlatformRole.CANDIDATE)
@Controller('candidate')
export class CandidatesController {
  constructor(private readonly candidatesService: CandidatesService) {}

  @Get('profile')
  getProfile(@CurrentUser() user: AuthContextPayload) {
    return this.candidatesService.getProfile(user.userId);
  }

  @Patch('profile')
  updateProfile(
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: UpdateCandidateProfileDto,
  ) {
    return this.candidatesService.updateProfile(user.userId, dto);
  }

  @Get('education')
  listEducation(@CurrentUser() user: AuthContextPayload) {
    return this.candidatesService.listEducation(user.userId);
  }

  @Post('education')
  addEducation(
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: UpsertEducationDto,
  ) {
    return this.candidatesService.addEducation(user.userId, dto);
  }

  @Delete('education/:id')
  deleteEducation(
    @CurrentUser() user: AuthContextPayload,
    @Param('id') id: string,
  ) {
    return this.candidatesService.deleteEducation(user.userId, id);
  }

  @Get('experience')
  listExperience(@CurrentUser() user: AuthContextPayload) {
    return this.candidatesService.listExperience(user.userId);
  }

  @Post('experience')
  addExperience(
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: UpsertExperienceDto,
  ) {
    return this.candidatesService.addExperience(user.userId, dto);
  }

  @Delete('experience/:id')
  deleteExperience(
    @CurrentUser() user: AuthContextPayload,
    @Param('id') id: string,
  ) {
    return this.candidatesService.deleteExperience(user.userId, id);
  }

  @Get('skills')
  listSkills(@CurrentUser() user: AuthContextPayload) {
    return this.candidatesService.listSkills(user.userId);
  }

  @Post('skills')
  addSkill(
    @CurrentUser() user: AuthContextPayload,
    @Body() dto: AddCandidateSkillDto,
  ) {
    return this.candidatesService.addSkill(user.userId, dto);
  }

  @Delete('skills/:id')
  deleteSkill(
    @CurrentUser() user: AuthContextPayload,
    @Param('id') id: string,
  ) {
    return this.candidatesService.deleteSkill(user.userId, id);
  }
}
