import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import * as jwt from 'jsonwebtoken';
import { Connection, Model, Types } from 'mongoose';
import {
  ACCOUNT_TRANSITIONS,
  AccountStatus,
  ApiErrorCode,
  AuthContextDto,
  MembershipStatus,
  OutboxStatus,
  PlatformRole,
  assertTransition,
} from '@job-portal/shared';
import { AppException } from '../../common/errors/app.exception';
import { runInTransaction } from '../../common/database/transaction.helper';
import {
  generateNumericOtp,
  generateRandomToken,
  hashPassword,
  hashToken,
  verifyPassword,
} from '../../common/utils/crypto.util';
import { normalizeEmail, normalizePhone } from '../../common/utils/sanitize.util';
import {
  AuthToken,
  AuthTokenDocument,
  User,
  UserDocument,
  UserSession,
  UserSessionDocument,
} from '../../database/schemas/user.schema';
import {
  Company,
  CompanyDocument,
  CompanyMembership,
  CompanyMembershipDocument,
} from '../../database/schemas/company.schema';
import { CandidateProfile, CandidateProfileDocument } from '../../database/schemas/candidate.schema';
import {
  NotificationPreference,
  NotificationPreferenceDocument,
  OutboxEvent,
  OutboxEventDocument,
} from '../../database/schemas/platform.schema';
import { CaptchaService } from '../../infrastructure/captcha.service';
import { AuditService } from '../audit/audit.service';
import {
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
  SendOtpDto,
  VerifyEmailDto,
  VerifyOtpDto,
} from './auth.dto';

export interface SessionTokensResult {
  accessToken: string;
  refreshToken: string;
  csrfToken: string;
  accessTtlSeconds: number;
  refreshTtlDays: number;
  context: AuthContextDto;
}

@Injectable()
export class AuthService {
  private readonly pepper: string;
  private readonly accessSecret: string;
  private readonly accessTtlSeconds: number;
  private readonly refreshTtlDays: number;
  private readonly webUrl: string;

  constructor(
    private readonly config: ConfigService,
    private readonly captchaService: CaptchaService,
    private readonly auditService: AuditService,
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(UserSession.name)
    private readonly sessionModel: Model<UserSessionDocument>,
    @InjectModel(AuthToken.name)
    private readonly authTokenModel: Model<AuthTokenDocument>,
    @InjectModel(CompanyMembership.name)
    private readonly membershipModel: Model<CompanyMembershipDocument>,
    @InjectModel(Company.name)
    private readonly companyModel: Model<CompanyDocument>,
    @InjectModel(CandidateProfile.name)
    private readonly candidateProfileModel: Model<CandidateProfileDocument>,
    @InjectModel(NotificationPreference.name)
    private readonly notifPrefModel: Model<NotificationPreferenceDocument>,
    @InjectModel(OutboxEvent.name)
    private readonly outboxModel: Model<OutboxEventDocument>,
  ) {
    this.pepper = this.config.get<string>('TOKEN_HASH_PEPPER', 'dev-pepper');
    this.accessSecret = this.config.get<string>('JWT_ACCESS_SECRET', 'dev-secret');
    this.accessTtlSeconds = Number(
      this.config.get<string>('ACCESS_TOKEN_TTL_SECONDS', '900'),
    );
    this.refreshTtlDays = Number(
      this.config.get<string>('REFRESH_TOKEN_TTL_DAYS', '14'),
    );
    this.webUrl = this.config.get<string>('WEB_URL', 'http://localhost:3000');
  }

