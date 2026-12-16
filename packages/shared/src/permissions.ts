import { CompanyRole } from './enums';

export enum CompanyPermission {
  COMPANY_READ = 'company:read',
  COMPANY_UPDATE = 'company:update',
  COMPANY_SUBMIT_VERIFICATION = 'company:submit_verification',
  MEMBERS_READ = 'members:read',
  MEMBERS_INVITE = 'members:invite',
  MEMBERS_MANAGE = 'members:manage',
  OWNERSHIP_TRANSFER = 'company:transfer_ownership',
  JOBS_READ = 'jobs:read',
  JOBS_CREATE = 'jobs:create',
  JOBS_EDIT = 'jobs:edit',
  JOBS_LIFECYCLE = 'jobs:lifecycle',
  APPLICATIONS_READ = 'applications:read',
  APPLICATIONS_MANAGE = 'applications:manage',
  APPLICATIONS_NOTES = 'applications:notes',
  RESUMES_READ = 'resumes:read',
  INTERVIEWS_READ = 'interviews:read',
  INTERVIEWS_MANAGE = 'interviews:manage',
  BILLING_READ = 'billing:read',
  BILLING_MANAGE = 'billing:manage',
  ANALYTICS_READ = 'analytics:read',
}

export const COMPANY_ROLE_PERMISSIONS: Record<CompanyRole, readonly CompanyPermission[]> = {
  [CompanyRole.OWNER]: Object.values(CompanyPermission),
  [CompanyRole.COMPANY_ADMIN]: [
    CompanyPermission.COMPANY_READ,
    CompanyPermission.COMPANY_UPDATE,
    CompanyPermission.COMPANY_SUBMIT_VERIFICATION,
    CompanyPermission.MEMBERS_READ,
    CompanyPermission.MEMBERS_INVITE,
    CompanyPermission.MEMBERS_MANAGE,
    CompanyPermission.JOBS_READ,
    CompanyPermission.JOBS_CREATE,
    CompanyPermission.JOBS_EDIT,
    CompanyPermission.JOBS_LIFECYCLE,
    CompanyPermission.APPLICATIONS_READ,
    CompanyPermission.APPLICATIONS_MANAGE,
    CompanyPermission.APPLICATIONS_NOTES,
    CompanyPermission.RESUMES_READ,
    CompanyPermission.INTERVIEWS_READ,
    CompanyPermission.INTERVIEWS_MANAGE,
    CompanyPermission.BILLING_READ,
    CompanyPermission.ANALYTICS_READ,
  ],
  [CompanyRole.RECRUITER]: [
    CompanyPermission.COMPANY_READ,
    CompanyPermission.JOBS_READ,
    CompanyPermission.JOBS_CREATE,
    CompanyPermission.JOBS_EDIT,
    CompanyPermission.JOBS_LIFECYCLE,
    CompanyPermission.APPLICATIONS_READ,
    CompanyPermission.APPLICATIONS_MANAGE,
    CompanyPermission.APPLICATIONS_NOTES,
    CompanyPermission.RESUMES_READ,
    CompanyPermission.INTERVIEWS_READ,
    CompanyPermission.INTERVIEWS_MANAGE,
    CompanyPermission.ANALYTICS_READ,
  ],
  [CompanyRole.VIEWER]: [
    CompanyPermission.COMPANY_READ,
    CompanyPermission.JOBS_READ,
    CompanyPermission.APPLICATIONS_READ,
    CompanyPermission.INTERVIEWS_READ,
    CompanyPermission.ANALYTICS_READ,
  ],
};

export function hasCompanyPermission(
  role: CompanyRole,
  customPermissions: string[] | undefined,
  required: CompanyPermission,
): boolean {
  const rolePerms = COMPANY_ROLE_PERMISSIONS[role] ?? [];
  if (rolePerms.includes(required)) return true;
  if (customPermissions && customPermissions.includes(required)) return true;
  return false;
}
