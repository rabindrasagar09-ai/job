import {
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsMongoId,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  ALLOWED_IMAGE_MIMES,
  ALLOWED_VERIFICATION_MIMES,
  CompanySize,
  FIELD_LIMITS,
} from '@job-portal/shared';

export class CompanyAddressDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  line1?: string;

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
  @MaxLength(20)
  postalCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  country?: string;
}

export class CreateCompanyDto {
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name: string;

  @IsEmail()
  officialEmail: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  website?: string;

  @IsOptional()
  @IsMongoId()
  industryId?: string;

  @IsOptional()
  @IsEnum(CompanySize)
  size?: CompanySize;

  @IsOptional()
  @ValidateNested()
  @Type(() => CompanyAddressDto)
  address?: CompanyAddressDto;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  about?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  gstinOrCin?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  registrationNumber?: string;
}

export class UpdateCompanyDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  name?: string;

  @IsOptional()
  @IsEmail()
  officialEmail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;

  @IsOptional()
  @IsUrl({ protocols: ['https'], require_protocol: true })
  website?: string;

  @IsOptional()
  @IsMongoId()
  industryId?: string;

  @IsOptional()
  @IsEnum(CompanySize)
  size?: CompanySize;

  @IsOptional()
  @ValidateNested()
  @Type(() => CompanyAddressDto)
  address?: CompanyAddressDto;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  about?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  gstinOrCin?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  registrationNumber?: string;
}

export class PresignCompanyAssetDto {
  @IsIn(['logo', 'banner', 'verification_doc'])
  assetType: 'logo' | 'banner' | 'verification_doc';

  @IsString()
  @MaxLength(200)
  filename: string;

  @IsIn([...ALLOWED_IMAGE_MIMES, ...ALLOWED_VERIFICATION_MIMES])
  mime: string;

  @IsInt()
  @Min(1)
  @Max(FIELD_LIMITS.VERIFICATION_DOC_MAX_SIZE_BYTES)
  size: number;
}

export class AttachVerificationDocDto {
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  label: string;

  @IsString()
  objectKey: string;

  @IsString()
  filename: string;

  @IsIn([...ALLOWED_VERIFICATION_MIMES])
  mime: string;

  @IsInt()
  @Min(1)
  @Max(FIELD_LIMITS.VERIFICATION_DOC_MAX_SIZE_BYTES)
  size: number;
}

export class AttachMediaDto {
  @IsIn(['logo', 'banner'])
  assetType: 'logo' | 'banner';

  @IsString()
  objectKey: string;
}