  async register(
    dto: RegisterDto,
    remoteIp?: string,
    requestId?: string,
  ): Promise<{ id: string; status: AccountStatus; email: string }> {
    await this.captchaService.verifyToken(dto.captchaToken, remoteIp);

    const emailNormalized = normalizeEmail(dto.email);
    const existing = await this.userModel.findOne({ emailNormalized }).lean();
    if (existing) {
      throw new AppException(
        ApiErrorCode.CONFLICT,
        'An account with this email already exists.',
        { email: 'Email is already registered.' },
      );
    }

    const passwordHash = await hashPassword(dto.password);
    const rawVerifyToken = generateRandomToken(32);
    const tokenHash = hashToken(rawVerifyToken, this.pepper);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const createdUser = await runInTransaction(this.connection, async (session) => {
      const [user] = await this.userModel.create(
        [
          {
            name: dto.name.trim(),
            email: emailNormalized,
            emailNormalized,
            passwordHash,
            platformRole: dto.accountType,
            status: AccountStatus.PENDING_VERIFICATION,
            emailVerified: false,
            consents: dto.acceptedTerms
              ? [
                  {
                    consentType: 'terms_and_privacy',
                    version: '1.0',
                    acceptedAt: new Date(),
                  },
                ]
              : [],
          },
        ],
        { session },
      );

      await this.authTokenModel.create(
        [
          {
            userId: user._id,
            purpose: 'email_verification',
            tokenHash,
            targetValue: emailNormalized,
            expiresAt,
          },
        ],
        { session },
      );

      await this.notifPrefModel.create([{ userId: user._id }], { session });

      if (dto.accountType === PlatformRole.CANDIDATE) {
        await this.candidateProfileModel.create(
          [{ userId: user._id, location: {} }],
          { session },
        );
      }

      const verifyUrl = `${this.webUrl}/verify-email?token=${rawVerifyToken}`;
      await this.outboxModel.create(
        [
          {
            eventType: 'auth.email_verification',
            aggregateType: 'User',
            aggregateId: user._id.toString(),
            payload: {
              userId: user._id.toString(),
              to: emailNormalized,
              name: user.name,
              accountType: dto.accountType,
              verifyUrl,
            },
            status: OutboxStatus.PENDING,
            idempotencyKey: `verify-email:${user._id.toString()}:${Date.now()}`,
          },
        ],
        { session },
      );

      await this.auditService.record(
        {
          actorId: user._id,
          actorEmail: emailNormalized,
          action: 'user.registered',
          resource: 'User',
          resourceId: user._id.toString(),
          newState: { status: user.status, platformRole: user.platformRole },
          requestId,
        },
        session,
      );

      return user;
    });

    return {
      id: createdUser._id.toString(),
      status: createdUser.status,
      email: createdUser.email,
    };
  }

