import {
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { InterviewMode } from '@job-portal/shared';

export class ScheduleInterviewDto {
  @IsDateString()
  startAt: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  timezone: string;

  @IsInt()
  @Min(10)
  @Max(480)
  durationMinutes: number;

  @IsEnum(InterviewMode)
  mode: InterviewMode;

  @IsString()
  @MinLength(2)
  @MaxLength(500)
  meetingUrlOrLocation: string;

  @IsArray()
  @IsString({ each: true })
  interviewerNames: string[];

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class RescheduleInterviewDto {
  @IsDateString()
  startAt: string;

  @IsString()
  @MinLength(2)
  @MaxLength(80)
  timezone: string;

  @IsOptional()
  @IsInt()
  @Min(10)
  @Max(480)
  durationMinutes?: number;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  meetingUrlOrLocation?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class CancelInterviewDto {
  @IsString()
  @MinLength(2)
  @MaxLength(500)
  reason: string;
}
