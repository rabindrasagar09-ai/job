import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Types } from 'mongoose';
import {
  ApiErrorCode,
  CompanyPermission,
  CompanyRole,
  MembershipStatus,
  PlatformRole,
  hasCompanyPermission,
} from '@job-portal/shared';
import { tenantFilter } from '../src/common/database/transaction.helper';
import { CompanyTenantGuard } from '../src/modules/auth/guards/company-tenant.guard';
import { PlatformRoleGuard } from '../src/modules/auth/guards/platform-role.guard';
import { AppException } from '../src/common/errors/app.exception';

describe('Multi-tenant isolation & authorization tests (Module 20 & 21)', () => {
  it('tenantFilter always injects companyId to prevent unscoped queries', () => {
    const companyA = new Types.ObjectId();
    const jobId = new Types.ObjectId();
    const filter = tenantFilter(companyA, { _id: jobId });
    expect(filter.companyId).toEqual(companyA);
    expect(filter._id).toEqual(jobId);
  });

  it('CompanyTenantGuard blocks access to Company B when user only belongs to Company A', async () => {
    const companyA = new Types.ObjectId();
    const companyB = new Types.ObjectId();
    const userId = new Types.ObjectId();

    const membershipModelMock = {
      findOne: jest.fn().mockImplementation(async (query: { companyId: Types.ObjectId }) => {
        if (query.companyId.equals(companyA)) {
          return {
            _id: new Types.ObjectId(),
            companyId: companyA,
            userId,
            role: CompanyRole.OWNER,
            status: MembershipStatus.ACTIVE,
            permissions: Object.values(CompanyPermission),
            assignedJobIds: [],
          };
        }
        return null;
      }),
      find: jest.fn(),
    };

    const reflector = new Reflector();
    const guard = new CompanyTenantGuard(
      reflector,
      membershipModelMock as never,
    );

    const mockReq = {
      params: { companyId: companyB.toString() },
      header: () => undefined,
      auth: {
        userId: userId.toString(),
        sessionId: new Types.ObjectId().toString(),
        email: 'owner@companya.com',
        platformRole: PlatformRole.EMPLOYER,
        emailVerified: true,
        phoneVerified: false,
        activeCompanyId: companyA.toString(),
      },
    };

    const ctx = {
      switchToHttp: () => ({ getRequest: () => mockReq }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as unknown as ExecutionContext;

    await expect(guard.canActivate(ctx)).rejects.toThrow(AppException);
    try {
      await guard.canActivate(ctx);
    } catch (e) {
      expect((e as AppException).code).toBe(ApiErrorCode.FORBIDDEN);
    }
  });

  it('PlatformRoleGuard prevents employer or candidate from calling platform admin endpoints', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue([PlatformRole.PLATFORM_ADMIN]),
    } as unknown as Reflector;
    const guard = new PlatformRoleGuard(reflector);

    const ctx = {
      switchToHttp: () => ({
        getRequest: () => ({
          auth: { platformRole: PlatformRole.EMPLOYER },
        }),
      }),
      getHandler: () => ({}),
      getClass: () => ({}),
    } as unknown as ExecutionContext;

    expect(() => guard.canActivate(ctx)).toThrow(AppException);
  });

  it('denies resume download permission to Viewer role by default', () => {
    expect(
      hasCompanyPermission(CompanyRole.VIEWER, [], CompanyPermission.RESUMES_READ),
    ).toBe(false);
    expect(
      hasCompanyPermission(CompanyRole.VIEWER, [], CompanyPermission.APPLICATIONS_READ),
    ).toBe(true);
    expect(
      hasCompanyPermission(CompanyRole.RECRUITER, [], CompanyPermission.RESUMES_READ),
    ).toBe(true);
  });
});
