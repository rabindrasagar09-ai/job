import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Schema as MongooseSchema, Types } from 'mongoose';
import {
  AlertFrequency,
  ApplicationStatus,
  InterviewMode,
  InterviewStatus,
  WorkMode,
} from '@job-portal/shared';

@Schema({ _id: false })
export class ApplicationAnswer {
  @Prop({ type: Types.ObjectId, required: true })
  questionId: Types.ObjectId;

  @Prop({ required: true })
  prompt: string;

  @Prop({ type: MongooseSchema.Types.Mixed, required: true })
  value: string | string[] | boolean | number;
}

@Schema({ _id: false })
export class ApplicationStatusHistoryItem {
  @Prop({ type: String, enum: ApplicationStatus, default: null })
  from?: ApplicationStatus | null;

  @Prop({ required: true, enum: ApplicationStatus })
  to: ApplicationStatus;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  actorId: Types.ObjectId;

  @Prop({ type: String, default: null })
  reason?: string | null;

  @Prop({ required: true, default: () => new Date() })
  changedAt: Date;
}

@Schema({ collection: 'applications', timestamps: true })
export class Application {
  @Prop({ type: Types.ObjectId, ref: 'Job', required: true })
  jobId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Company', required: true })
  companyId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  candidateId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Resume', required: true })
  resumeId: Types.ObjectId;

  @Prop({
    required: true,
    enum: ApplicationStatus,
    default: ApplicationStatus.APPLIED,
  })
  status: ApplicationStatus;

  @Prop({ type: [ApplicationAnswer], default: [] })
  answers: ApplicationAnswer[];

  @Prop({ type: [ApplicationStatusHistoryItem], default: [] })
  statusHistory: ApplicationStatusHistoryItem[];

  @Prop({ type: String, default: 'job_detail' })
  source: string;

  @Prop({ required: true, default: () => new Date() })
  submittedAt: Date;
}

export type ApplicationDocument = HydratedDocument<Application>;
export const ApplicationSchema = SchemaFactory.createForClass(Application);
ApplicationSchema.index({ jobId: 1, candidateId: 1 }, { unique: true });
ApplicationSchema.index({ companyId: 1, status: 1, submittedAt: -1 });
ApplicationSchema.index({ candidateId: 1, submittedAt: -1 });

@Schema({ collection: 'application_notes', timestamps: true })
export class ApplicationNote {
  @Prop({ type: Types.ObjectId, ref: 'Application', required: true })
  applicationId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Company', required: true })
  companyId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  authorId: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 4000 })
  body: string;
}

export type ApplicationNoteDocument = HydratedDocument<ApplicationNote>;
export const ApplicationNoteSchema =
  SchemaFactory.createForClass(ApplicationNote);
ApplicationNoteSchema.index({ applicationId: 1, companyId: 1, createdAt: -1 });

@Schema({ collection: 'interviews', timestamps: true })
export class Interview {
  @Prop({ type: Types.ObjectId, ref: 'Application', required: true })
  applicationId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Job', required: true })
  jobId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Company', required: true })
  companyId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  candidateId: Types.ObjectId;

  @Prop({ type: [String], default: [] })
  interviewerNames: string[];

  @Prop({ type: [Types.ObjectId], ref: 'User', default: [] })
  interviewerUserIds: Types.ObjectId[];

  @Prop({ required: true })
  startAt: Date;

  @Prop({ required: true, default: 'Asia/Kolkata' })
  timezone: string;

  @Prop({ required: true, min: 10, max: 480 })
  durationMinutes: number;

  @Prop({ required: true, enum: InterviewMode })
  mode: InterviewMode;

  @Prop({ required: true, trim: true, maxlength: 500 })
  meetingUrlOrLocation: string;

  @Prop({
    required: true,
    enum: InterviewStatus,
    default: InterviewStatus.SCHEDULED,
  })
  status: InterviewStatus;

  @Prop({ type: String, maxlength: 2000, default: null })
  notes?: string | null;

  @Prop({ type: String, default: null })
  cancelReason?: string | null;

  @Prop({ type: [String], default: [] })
  reminderJobIds: string[];
}

export type InterviewDocument = HydratedDocument<Interview>;
export const InterviewSchema = SchemaFactory.createForClass(Interview);
InterviewSchema.index({ companyId: 1, startAt: 1 });
InterviewSchema.index({ applicationId: 1, companyId: 1 });
InterviewSchema.index({ candidateId: 1, startAt: 1 });

@Schema({ collection: 'saved_jobs', timestamps: true })
export class SavedJob {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  candidateId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Job', required: true })
  jobId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Company', required: true })
  companyId: Types.ObjectId;

  @Prop({ required: true, default: () => new Date() })
  savedAt: Date;
}

export type SavedJobDocument = HydratedDocument<SavedJob>;
export const SavedJobSchema = SchemaFactory.createForClass(SavedJob);
SavedJobSchema.index({ candidateId: 1, jobId: 1 }, { unique: true });

@Schema({ collection: 'job_alerts', timestamps: true })
export class JobAlert {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  candidateId: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 120 })
  name: string;

  @Prop({ type: String, trim: true, default: null })
  keyword?: string | null;

  @Prop({ type: String, trim: true, default: null })
  location?: string | null;

  @Prop({ type: String, enum: WorkMode, default: null })
  workMode?: WorkMode | null;

  @Prop({
    required: true,
    enum: AlertFrequency,
    default: AlertFrequency.DAILY,
  })
  frequency: AlertFrequency;

  @Prop({ default: true })
  active: boolean;

  @Prop({ required: true })
  unsubscribeTokenHash: string;

  @Prop({ type: Date, default: null })
  lastSentAt?: Date | null;
}

export type JobAlertDocument = HydratedDocument<JobAlert>;
export const JobAlertSchema = SchemaFactory.createForClass(JobAlert);
JobAlertSchema.index({ candidateId: 1, active: 1 });
JobAlertSchema.index({ unsubscribeTokenHash: 1 });
