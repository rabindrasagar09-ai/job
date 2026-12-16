import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectModel } from '@nestjs/mongoose';
import { Request } from 'express';
import { Model, Types } from 'mongoose';
import {
  ApiErrorCode,
  CompanyPermission,
  MembershipStatus,
  hasCompanyPermission,
} from '@job-portal/shared';
import { AppException } from '../../../common/errors/app.exception';
import {
  CompanyMembership,
  CompanyMembershipDocument,
} from '../../../database/schemas/company.schema';
import {
  AuthContextPayload,
  COMPANY_PERMISSION_KEY,
  TenantContextPayload,
} from '../decorators/auth.decorators';

/**
 * Multi-tenant authorization guard (Module 20, Page 27).
 * Never trusts client companyId without verifying active CompanyMembership in DB.
 */
@Injectable()
export class CompanyTenantGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @InjectModel(CompanyMembership.name)
    private readonly membershipModel: Model<CompanyMembershipDocument>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<
      Request & {
        auth?: AuthContextPayload;
        tenant?: TenantContextPayload;
      }
    >();

    if (!req.auth) {
      throw new AppException(ApiErrorCode.UNAUTHENTICATED, 'Authentication required.');
    }

    const rawParam = req.params?.companyId;
    const paramCompanyId = Array.isArray(rawParam) ? rawParam[0] : rawParam;
    const headerCompanyId = req.header('x-company-id');
    const requestedCompanyId =
      paramCompanyId || headerCompanyId || req.auth.activeCompanyId;

    const userIdObj = new Types.ObjectId(req.auth.userId);

    let membership: CompanyMembershipDocument | null = null;

    if (requestedCompanyId) {
      if (!Types.ObjectId.isValid(requestedCompanyId)) {
        throw new AppException(ApiErrorCode.FORBIDDEN, 'Invalid company context.');
      }
      membership = await this.membershipModel.findOne({
        companyId: new Types.ObjectId(requestedCompanyId),
        userId: userIdObj,
        status: MembershipStatus.ACTIVE,
      });
    } else {
      const memberships = await this.membershipModel
        .find({
          userId: userIdObj,
          status: MembershipStatus.ACTIVE,
        })
        .limit(2);

      if (memberships.length > 1) {
        throw new AppException(
          ApiErrorCode.FORBIDDEN,
          'Multiple company memberships found. Please select an active company.',
        );
      }
      membership = memberships[0] ?? null;
    }

    if (!membership) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'No active membership found for the selected company.',
      );
    }

    const requiredPermission = this.reflector.getAllAndOverride<CompanyPermission>(
      COMPANY_PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (
      requiredPermission &&
      !hasCompanyPermission(
        membership.role,
        membership.permissions,
        requiredPermission,
      )
    ) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'Insufficient company role permission.',
      );
    }

    req.tenant = {
      companyId: membership.companyId,
      companyIdStr: membership.companyId.toString(),
      membershipId: membership._id.toString(),
      role: membership.role,
      permissions: membership.permissions,
      assignedJobIds: membership.assignedJobIds ?? [],
    };

    return true;
  }
}
