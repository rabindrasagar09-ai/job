import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import {
  CompanyRole,
  CompanySize,
  CompanyVerificationStatus,
  MembershipStatus,
} from '@job-portal/shared';

@Schema({ _id: false })
export class CompanyAddress {
  @Prop({ type: String, trim: true })
  line1?: string;

  @Prop({ type: String, trim: true })
  city?: string;

  @Prop({ type: String, trim: true })
  state?: string;

  @Prop({ type: String, trim: true })
  postalCode?: string;

  @Prop({ type: String, trim: true, default: 'India' })
  country?: string;
}

@Schema({ _id: false })
export class VerificationDocMetadata {
  @Prop({ required: true })
  id: string;

  @Prop({ required: true, trim: true })
  label: string;

  @Prop({ required: true })
  objectKey: string;

  @Prop({ required: true })
  filename: string;

  @Prop({ required: true })
  mime: string;

  @Prop({ required: true })
  size: number;

  @Prop({ required: true, default: 'pending' })
  scanStatus: string;

  @Prop({ required: true, default: () => new Date() })
  uploadedAt: Date;
}

@Schema({ collection: 'companies', timestamps: true })
export class Company {
  @Prop({ required: true, trim: true, maxlength: 160 })
  name: string;

  @Prop({ required: true, trim: true, lowercase: true })
  slug: string;

  @Prop({ required: true, trim: true, lowercase: true })
  officialEmail: string;

  @Prop({ default: false })
  officialEmailVerified: boolean;

  @Prop({ type: String, default: null })
  phone?: string | null;

  @Prop({ type: String, default: null })
  website?: string | null;

  @Prop({ type: Types.ObjectId, ref: 'Industry', default: null })
  industryId?: Types.ObjectId | null;

  @Prop({ type: String, enum: CompanySize, default: null })
  size?: CompanySize | null;

  @Prop({ type: CompanyAddress, default: {} })
  address: CompanyAddress;

  @Prop({ type: String, default: null, maxlength: 5000 })
  about?: string | null;

  @Prop({ type: String, default: null })
  logoObjectKey?: string | null;

  @Prop({ type: String, default: null })
  bannerObjectKey?: string | null;

  @Prop({ type: String, default: null })
  gstinOrCin?: string | null;

  @Prop({ type: String, default: null })
  registrationNumber?: string | null;

  @Prop({
  type: String,
  required: true,
  enum: Object.values(CompanyVerificationStatus),
  default: CompanyVerificationStatus.PENDING,
})
verificationStatus: CompanyVerificationStatus;

  @Prop({ type: String, default: null })
  verificationReason?: string | null;

  @Prop({ type: [VerificationDocMetadata], default: [] })
  verificationDocuments: VerificationDocMetadata[];

  @Prop({ default: false })
  trustedAutoApproveJobs: boolean;

  @Prop({ default: false })
  isSuspended: boolean;
}

export type CompanyDocument = HydratedDocument<Company>;
export const CompanySchema = SchemaFactory.createForClass(Company);
CompanySchema.index({ slug: 1 }, { unique: true });
CompanySchema.index({ verificationStatus: 1, createdAt: -1 });
CompanySchema.index({ industryId: 1 });

@Schema({ collection: 'company_memberships', timestamps: true })
export class CompanyMembership {
  @Prop({ type: Types.ObjectId, ref: 'Company', required: true })
  companyId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId: Types.ObjectId;

  @Prop({
  type: String,
  required: true,
  enum: Object.values(CompanyRole),
})
role: CompanyRole;

  @Prop({
  type: String,
  required: true,
  enum: Object.values(MembershipStatus),
  default: MembershipStatus.ACTIVE,
})
status: MembershipStatus;

  @Prop({ type: [String], default: [] })
  permissions: string[];

  @Prop({ type: [Types.ObjectId], ref: 'Job', default: [] })
  assignedJobIds: Types.ObjectId[];
}

export type CompanyMembershipDocument = HydratedDocument<CompanyMembership>;
export const CompanyMembershipSchema =
  SchemaFactory.createForClass(CompanyMembership);
CompanyMembershipSchema.index({ companyId: 1, userId: 1 }, { unique: true });
CompanyMembershipSchema.index({ userId: 1, status: 1 });

@Schema({ collection: 'company_invitations', timestamps: true })
export class CompanyInvitation {
  @Prop({ type: Types.ObjectId, ref: 'Company', required: true })
  companyId: Types.ObjectId;

  @Prop({ required: true, trim: true, lowercase: true })
  email: string;

  @Prop({
  type: String,
  required: true,
  enum: Object.values(CompanyRole),
})
role: CompanyRole;

  @Prop({ type: [Types.ObjectId], ref: 'Job', default: [] })
  assignedJobIds: Types.ObjectId[];

  @Prop({ required: true })
  tokenHash: string;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  invitedBy: Types.ObjectId;

  @Prop({ required: true })
  expiresAt: Date;

  @Prop({ type: Date, default: null })
  acceptedAt?: Date | null;

  @Prop({ type: Date, default: null })
  revokedAt?: Date | null;
}

export type CompanyInvitationDocument = HydratedDocument<CompanyInvitation>;
export const CompanyInvitationSchema =
  SchemaFactory.createForClass(CompanyInvitation);
CompanyInvitationSchema.index({ tokenHash: 1 }, { unique: true });
CompanyInvitationSchema.index({ companyId: 1, email: 1, acceptedAt: 1 });
