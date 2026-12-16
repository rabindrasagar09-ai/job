import {
  CanActivate,
  ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Request } from 'express';
import * as jwt from 'jsonwebtoken';
import { Model, Types } from 'mongoose';
import { AccountStatus, ApiErrorCode, PlatformRole } from '@job-portal/shared';
import { AppException } from '../../../common/errors/app.exception';
import { User, UserDocument, UserSession, UserSessionDocument } from '../../../database/schemas/user.schema';
import {
  ALLOW_PENDING_VERIFICATION_KEY,
  AuthContextPayload,
  IS_PUBLIC_KEY,
} from '../decorators/auth.decorators';

interface AccessTokenClaims {
  sub: string;
  sid: string;
  role: PlatformRole;
}

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly config: ConfigService,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(UserSession.name)
    private readonly sessionModel: Model<UserSessionDocument>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const allowPending = this.reflector.getAllAndOverride<boolean>(
      ALLOW_PENDING_VERIFICATION_KEY,
      [context.getHandler(), context.getClass()],
    );

    const req = context
      .switchToHttp()
      .getRequest<Request & { auth?: AuthContextPayload }>();
    const token = this.extractToken(req);

    if (!token) {
      if (isPublic) return true;
      throw new AppException(ApiErrorCode.UNAUTHENTICATED, 'Authentication required.');
    }

    let claims: AccessTokenClaims;
    try {
      const secret = this.config.get<string>('JWT_ACCESS_SECRET', '');
      claims = jwt.verify(token, secret) as AccessTokenClaims;
    } catch {
      if (isPublic) return true;
      throw new AppException(
        ApiErrorCode.UNAUTHENTICATED,
        'Session expired or invalid.',
      );
    }

    if (
      !Types.ObjectId.isValid(claims.sub) ||
      !Types.ObjectId.isValid(claims.sid)
    ) {
      if (isPublic) return true;
      throw new AppException(ApiErrorCode.UNAUTHENTICATED, 'Invalid session.');
    }

    const [user, session] = await Promise.all([
      this.userModel.findById(claims.sub).lean(),
      this.sessionModel
        .findOne({
          _id: new Types.ObjectId(claims.sid),
          userId: new Types.ObjectId(claims.sub),
          revokedAt: null,
          expiresAt: { $gt: new Date() },
        })
        .lean(),
    ]);

    if (!user || !session) {
      if (isPublic) return true;
      throw new AppException(
        ApiErrorCode.UNAUTHENTICATED,
        'Session revoked or expired.',
      );
    }

    if (
      user.status === AccountStatus.SUSPENDED ||
      user.status === AccountStatus.DEACTIVATED
    ) {
      if (isPublic) return true;
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'Account is not active. Please contact support.',
      );
    }

    if (
      user.status === AccountStatus.PENDING_VERIFICATION &&
      !allowPending &&
      !isPublic
    ) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'Please verify your email address before performing this action.',
      );
    }

    req.auth = {
      userId: user._id.toString(),
      sessionId: session._id.toString(),
      email: user.email,
      platformRole: user.platformRole,
      emailVerified: user.emailVerified,
      phoneVerified: user.phoneVerified,
      activeCompanyId: session.activeCompanyId
        ? session.activeCompanyId.toString()
        : null,
    };

    return true;
  }

  private extractToken(req: Request): string | null {
    const cookieToken = req.cookies?.['jp_access'] as string | undefined;
    if (cookieToken) return cookieToken;
    const authHeader = req.header('authorization');
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.slice(7).trim();
    }
    return null;
  }
}