  async verifyEmail(
    dto: VerifyEmailDto,
    requestId?: string,
  ): Promise<{ verified: boolean; status: AccountStatus }> {
    const tokenHash = hashToken(dto.token.trim(), this.pepper);
    const tokenDoc = await this.authTokenModel.findOne({
      tokenHash,
      purpose: 'email_verification',
      usedAt: null,
      expiresAt: { $gt: new Date() },
    });

    if (!tokenDoc) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Verification token is invalid or has expired.',
      );
    }

    const user = await this.userModel.findById(tokenDoc.userId);
    if (!user) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Account not found.');
    }

    const oldStatus = user.status;
    if (user.status === AccountStatus.PENDING_VERIFICATION) {
      assertTransition(
        ACCOUNT_TRANSITIONS,
        user.status,
        AccountStatus.ACTIVE,
        'Account',
      );
      user.status = AccountStatus.ACTIVE;
    }

    await runInTransaction(this.connection, async (session) => {
      tokenDoc.usedAt = new Date();
      await tokenDoc.save({ session });

      user.emailVerified = true;
      user.verifiedAt = new Date();
      await user.save({ session });

      await this.auditService.record(
        {
          actorId: user._id,
          actorEmail: user.email,
          action: 'user.email_verified',
          resource: 'User',
          resourceId: user._id.toString(),
          oldState: { status: oldStatus, emailVerified: false },
          newState: { status: user.status, emailVerified: true },
          requestId,
        },
        session,
      );
    });

    return { verified: true, status: user.status };
  }

  async login(
    dto: LoginDto,
    meta: { userAgent?: string; ipAddress?: string; requestId?: string },
  ): Promise<SessionTokensResult> {
    await this.captchaService.verifyToken(dto.captchaToken, meta.ipAddress);

    const emailNormalized = normalizeEmail(dto.email);
    const user = await this.userModel
      .findOne({ emailNormalized })
      .select('+passwordHash');

    // Generic error message to reduce account enumeration
    if (!user) {
      throw new AppException(
        ApiErrorCode.UNAUTHENTICATED,
        'Invalid email or password.',
      );
    }

    const validPassword = await verifyPassword(user.passwordHash, dto.password);
    if (!validPassword) {
      throw new AppException(
        ApiErrorCode.UNAUTHENTICATED,
        'Invalid email or password.',
      );
    }

    if (
      user.status === AccountStatus.SUSPENDED ||
      user.status === AccountStatus.DEACTIVATED
    ) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'Your account has been suspended or deactivated.',
      );
    }

    return this.createSessionForUser(user, meta);
  }

  async refreshSession(
    rawRefreshToken: string | undefined,
    meta: { userAgent?: string; ipAddress?: string },
  ): Promise<SessionTokensResult> {
    if (!rawRefreshToken) {
      throw new AppException(
        ApiErrorCode.UNAUTHENTICATED,
        'Refresh token is missing.',
      );
    }

    const refreshTokenHash = hashToken(rawRefreshToken, this.pepper);
    const existing = await this.sessionModel.findOne({ refreshTokenHash });

    if (!existing) {
      throw new AppException(
        ApiErrorCode.UNAUTHENTICATED,
        'Session is invalid or expired.',
      );
    }

    // Token reuse detection: revoke entire token family
    if (existing.revokedAt || existing.expiresAt <= new Date()) {
      await this.sessionModel.updateMany(
        { tokenFamily: existing.tokenFamily, revokedAt: null },
        { $set: { revokedAt: new Date(), revokeReason: 'refresh_reuse_detected' } },
      );
      throw new AppException(
        ApiErrorCode.UNAUTHENTICATED,
        'Session expired or revoked. Please sign in again.',
      );
    }

    const user = await this.userModel.findById(existing.userId);
    if (
      !user ||
      user.status === AccountStatus.SUSPENDED ||
      user.status === AccountStatus.DEACTIVATED
    ) {
      existing.revokedAt = new Date();
      existing.revokeReason = 'account_inactive';
      await existing.save();
      throw new AppException(
        ApiErrorCode.UNAUTHENTICATED,
        'Account is no longer active.',
      );
    }

    // Rotate refresh token
    existing.revokedAt = new Date();
    existing.revokeReason = 'rotated';
    await existing.save();

    return this.createSessionForUser(user, {
      ...meta,
      tokenFamily: existing.tokenFamily,
      preferredCompanyId: existing.activeCompanyId?.toString() ?? null,
    });
  }

  async logout(sessionId: string, userId: string): Promise<{ loggedOut: boolean }> {
    await this.sessionModel.updateOne(
      {
        _id: new Types.ObjectId(sessionId),
        userId: new Types.ObjectId(userId),
        revokedAt: null,
      },
      { $set: { revokedAt: new Date(), revokeReason: 'user_logout' } },
    );
    return { loggedOut: true };
  }

  async sendPhoneOtp(
    userId: string,
    dto: SendOtpDto,
    remoteIp?: string,
  ): Promise<{ sent: boolean; expiresInMinutes: number }> {
    await this.captchaService.verifyToken(dto.captchaToken, remoteIp);
    const phoneNormalized = normalizePhone(dto.phone);
    if (phoneNormalized.length < 8) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Please enter a valid phone number.',
        { phone: 'Invalid phone number.' },
      );
    }

    const otp = generateNumericOtp(6);
    const tokenHash = hashToken(otp, this.pepper);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await this.authTokenModel.updateMany(
      { userId: new Types.ObjectId(userId), purpose: 'phone_otp', usedAt: null },
      { $set: { usedAt: new Date() } },
    );

    await this.authTokenModel.create({
      userId: new Types.ObjectId(userId),
      purpose: 'phone_otp',
      tokenHash,
      targetValue: phoneNormalized,
      expiresAt,
    });

    await this.outboxModel.create({
      eventType: 'auth.phone_otp',
      aggregateType: 'User',
      aggregateId: userId,
      payload: {
        userId,
        toPhone: phoneNormalized,
        otp,
      },
      status: OutboxStatus.PENDING,
      idempotencyKey: `phone-otp:${userId}:${Date.now()}`,
    });

    return { sent: true, expiresInMinutes: 10 };
  }

  async verifyPhoneOtp(
    userId: string,
    dto: VerifyOtpDto,
  ): Promise<{ phoneVerified: boolean; phone: string }> {
    const phoneNormalized = normalizePhone(dto.phone);
    const tokenDoc = await this.authTokenModel.findOne({
      userId: new Types.ObjectId(userId),
      purpose: 'phone_otp',
      targetValue: phoneNormalized,
      usedAt: null,
      expiresAt: { $gt: new Date() },
    });

    if (!tokenDoc) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'OTP expired or not found.',
      );
    }

    if (tokenDoc.attempts >= 5) {
      tokenDoc.usedAt = new Date();
      await tokenDoc.save();
      throw new AppException(
        ApiErrorCode.RATE_LIMITED,
        'Maximum OTP verification attempts exceeded.',
      );
    }

    const providedHash = hashToken(dto.otp.trim(), this.pepper);
    if (providedHash !== tokenDoc.tokenHash) {
      tokenDoc.attempts += 1;
      await tokenDoc.save();
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Invalid OTP code.',
      );
    }

    await runInTransaction(this.connection, async (session) => {
      tokenDoc.usedAt = new Date();
      await tokenDoc.save({ session });

      await this.userModel.updateOne(
        { _id: new Types.ObjectId(userId) },
        {
          $set: {
            phone: phoneNormalized,
            phoneNormalized,
            phoneVerified: true,
            phoneVerifiedAt: new Date(),
          },
        },
        { session },
      );
    });

    return { phoneVerified: true, phone: phoneNormalized };
  }

  async forgotPassword(
    dto: ForgotPasswordDto,
    remoteIp?: string,
  ): Promise<{ accepted: boolean }> {
    await this.captchaService.verifyToken(dto.captchaToken, remoteIp);
    const emailNormalized = normalizeEmail(dto.email);
    const user = await this.userModel.findOne({ emailNormalized });

    if (user && user.status !== AccountStatus.SUSPENDED) {
      const rawToken = generateRandomToken(32);
      const tokenHash = hashToken(rawToken, this.pepper);
      const expiresAt = new Date(Date.now() + 60 * 60 * 1000);

      await this.authTokenModel.create({
        userId: user._id,
        purpose: 'password_reset',
        tokenHash,
        targetValue: emailNormalized,
        expiresAt,
      });

      await this.outboxModel.create({
        eventType: 'auth.password_reset',
        aggregateType: 'User',
        aggregateId: user._id.toString(),
        payload: {
          userId: user._id.toString(),
          to: emailNormalized,
          name: user.name,
          resetUrl: `${this.webUrl}/reset-password?token=${rawToken}`,
        },
        status: OutboxStatus.PENDING,
        idempotencyKey: `pwd-reset:${user._id.toString()}:${Date.now()}`,
      });
    }

    // Generic response to avoid email enumeration
    return { accepted: true };
  }

  async resetPassword(
    dto: ResetPasswordDto,
    requestId?: string,
  ): Promise<{ reset: boolean }> {
    const tokenHash = hashToken(dto.token.trim(), this.pepper);
    const tokenDoc = await this.authTokenModel.findOne({
      tokenHash,
      purpose: 'password_reset',
      usedAt: null,
      expiresAt: { $gt: new Date() },
    });

    if (!tokenDoc) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Password reset token is invalid or expired.',
      );
    }

    const passwordHash = await hashPassword(dto.newPassword);

    await runInTransaction(this.connection, async (session) => {
      tokenDoc.usedAt = new Date();
      await tokenDoc.save({ session });

      await this.userModel.updateOne(
        { _id: tokenDoc.userId },
        { $set: { passwordHash } },
        { session },
      );

      // Revoke all active sessions on password reset
      await this.sessionModel.updateMany(
        { userId: tokenDoc.userId, revokedAt: null },
        { $set: { revokedAt: new Date(), revokeReason: 'password_reset' } },
        { session },
      );

      await this.auditService.record(
        {
          actorId: tokenDoc.userId,
          action: 'user.password_reset',
          resource: 'User',
          resourceId: tokenDoc.userId.toString(),
          requestId,
        },
        session,
      );
    });

    return { reset: true };
  }

  async getAuthContext(
    userId: string,
    activeCompanyId: string | null,
  ): Promise<AuthContextDto> {
    const user = await this.userModel.findById(userId).lean();
    if (!user) {
      throw new AppException(ApiErrorCode.UNAUTHENTICATED, 'User not found.');
    }

    const memberships = await this.membershipModel
      .find({ userId: user._id, status: MembershipStatus.ACTIVE })
      .lean();

    const companyIds = memberships.map((m) => m.companyId);
    const companies = companyIds.length
      ? await this.companyModel.find({ _id: { $in: companyIds } }).lean()
      : [];
    const companyMap = new Map(companies.map((c) => [c._id.toString(), c]));

    const membershipDtos = memberships
      .map((m) => {
        const c = companyMap.get(m.companyId.toString());
        if (!c) return null;
        return {
          id: m._id.toString(),
          companyId: m.companyId.toString(),
          companyName: c.name,
          companySlug: c.slug,
          verificationStatus: c.verificationStatus,
          role: m.role,
          status: m.status,
          permissions: m.permissions ?? [],
          assignedJobIds: (m.assignedJobIds ?? []).map((id) => id.toString()),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    let resolvedCompanyId = activeCompanyId;
    if (
      resolvedCompanyId &&
      !membershipDtos.some((m) => m.companyId === resolvedCompanyId)
    ) {
      resolvedCompanyId = null;
    }
    if (!resolvedCompanyId && membershipDtos.length === 1) {
      resolvedCompanyId = membershipDtos[0].companyId;
    }

    return {
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        phone: user.phone ?? null,
        emailVerified: user.emailVerified,
        phoneVerified: user.phoneVerified,
        platformRole: user.platformRole,
        status: user.status,
        createdAt: (user as unknown as { createdAt: Date }).createdAt.toISOString(),
      },
      memberships: membershipDtos,
      activeCompanyId: resolvedCompanyId,
    };
  }

  async switchActiveCompany(
    userId: string,
    sessionId: string,
    companyId: string,
  ): Promise<{ activeCompanyId: string }> {
    const membership = await this.membershipModel
      .findOne({
        userId: new Types.ObjectId(userId),
        companyId: new Types.ObjectId(companyId),
        status: MembershipStatus.ACTIVE,
      })
      .lean();

    if (!membership) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'You do not have an active membership in this company.',
      );
    }

    await this.sessionModel.updateOne(
      { _id: new Types.ObjectId(sessionId), userId: new Types.ObjectId(userId) },
      { $set: { activeCompanyId: membership.companyId } },
    );

    return { activeCompanyId: companyId };
  }

  private async createSessionForUser(
    user: UserDocument,
    meta: {
      userAgent?: string;
      ipAddress?: string;
      tokenFamily?: string;
      preferredCompanyId?: string | null;
    },
  ): Promise<SessionTokensResult> {
    const rawRefreshToken = generateRandomToken(48);
    const refreshTokenHash = hashToken(rawRefreshToken, this.pepper);
    const csrfToken = generateRandomToken(24);
    const tokenFamily = meta.tokenFamily || generateRandomToken(16);
    const expiresAt = new Date(
      Date.now() + this.refreshTtlDays * 24 * 60 * 60 * 1000,
    );

    const memberships = await this.membershipModel
      .find({ userId: user._id, status: MembershipStatus.ACTIVE })
      .lean();

    let activeCompanyId: Types.ObjectId | null = null;
    if (
      meta.preferredCompanyId &&
      memberships.some((m) => m.companyId.toString() === meta.preferredCompanyId)
    ) {
      activeCompanyId = new Types.ObjectId(meta.preferredCompanyId);
    } else if (memberships.length === 1) {
      activeCompanyId = memberships[0].companyId;
    }

    const session = await this.sessionModel.create({
      userId: user._id,
      refreshTokenHash,
      tokenFamily,
      userAgent: meta.userAgent ?? null,
      ipAddress: meta.ipAddress ?? null,
      activeCompanyId,
      expiresAt,
    });

    const accessToken = jwt.sign(
      {
        sub: user._id.toString(),
        sid: session._id.toString(),
        role: user.platformRole,
      },
      this.accessSecret,
      { expiresIn: this.accessTtlSeconds },
    );

    const context = await this.getAuthContext(
      user._id.toString(),
      activeCompanyId ? activeCompanyId.toString() : null,
    );

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      csrfToken,
      accessTtlSeconds: this.accessTtlSeconds,
      refreshTtlDays: this.refreshTtlDays,
      context,
    };
  }
}
