import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { AccountStatus, PlatformRole } from '@job-portal/shared';

@Schema({ collection: 'users', timestamps: true })
export class User {
  @Prop({ required: true, trim: true, maxlength: 120 })
  name: string;

  @Prop({ required: true, trim: true, lowercase: true })
  email: string;

  @Prop({ required: true, trim: true, lowercase: true })
  emailNormalized: string;

  @Prop({ type: String, default: null })
  phone?: string | null;

  @Prop({ type: String, default: null })
  phoneNormalized?: string | null;

  @Prop({ required: true, select: false })
  passwordHash: string;

  @Prop({ required: true, enum: PlatformRole })
  platformRole: PlatformRole;

  @Prop({
    required: true,
    enum: AccountStatus,
    default: AccountStatus.PENDING_VERIFICATION,
  })
  status: AccountStatus;

  @Prop({ default: false })
  emailVerified: boolean;

  @Prop({ type: Date, default: null })
  verifiedAt?: Date | null;

  @Prop({ default: false })
  phoneVerified: boolean;

  @Prop({ type: Date, default: null })
  phoneVerifiedAt?: Date | null;

  @Prop({ type: Date, default: null })
  deletionRequestedAt?: Date | null;

  @Prop({ type: String, default: null })
  statusReason?: string | null;

  @Prop({
    type: [
      {
        consentType: { type: String, required: true },
        version: { type: String, required: true },
        acceptedAt: { type: Date, required: true },
        withdrawnAt: { type: Date, default: null },
      },
    ],
    default: [],
  })
  consents: Array<{
    consentType: string;
    version: string;
    acceptedAt: Date;
    withdrawnAt?: Date | null;
  }>;
}

export type UserDocument = HydratedDocument<User>;
export const UserSchema = SchemaFactory.createForClass(User);

UserSchema.index({ emailNormalized: 1 }, { unique: true });
UserSchema.index({ email: 1 }, { unique: true });
UserSchema.index(
  { phoneNormalized: 1 },
  {
    unique: true,
    partialFilterExpression: { phoneNormalized: { $type: 'string' } },
  },
);
UserSchema.index({ platformRole: 1, status: 1 });

@Schema({ collection: 'user_sessions', timestamps: true })
export class UserSession {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId: Types.ObjectId;

  @Prop({ required: true })
  refreshTokenHash: string;

  @Prop({ required: true })
  tokenFamily: string;

  @Prop({ type: String, default: null })
  userAgent?: string | null;

  @Prop({ type: String, default: null })
  ipAddress?: string | null;

  @Prop({ type: Types.ObjectId, ref: 'Company', default: null })
  activeCompanyId?: Types.ObjectId | null;

  @Prop({ required: true })
  expiresAt: Date;

  @Prop({ type: Date, default: null })
  revokedAt?: Date | null;

  @Prop({ type: String, default: null })
  revokeReason?: string | null;
}

export type UserSessionDocument = HydratedDocument<UserSession>;
export const UserSessionSchema = SchemaFactory.createForClass(UserSession);
UserSessionSchema.index({ userId: 1, revokedAt: 1 });
UserSessionSchema.index({ refreshTokenHash: 1 }, { unique: true });
UserSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

@Schema({ collection: 'auth_tokens', timestamps: true })
export class AuthToken {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId: Types.ObjectId;

  @Prop({
    required: true,
    enum: ['email_verification', 'password_reset', 'phone_otp'],
  })
  purpose: 'email_verification' | 'password_reset' | 'phone_otp';

  @Prop({ required: true })
  tokenHash: string;

  @Prop({ type: String, default: null })
  targetValue?: string | null;

  @Prop({ default: 0 })
  attempts: number;

  @Prop({ required: true })
  expiresAt: Date;

  @Prop({ type: Date, default: null })
  usedAt?: Date | null;
}

export type AuthTokenDocument = HydratedDocument<AuthToken>;
export const AuthTokenSchema = SchemaFactory.createForClass(AuthToken);
AuthTokenSchema.index({ tokenHash: 1, purpose: 1 });
AuthTokenSchema.index({ userId: 1, purpose: 1, usedAt: 1 });
AuthTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
