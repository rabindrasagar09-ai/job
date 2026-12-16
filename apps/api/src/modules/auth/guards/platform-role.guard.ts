import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiErrorCode, PlatformRole } from '@job-portal/shared';
import { AppException } from '../../../common/errors/app.exception';
import {
  AuthContextPayload,
  PLATFORM_ROLES_KEY,
} from '../decorators/auth.decorators';

@Injectable()
export class PlatformRoleGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<PlatformRole[]>(
      PLATFORM_ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const req = context
      .switchToHttp()
      .getRequest<{ auth?: AuthContextPayload }>();
    if (!req.auth) {
      throw new AppException(ApiErrorCode.UNAUTHENTICATED, 'Authentication required.');
    }

    if (!requiredRoles.includes(req.auth.platformRole)) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'You do not have platform role permission for this resource.',
      );
    }

    return true;
  }
}
