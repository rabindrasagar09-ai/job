import {
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import {
  CompanyVerificationStatus,
  JobReportDecision,
  JobReportReason,
} from '@job-portal/shared';

export class ModerationReasonDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class RequiredModerationReasonDto {
  @IsString()
  @MinLength(4)
  @MaxLength(1000)
  reason: string;
}

export class ReviewCompanyVerificationDto {
  @IsEnum([
    CompanyVerificationStatus.APPROVED,
    CompanyVerificationStatus.REJECTED,
    CompanyVerificationStatus.INFO_REQUESTED,
  ])
  decision:
    | CompanyVerificationStatus.APPROVED
    | CompanyVerificationStatus.REJECTED
    | CompanyVerificationStatus.INFO_REQUESTED;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}

export class CreateJobReportDto {
  @IsEnum(JobReportReason)
  reason: JobReportReason;

  @IsString()
  @MinLength(10)
  @MaxLength(3000)
  details: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  evidenceUrls?: string[];
}

export class ResolveJobReportDto {
  @IsEnum(JobReportDecision)
  decision: JobReportDecision;

  @IsString()
  @MinLength(4)
  @MaxLength(1000)
  reason: string;
}
