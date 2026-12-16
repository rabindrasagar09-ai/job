import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import {
  JobReportDecision,
  JobReportReason,
  JobReportStatus,
  LegalDocType,
  NotificationChannel,
  NotificationStatus,
  OutboxStatus,
} from '@job-portal/shared';

@Schema({ collection: 'notifications', timestamps: true })
export class Notification {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  recipientId: Types.ObjectId;

  @Prop({ required: true, enum: NotificationChannel })
  channel: NotificationChannel;

  @Prop({ required: true })
  templateKey: string;

  @Prop({ required: true })
  title: string;

  @Prop({ required: true })
  message: string;

  @Prop({ type: String, default: null })
  linkUrl?: string | null;

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  payload: Record<string, unknown>;

  @Prop({
    required: true,
    enum: NotificationStatus,
    default: NotificationStatus.SENT,
  })
  status: NotificationStatus;

  @Prop({ type: Date, default: null })
  sentAt?: Date | null;

  @Prop({ type: Date, default: null })
  readAt?: Date | null;
}

export type NotificationDocument = HydratedDocument<Notification>;
export const NotificationSchema = SchemaFactory.createForClass(Notification);
NotificationSchema.index({ recipientId: 1, createdAt: -1, readAt: 1 });

@Schema({ collection: 'notification_preferences', timestamps: true })
export class NotificationPreference {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId: Types.ObjectId;

  @Prop({
    type: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: true },
      sms: { type: Boolean, default: false },
    },
    default: { inApp: true, email: true, sms: false },
  })
  channelPreferences: {
    inApp: boolean;
    email: boolean;
    sms: boolean;
  };

  @Prop({
    type: {
      jobAlertsEnabled: { type: Boolean, default: true },
      marketingOptIn: { type: Boolean, default: false },
      applicationUpdatesEmail: { type: Boolean, default: true },
      interviewRemindersSms: { type: Boolean, default: false },
    },
    default: {
      jobAlertsEnabled: true,
      marketingOptIn: false,
      applicationUpdatesEmail: true,
      interviewRemindersSms: false,
    },
  })
  digestSettings: {
    jobAlertsEnabled: boolean;
    marketingOptIn: boolean;
    applicationUpdatesEmail: boolean;
    interviewRemindersSms: boolean;
  };
}

export type NotificationPreferenceDocument =
  HydratedDocument<NotificationPreference>;
export const NotificationPreferenceSchema = SchemaFactory.createForClass(
  NotificationPreference,
);
NotificationPreferenceSchema.index({ userId: 1 }, { unique: true });

@Schema({ collection: 'notification_templates', timestamps: true })
export class NotificationTemplate {
  @Prop({ required: true, trim: true })
  key: string;

  @Prop({ required: true, enum: NotificationChannel })
  channel: NotificationChannel;

  @Prop({ required: true })
  subjectTemplate: string;

  @Prop({ required: true })
  bodyTemplate: string;

  @Prop({ required: true, default: 1 })
  version: number;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  updatedBy?: Types.ObjectId | null;

  @Prop({ default: true })
  active: boolean;
}

export type NotificationTemplateDocument =
  HydratedDocument<NotificationTemplate>;
export const NotificationTemplateSchema =
  SchemaFactory.createForClass(NotificationTemplate);
NotificationTemplateSchema.index(
  { key: 1, channel: 1, version: -1 },
  { unique: true },
);

@Schema({ collection: 'job_reports', timestamps: true })
export class JobReport {
  @Prop({ type: Types.ObjectId, ref: 'Job', required: true })
  jobId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Company', required: true })
  companyId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  reporterId?: Types.ObjectId | null;

  @Prop({ required: true, enum: JobReportReason })
  reason: JobReportReason;

  @Prop({ required: true, trim: true, maxlength: 3000 })
  details: string;

  @Prop({ type: [String], default: [] })
  evidenceUrls: string[];

  @Prop({
    required: true,
    enum: JobReportStatus,
    default: JobReportStatus.OPEN,
  })
  status: JobReportStatus;

  @Prop({ type: String, enum: JobReportDecision, default: null })
  decision?: JobReportDecision | null;

  @Prop({ type: String, default: null })
  decisionReason?: string | null;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  reviewedBy?: Types.ObjectId | null;

  @Prop({ type: Date, default: null })
  reviewedAt?: Date | null;
}

export type JobReportDocument = HydratedDocument<JobReport>;
export const JobReportSchema = SchemaFactory.createForClass(JobReport);
JobReportSchema.index({ status: 1, createdAt: -1 });
JobReportSchema.index({ jobId: 1 });

