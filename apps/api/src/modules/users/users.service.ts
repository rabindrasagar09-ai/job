import { Injectable } from '@nestjs/common';
import { InjectConnection, InjectModel } from '@nestjs/mongoose';
import { Connection, Model, Types } from 'mongoose';
import {
  ACCOUNT_TRANSITIONS,
  AccountStatus,
  ApiErrorCode,
  assertTransition,
} from '@job-portal/shared';
import { AppException } from '../../common/errors/app.exception';
import { runInTransaction } from '../../common/database/transaction.helper';
import { hashPassword, verifyPassword } from '../../common/utils/crypto.util';
import {
  User,
  UserDocument,
  UserSession,
  UserSessionDocument,
} from '../../database/schemas/user.schema';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class UsersService {
  constructor(
    @InjectConnection() private readonly connection: Connection,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    @InjectModel(UserSession.name)
    private readonly sessionModel: Model<UserSessionDocument>,
    private readonly auditService: AuditService,
  ) {}

  async listSessions(userId: string, currentSessionId: string) {
    const sessions = await this.sessionModel
      .find({
        userId: new Types.ObjectId(userId),
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      })
      .sort({ createdAt: -1 })
      .lean();

    return sessions.map((s) => ({
      id: s._id.toString(),
      userAgent: s.userAgent ?? null,
      ipAddress: s.ipAddress ?? null,
      isCurrent: s._id.toString() === currentSessionId,
      createdAt: (s as unknown as { createdAt: Date }).createdAt.toISOString(),
      expiresAt: s.expiresAt.toISOString(),
    }));
  }

  async revokeSession(userId: string, sessionId: string) {
    if (!Types.ObjectId.isValid(sessionId)) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Session not found.');
    }
    const res = await this.sessionModel.updateOne(
      {
        _id: new Types.ObjectId(sessionId),
        userId: new Types.ObjectId(userId),
        revokedAt: null,
      },
      { $set: { revokedAt: new Date(), revokeReason: 'user_revoked' } },
    );
    if (res.matchedCount === 0) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'Session not found.');
    }
    return { revoked: true };
  }

  async changePassword(
    userId: string,
    currentSessionId: string,
    currentPassword: string,
    newPassword: string,
    requestId?: string,
  ) {
    const user = await this.userModel
      .findById(userId)
      .select('+passwordHash');
    if (!user) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'User not found.');
    }

    const ok = await verifyPassword(user.passwordHash, currentPassword);
    if (!ok) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Current password is incorrect.',
        { currentPassword: 'Incorrect current password.' },
      );
    }

    const passwordHash = await hashPassword(newPassword);
    await runInTransaction(this.connection, async (session) => {
      user.passwordHash = passwordHash;
      await user.save({ session });

      await this.sessionModel.updateMany(
        {
          userId: user._id,
          _id: { $ne: new Types.ObjectId(currentSessionId) },
          revokedAt: null,
        },
        { $set: { revokedAt: new Date(), revokeReason: 'password_changed' } },
        { session },
      );

      await this.auditService.record(
        {
          actorId: user._id,
          actorEmail: user.email,
          action: 'user.password_changed',
          resource: 'User',
          resourceId: user._id.toString(),
          requestId,
        },
        session,
      );
    });

    return { updated: true };
  }

  async getConsents(userId: string) {
    const user = await this.userModel.findById(userId).lean();
    if (!user) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'User not found.');
    }
    return user.consents ?? [];
  }

  async updateConsent(
    userId: string,
    consentType: string,
    granted: boolean,
    requestId?: string,
  ) {
    const user = await this.userModel.findById(userId);
    if (!user) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'User not found.');
    }

    if (granted) {
      user.consents.push({
        consentType,
        version: '1.0',
        acceptedAt: new Date(),
        withdrawnAt: null,
      });
    } else {
      for (const c of user.consents) {
        if (c.consentType === consentType && !c.withdrawnAt) {
          c.withdrawnAt = new Date();
        }
      }
    }

    await user.save();
    await this.auditService.record({
      actorId: user._id,
      actorEmail: user.email,
      action: granted ? 'user.consent_granted' : 'user.consent_withdrawn',
      resource: 'User',
      resourceId: user._id.toString(),
      newState: { consentType, granted },
      requestId,
    });

    return user.consents;
  }

  async requestAccountDeletion(
    userId: string,
    reason: string,
    requestId?: string,
  ) {
    const user = await this.userModel.findById(userId);
    if (!user) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'User not found.');
    }

    const oldStatus = user.status;
    assertTransition(
      ACCOUNT_TRANSITIONS,
      oldStatus,
      AccountStatus.DELETION_REQUESTED,
      'Account',
    );

    await runInTransaction(this.connection, async (session) => {
      user.status = AccountStatus.DELETION_REQUESTED;
      user.deletionRequestedAt = new Date();
      user.statusReason = reason;
      await user.save({ session });

      await this.auditService.record(
        {
          actorId: user._id,
          actorEmail: user.email,
          action: 'user.deletion_requested',
          resource: 'User',
          resourceId: user._id.toString(),
          oldState: { status: oldStatus },
          newState: { status: user.status },
          reason,
          requestId,
        },
        session,
      );
    });

    return {
      status: user.status,
      deletionRequestedAt: user.deletionRequestedAt?.toISOString() ?? null,
    };
  }
}
