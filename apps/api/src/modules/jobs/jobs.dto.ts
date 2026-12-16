import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsMongoId,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  EmploymentType,
  FIELD_LIMITS,
  JobQuestionType,
  PayPeriod,
  WorkMode,
} from '@job-portal/shared';

export class JobLocationDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  city?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  state?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  country?: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  eligibleRegion?: string;
}

export class JobSalaryDto {
  @IsOptional()
  @IsInt()
  @Min(0)
  minMinor?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  maxMinor?: number;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  currency?: string;

  @IsOptional()
  @IsEnum(PayPeriod)
  payPeriod?: PayPeriod;

  @IsOptional()
  @IsBoolean()
  negotiable?: boolean;
}

export class JobWorkingConditionsDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  shifts?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(168)
  hoursPerWeek?: number;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  timezone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  probationPeriod?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  joiningDate?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  travelRequirement?: string;
}

export class JobApplicationSettingsDto {
  @IsOptional()
  @IsBoolean()
  requireResume?: boolean;

  @IsOptional()
  @IsBoolean()
  requirePortfolio?: boolean;

  @IsOptional()
  @IsBoolean()
  requireCertificates?: boolean;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  externalApplyUrl?: string | null;
}

export class JobQuestionInputDto {
  @IsString()
  @MaxLength(500)
  prompt: string;

  @IsEnum(JobQuestionType)
  type: JobQuestionType;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  options?: string[];

  @IsOptional()
  @IsBoolean()
  required?: boolean;
}

export class CreateJobDraftDto {
  @IsString()
  @MaxLength(FIELD_LIMITS.JOB_TITLE_MAX)
  title: string;

  @IsMongoId()
  categoryId: string;

  @IsOptional()
  @IsMongoId()
  industryId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  department?: string;

  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LIMITS.JOB_DESCRIPTION_MAX)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LIMITS.JOB_DESCRIPTION_MAX)
  responsibilities?: string;

  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LIMITS.JOB_DESCRIPTION_MAX)
  requirements?: string;

  @IsOptional()
  @IsInt()
  @Min(FIELD_LIMITS.VACANCIES_MIN)
  @Max(FIELD_LIMITS.VACANCIES_MAX)
  vacancies?: number;

  @IsEnum(EmploymentType)
  employmentType: EmploymentType;

  @IsEnum(WorkMode)
  workMode: WorkMode;

  @IsOptional()
  @ValidateNested()
  @Type(() => JobLocationDto)
  location?: JobLocationDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => JobSalaryDto)
  salary?: JobSalaryDto;

  @IsOptional()
  @IsBoolean()
  isSalaryHidden?: boolean;

  @IsOptional()
  @IsInt()
  @Min(FIELD_LIMITS.EXPERIENCE_MONTHS_MIN)
  @Max(FIELD_LIMITS.EXPERIENCE_MONTHS_MAX)
  experienceMinMonths?: number;

  @IsOptional()
  @IsInt()
  @Min(FIELD_LIMITS.EXPERIENCE_MONTHS_MIN)
  @Max(FIELD_LIMITS.EXPERIENCE_MONTHS_MAX)
  experienceMaxMonths?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  educationRequirement?: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredSkills?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  preferredSkills?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  benefits?: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => JobWorkingConditionsDto)
  workingConditions?: JobWorkingConditionsDto;

  @IsOptional()
  @IsDateString()
  deadline?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  deadlineTimezone?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => JobApplicationSettingsDto)
  applicationSettings?: JobApplicationSettingsDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => JobQuestionInputDto)
  questions?: JobQuestionInputDto[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(8)
  wizardStepCompleted?: number;
}

export class UpdateJobDto {
  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LIMITS.JOB_TITLE_MAX)
  title?: string;

  @IsOptional()
  @IsMongoId()
  categoryId?: string;

  @IsOptional()
  @IsMongoId()
  industryId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  department?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LIMITS.JOB_DESCRIPTION_MAX)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LIMITS.JOB_DESCRIPTION_MAX)
  responsibilities?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(FIELD_LIMITS.JOB_DESCRIPTION_MAX)
  requirements?: string | null;

  @IsOptional()
  @IsInt()
  @Min(FIELD_LIMITS.VACANCIES_MIN)
  @Max(FIELD_LIMITS.VACANCIES_MAX)
  vacancies?: number;

  @IsOptional()
  @IsEnum(EmploymentType)
  employmentType?: EmploymentType;

  @IsOptional()
  @IsEnum(WorkMode)
  workMode?: WorkMode;

  @IsOptional()
  @ValidateNested()
  @Type(() => JobLocationDto)
  location?: JobLocationDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => JobSalaryDto)
  salary?: JobSalaryDto;

  @IsOptional()
  @IsBoolean()
  isSalaryHidden?: boolean;

  @IsOptional()
  @IsInt()
  @Min(FIELD_LIMITS.EXPERIENCE_MONTHS_MIN)
  @Max(FIELD_LIMITS.EXPERIENCE_MONTHS_MAX)
  experienceMinMonths?: number;

  @IsOptional()
  @IsInt()
  @Min(FIELD_LIMITS.EXPERIENCE_MONTHS_MIN)
  @Max(FIELD_LIMITS.EXPERIENCE_MONTHS_MAX)
  experienceMaxMonths?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  educationRequirement?: string | null;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  requiredSkills?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  preferredSkills?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(8000)
  benefits?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => JobWorkingConditionsDto)
  workingConditions?: JobWorkingConditionsDto;

  @IsOptional()
  @IsDateString()
  deadline?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  deadlineTimezone?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => JobApplicationSettingsDto)
  applicationSettings?: JobApplicationSettingsDto;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => JobQuestionInputDto)
  questions?: JobQuestionInputDto[];

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(8)
  wizardStepCompleted?: number;
}