@Schema({ collection: 'audit_logs', timestamps: { createdAt: true, updatedAt: false } })
export class AuditLog {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  actorId: Types.ObjectId;

  @Prop({ type: String, default: null })
  actorEmail?: string | null;

  @Prop({ type: Types.ObjectId, ref: 'Company', default: null })
  companyId?: Types.ObjectId | null;

  @Prop({ required: true })
  action: string;

  @Prop({ required: true })
  resource: string;

  @Prop({ type: String, default: null })
  resourceId?: string | null;

  @Prop({ type: MongooseSchema.Types.Mixed, default: null })
  oldState?: unknown;

  @Prop({ type: MongooseSchema.Types.Mixed, default: null })
  newState?: unknown;

  @Prop({ type: String, default: null })
  reason?: string | null;

  @Prop({ type: String, default: null })
  requestId?: string | null;

  @Prop({ type: MongooseSchema.Types.Mixed, default: {} })
  metadata: Record<string, unknown>;

  @Prop({ type: Date, default: () => new Date() })
  createdAt: Date;
}

export type AuditLogDocument = HydratedDocument<AuditLog>;
export const AuditLogSchema = SchemaFactory.createForClass(AuditLog);
AuditLogSchema.index({ createdAt: -1 });
AuditLogSchema.index({ companyId: 1, createdAt: -1 });
AuditLogSchema.index({ actorId: 1, createdAt: -1 });
AuditLogSchema.index({ action: 1, resource: 1 });

@Schema({ collection: 'outbox_events', timestamps: true })
export class OutboxEvent {
  @Prop({ required: true })
  eventType: string;

  @Prop({ required: true })
  aggregateType: string;

  @Prop({ required: true })
  aggregateId: string;

  @Prop({ type: MongooseSchema.Types.Mixed, required: true })
  payload: Record<string, unknown>;

  @Prop({
    required: true,
    enum: OutboxStatus,
    default: OutboxStatus.PENDING,
  })
  status: OutboxStatus;

  @Prop({ default: 0 })
  attempts: number;

  @Prop({ default: 5 })
  maxAttempts: number;

  @Prop({ required: true, default: () => new Date() })
  nextAttemptAt: Date;

  @Prop({ type: Date, default: null })
  leaseExpiresAt?: Date | null;

  @Prop({ type: String, default: null })
  lastError?: string | null;

  @Prop({ type: String, default: null })
  providerMessageId?: string | null;

  @Prop({ required: true })
  idempotencyKey: string;
}

export type OutboxEventDocument = HydratedDocument<OutboxEvent>;
export const OutboxEventSchema = SchemaFactory.createForClass(OutboxEvent);
OutboxEventSchema.index({ status: 1, nextAttemptAt: 1 });
OutboxEventSchema.index({ idempotencyKey: 1 }, { unique: true });

@Schema({ collection: 'legal_documents', timestamps: true })
export class LegalDocument {
  @Prop({ required: true, enum: LegalDocType })
  type: LegalDocType;

  @Prop({ required: true })
  title: string;

  @Prop({ required: true })
  contentMarkdown: string;

  @Prop({ required: true, default: 1 })
  version: number;

  @Prop({
    required: true,
    default:
      'Placeholder legal text. Content must be reviewed by qualified counsel before launch.',
  })
  disclaimerNote: string;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  editedBy?: Types.ObjectId | null;
}

export type LegalDocumentModel = HydratedDocument<LegalDocument>;
export const LegalDocumentSchema = SchemaFactory.createForClass(LegalDocument);
LegalDocumentSchema.index({ type: 1, version: -1 }, { unique: true });

@Schema({ collection: 'platform_settings', timestamps: true })
export class PlatformSetting {
  @Prop({ required: true, trim: true })
  key: string;

  @Prop({ required: true, trim: true })
  label: string;

  @Prop({ required: true, trim: true })
  category: string;

  @Prop({ type: MongooseSchema.Types.Mixed })
  currentValue: unknown;

  @Prop({ default: false })
  ownerSignedOff: boolean;

  @Prop({ type: String, default: '' })
  notes: string;

  @Prop({ type: Types.ObjectId, ref: 'User', default: null })
  updatedBy?: Types.ObjectId | null;
}

export type PlatformSettingDocument = HydratedDocument<PlatformSetting>;
export const PlatformSettingSchema =
  SchemaFactory.createForClass(PlatformSetting);
PlatformSettingSchema.index({ key: 1 }, { unique: true });
