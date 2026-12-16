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
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { SkillProficiency } from '@job-portal/shared';

export class CandidateLocationDto {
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
}

export class UpdateCandidateProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  fullName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  headline?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  summary?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => CandidateLocationDto)
  location?: CandidateLocationDto;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  preferredRoles?: string[];

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  preferredLocations?: string[];

  @IsOptional()
  @IsInt()
  @Min(0)
  expectedSalaryMinor?: number | null;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  expectedSalaryCurrency?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  noticePeriodDays?: number | null;

  @IsOptional()
  @IsBoolean()
  isProfilePublic?: boolean;

  @IsOptional()
  @IsBoolean()
  showContactBeforeApply?: boolean;
}

export class UpsertEducationDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  institution: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  qualification: string;

  @IsOptional()
  @IsString()
  @MaxLength(160)
  fieldOfStudy?: string | null;

  @IsDateString()
  startDate: string;

  @IsOptional()
  @IsDateString()
  endDate?: string | null;

  @IsOptional()
  @IsBoolean()
  isCurrent?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  grade?: string | null;
}

export class UpsertExperienceDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  employer: string;

  @IsString()
  @MinLength(2)
  @MaxLength(160)
  designation: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  location?: string | null;

  @IsDateString()
  startDate: string;

  @IsOptional()
  @IsDateString()
  endDate?: string | null;

  @IsOptional()
  @IsBoolean()
  isCurrent?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  summary?: string | null;
}

export class AddCandidateSkillDto {
  @IsMongoId()
  skillId: string;

  @IsEnum(SkillProficiency)
  proficiency: SkillProficiency;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(60)
  years?: number | null;
}
