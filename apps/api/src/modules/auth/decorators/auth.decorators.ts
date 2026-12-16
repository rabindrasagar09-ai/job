import { SetMetadata, createParamDecorator, ExecutionContext } from '@nestjs/common';
import { CompanyPermission, CompanyRole, PlatformRole } from '@job-portal/shared';
import { Types } from 'mongoose';

export const IS_PUBLIC_KEY = 'isPublic';
export const ALLOW_PENDING_VERIFICATION_KEY = 'allowPendingVerification';
export const PLATFORM_ROLES_KEY = 'platformRoles';
export const COMPANY_PERMISSION_KEY = 'companyPermission';

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const AllowPendingVerification = () =>
  SetMetadata(ALLOW_PENDING_VERIFICATION_KEY, true);
export const RequirePlatformRoles = (...roles: PlatformRole[]) =>
  SetMetadata(PLATFORM_ROLES_KEY, roles);
export const RequireCompanyPermission = (permission: CompanyPermission) =>
  SetMetadata(COMPANY_PERMISSION_KEY, permission);

export interface AuthContextPayload {
  userId: string;
  sessionId: string;
  email: string;
  platformRole: PlatformRole;
  emailVerified: boolean;
  phoneVerified: boolean;
  activeCompanyId: string | null;
}

export interface TenantContextPayload {
  companyId: Types.ObjectId;
  companyIdStr: string;
  membershipId: string;
  role: CompanyRole;
  permissions: string[];
  assignedJobIds: Types.ObjectId[];
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthContextPayload => {
    const req = ctx.switchToHttp().getRequest<{ auth: AuthContextPayload }>();
    return req.auth;
  },
);

export const CurrentTenant = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): TenantContextPayload => {
    const req = ctx.switchToHttp().getRequest<{ tenant: TenantContextPayload }>();
    return req.tenant;
  },
);
