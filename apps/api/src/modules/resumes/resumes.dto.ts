import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { ALLOWED_RESUME_MIMES, FIELD_LIMITS } from '@job-portal/shared';

export class PresignResumeDto {
  @IsString()
  @MaxLength(200)
  filename: string;

  @IsIn([...ALLOWED_RESUME_MIMES])
  mime: string;

  @IsInt()
  @Min(1)
  @Max(FIELD_LIMITS.RESUME_MAX_SIZE_BYTES)
  size: number;
}

export class CompleteResumeUploadDto {
  @IsString()
  objectKey: string;

  @IsString()
  @MaxLength(200)
  filename: string;

  @IsIn([...ALLOWED_RESUME_MIMES])
  mime: string;

  @IsInt()
  @Min(1)
  @Max(FIELD_LIMITS.RESUME_MAX_SIZE_BYTES)
  size: number;

  @IsOptional()
  @IsBoolean()
  setAsDefault?: boolean;
}
