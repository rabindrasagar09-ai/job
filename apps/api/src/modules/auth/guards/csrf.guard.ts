import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Request } from 'express';
import * as crypto from 'node:crypto';
import { ApiErrorCode } from '@job-portal/shared';
import { AppException } from '../../../common/errors/app.exception';
import { IS_PUBLIC_KEY } from '../decorators/auth.decorators';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Double-submit CSRF guard (Module 20).
 * Enforces X-CSRF-Token === jp_csrf cookie on state-changing cookie-authenticated requests.
 */
@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(req.method.toUpperCase())) {
      return true;
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    // Only enforce CSRF when authenticating via HttpOnly cookie (not Bearer API clients)
    const hasAccessCookie = Boolean(req.cookies?.['jp_access']);
    if (!hasAccessCookie) {
      return true;
    }

    const cookieCsrf = req.cookies?.['jp_csrf'] as string | undefined;
    const headerCsrf = req.header('x-csrf-token');

    if (!cookieCsrf || !headerCsrf || !this.safeEqual(cookieCsrf, headerCsrf)) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'Invalid or missing CSRF verification token.',
      );
    }

    return true;
  }

  private safeEqual(a: string, b: string): boolean {
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  }
}
