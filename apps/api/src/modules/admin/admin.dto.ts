import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsDefined,
  IsEmail,
  IsEnum,
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  AccountStatus,
  BillingInterval,
  LegalDocType,
  NotificationChannel,
} from '@job-portal/shared';

export class UpdateUserStatusDto {
  @IsEnum([AccountStatus.ACTIVE, AccountStatus.SUSPENDED, AccountStatus.DEACTIVATED])
  status: AccountStatus.ACTIVE | AccountStatus.SUSPENDED | AccountStatus.DEACTIVATED;

  @IsString()
  @MinLength(4)
  @MaxLength(500)
  reason: string;
}

export class UpsertTaxonomyDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsMongoId()
  parentId?: string | null;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  category?: string;
}

export class UpsertPlanDto {
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  code: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  name: string;

  @IsString()
  @MaxLength(400)
  description: string;

  @IsInt()
  @Min(0)
  priceMinor: number;

  @IsString()
  @MaxLength(10)
  currency: string;

  @IsEnum(BillingInterval)
  interval: BillingInterval;

  @IsInt()
  @Min(0)
  activeJobs: number;

  @IsInt()
  @Min(0)
  totalJobPosts: number;

  @IsInt()
  @Min(0)
  featuredCredits: number;

  @IsInt()
  @Min(1)
  teamMembers: number;

  @IsArray()
  @IsString({ each: true })
  features: string[];

  @IsBoolean()
  active: boolean;
}

export class UpsertCouponDto {
  @IsString()
  @MinLength(3)
  @MaxLength(40)
  code: string;

  @IsInt()
  @Min(1)
  @Max(100)
  discountPercent: number;

  @IsOptional()
  @IsDateString()
  expiresAt?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxUses?: number | null;

  @IsBoolean()
  active: boolean;
}

export class UpdatePlatformSettingDto {
  @IsDefined()
  currentValue: unknown;

  @IsOptional()
  @IsBoolean()
  ownerSignedOff?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class UpsertLegalDocDto {
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  title: string;

  @IsString()
  @MinLength(20)
  contentMarkdown: string;

  @IsOptional()
  @IsString()
  @MaxLength(400)
  disclaimerNote?: string;
}

export class UpsertNotificationTemplateDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  key: string;

  @IsEnum(NotificationChannel)
  channel: NotificationChannel;

  @IsString()
  @MinLength(2)
  @MaxLength(200)
  subjectTemplate: string;

  @IsString()
  @MinLength(5)
  bodyTemplate: string;
}

export class ContactSubmissionDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name: string;

  @IsEmail()
  email: string;

  @IsString()
  @MinLength(4)
  @MaxLength(200)
  subject: string;

  @IsString()
  @MinLength(10)
  @MaxLength(3000)
  message: string;

  @IsOptional()
  @IsString()
  captchaToken?: string;
}

export class LegalDocParamDto {
  @IsEnum(LegalDocType)
  type: LegalDocType;
}
