import {
  IsArray,
  IsEmail,
  IsEnum,
  IsMongoId,
  IsOptional,
} from 'class-validator';
import { CompanyRole } from '@job-portal/shared';

export class InviteMemberDto {
  @IsEmail()
  email: string;

  @IsEnum([
    CompanyRole.COMPANY_ADMIN,
    CompanyRole.RECRUITER,
    CompanyRole.VIEWER,
  ])
  role: CompanyRole;

  @IsOptional()
  @IsArray()
  @IsMongoId({ each: true })
  assignedJobIds?: string[];
}

export class UpdateMemberRoleDto {
  @IsEnum([
    CompanyRole.COMPANY_ADMIN,
    CompanyRole.RECRUITER,
    CompanyRole.VIEWER,
  ])
  role: CompanyRole;

  @IsOptional()
  @IsArray()
  @IsMongoId({ each: true })
  assignedJobIds?: string[];
}

export class TransferOwnershipDto {
  @IsMongoId()
  targetMemberId: string;
}
