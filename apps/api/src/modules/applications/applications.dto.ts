import {
  IsArray,
  IsBoolean,
  IsDefined,
  IsEnum,
  IsMongoId,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  AlertFrequency,
  ApplicationStatus,
  WorkMode,
} from '@job-portal/shared';

export class AnswerItemDto {
  @IsMongoId()
  questionId: string;

  @IsDefined()
  value: string | string[] | boolean | number;
}

export class CreateApplicationDto {
  @IsMongoId()
  resumeId: string;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => AnswerItemDto)
  answers?: AnswerItemDto[];

  @IsOptional()
  @IsString()
  @MaxLength(60)
  source?: string;
}

export class UpdateApplicationStatusDto {
  @IsEnum(ApplicationStatus)
  status: ApplicationStatus;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class CreateApplicationNoteDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  body: string;
}

export class CreateJobAlertDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  keyword?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  location?: string;

  @IsOptional()
  @IsEnum(WorkMode)
  workMode?: WorkMode;

  @IsEnum(AlertFrequency)
  frequency: AlertFrequency;
}

export class UpdateJobAlertDto {
  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsEnum(AlertFrequency)
  frequency?: AlertFrequency;
}
