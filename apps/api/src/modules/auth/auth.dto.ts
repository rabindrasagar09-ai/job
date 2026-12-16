import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsMongoId,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PlatformRole } from '@job-portal/shared';

export class RegisterDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password: string;

  @IsEnum([PlatformRole.CANDIDATE, PlatformRole.EMPLOYER], {
    message: 'accountType must be candidate or employer.',
  })
  accountType: PlatformRole.CANDIDATE | PlatformRole.EMPLOYER;

  @IsOptional()
  @IsBoolean()
  acceptedTerms?: boolean;

  @IsOptional()
  @IsString()
  captchaToken?: string;
}

export class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(1)
  password: string;

  @IsOptional()
  @IsString()
  captchaToken?: string;
}

export class VerifyEmailDto {
  @IsString()
  @MinLength(16)
  token: string;
}

export class SendOtpDto {
  @IsString()
  @MinLength(8)
  @MaxLength(20)
  phone: string;

  @IsOptional()
  @IsString()
  captchaToken?: string;
}

export class VerifyOtpDto {
  @IsString()
  @MinLength(8)
  @MaxLength(20)
  phone: string;

  @IsString()
  @MinLength(4)
  @MaxLength(10)
  otp: string;
}

export class ForgotPasswordDto {
  @IsEmail()
  email: string;

  @IsOptional()
  @IsString()
  captchaToken?: string;
}

export class ResetPasswordDto {
  @IsString()
  @MinLength(16)
  token: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  newPassword: string;
}

export class SwitchCompanyDto {
  @IsMongoId()
  companyId: string;
}
