import { IsBoolean, IsString, MaxLength, MinLength } from 'class-validator';

export class ChangePasswordDto {
  @IsString()
  @MinLength(1)
  currentPassword: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  newPassword: string;
}

export class RecordConsentDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  consentType: string;

  @IsBoolean()
  granted: boolean;
}

export class DeletionRequestDto {
  @IsString()
  @MinLength(4)
  @MaxLength(500)
  reason: string;
}
