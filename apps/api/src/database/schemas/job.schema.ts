import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import {
  EmploymentType,
  JobQuestionType,
  JobStatus,
  PayPeriod,
  WorkMode,
} from '@job-portal/shared';

@Schema({ _id: false })
export class JobLocation {
  @Prop({ type: String, trim: true })
  city?: string;

  @Prop({ type: String, trim: true })
  state?: string;

  @Prop({ type: String, trim: true })
  country?: string;

  @Prop({ type: String, trim: true })
  eligibleRegion?: string;
}

@Schema({ _id: false })
export class JobSalary {
  @Prop({ type: Number, min: 0 })
  minMinor?: number;

  @Prop({ type: Number, min: 0 })
  maxMinor?: number;

  @Prop({ type: String, default: 'INR' })
  currency?: string;

  @Prop({ type: String, enum: PayPeriod, default: PayPeriod.YEARLY })
  payPeriod?: PayPeriod;

  @Prop({ type: Boolean, default: false })
  negotiable?: boolean;
}

@Schema({ _id: false })
export class JobWorkingConditions {
  @Prop({ type: String })
  shifts?: string;

  @Prop({ type: Number, min: 1, max: 168 })
  hoursPerWeek?: number;

  @Prop({ type: String })
  timezone?: string;

  @Prop({ type: String })
  probationPeriod?: string;

  @Prop({ type: String })
  joiningDate?: string;

  @Prop({ type: String })
  travelRequirement?: string;
}

@Schema({ collection: 'jobs', timestamps: true })
export class Job {
  @Prop({ type: Types.ObjectId, ref: 'Company', required: true })
  companyId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  createdBy: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 200 })
  title: string;

  @Prop({ required: true, trim: true, lowercase: true })
  slug: string;

  @Prop({ type: Types.ObjectId, ref: 'Category', required: true })
  categoryId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Industry', default: null })
  industryId?: Types.ObjectId | null;

  @Prop({ type: String, trim: true, default: null })
  department?: string | null;

  @Prop({ type: String, default: '' })
  descriptionHtml: string;

  @Prop({ type: String, default: '' })
  descriptionPlain: string;

  @Prop({ type: String, default: null })
  responsibilitiesHtml?: string | null;

  @Prop({ type: String, default: null })
  requirementsHtml?: string | null;

  @Prop({ type: Number, default: 1, min: 1, max: 5000 })
  vacancies: number;

  @Prop({ required: true, enum: EmploymentType })
  employmentType: EmploymentType;

  @Prop({ required: true, enum: WorkMode })
  workMode: WorkMode;

  @Prop({ type: JobLocation, default: {} })
  location: JobLocation;

  @Prop({ type: JobSalary, default: {} })
  salary: JobSalary;

  @Prop({ default: true })
  isSalaryHidden: boolean;

  @Prop({ type: Number, default: 0, min: 0, max: 600 })
  experienceMinMonths: number;

  @Prop({ type: Number, default: 0, min: 0, max: 600 })
  experienceMaxMonths: number;

  @Prop({ type: String, default: null })
  educationRequirement?: string | null;

  @Prop({ type: [String], default: [] })
  requiredSkills: string[];

  @Prop({ type: [String], default: [] })
  preferredSkills: string[];

  @Prop({ type: String, default: null })
  benefitsHtml?: string | null;

  @Prop({ type: JobWorkingConditions, default: {} })
  workingConditions: JobWorkingConditions;

  @Prop({ type: Date, default: null })
  deadline?: Date | null;

  @Prop({ type: String, default: 'Asia/Kolkata' })
  deadlineTimezone?: string | null;

  @Prop({
    type: {
      requireResume: { type: Boolean, default: true },
      requirePortfolio: { type: Boolean, default: false },
      requireCertificates: { type: Boolean, default: false },
      externalApplyUrl: { type: String, default: null },
    },
    default: {
      requireResume: true,
      requirePortfolio: false,
      requireCertificates: false,
    },
  })
  applicationSettings: {
    requireResume: boolean;
    requirePortfolio: boolean;
    requireCertificates: boolean;
    externalApplyUrl?: string | null;
  };

  @Prop({ required: true, enum: JobStatus, default: JobStatus.DRAFT })
  status: JobStatus;

  @Prop({ default: true })
  publicVisibility: boolean;

  @Prop({ type: Date, default: null })
  publishedAt?: Date | null;

  @Prop({ type: Date, default: null })
  expiresAt?: Date | null;

  @Prop({ type: String, default: null })
  moderationReason?: string | null;

  @Prop({ type: Number, default: 0 })
  viewsCount: number;

  @Prop({ type: Number, default: 0 })
  wizardStepCompleted: number;
}

export type JobDocument = HydratedDocument<Job>;
export const JobSchema = SchemaFactory.createForClass(Job);

JobSchema.index({ slug: 1 }, { unique: true });
JobSchema.index({ status: 1, publishedAt: -1, expiresAt: 1 });
JobSchema.index({ companyId: 1, status: 1, createdAt: -1 });
JobSchema.index({ categoryId: 1, status: 1 });
JobSchema.index({
  title: 'text',
  descriptionPlain: 'text',
  requiredSkills: 'text',
  preferredSkills: 'text',
});

@Schema({ collection: 'job_questions', timestamps: true })
export class JobQuestion {
  @Prop({ type: Types.ObjectId, ref: 'Job', required: true })
  jobId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Company', required: true })
  companyId: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 500 })
  prompt: string;

  @Prop({ required: true, enum: JobQuestionType })
  type: JobQuestionType;

  @Prop({ type: [String], default: [] })
  options: string[];

  @Prop({ default: false })
  required: boolean;

  @Prop({ default: 0 })
  sortOrder: number;
}

export type JobQuestionDocument = HydratedDocument<JobQuestion>;
export const JobQuestionSchema = SchemaFactory.createForClass(JobQuestion);
JobQuestionSchema.index({ jobId: 1, companyId: 1, sortOrder: 1 });

@Schema({ collection: 'job_status_history', timestamps: true })
export class JobStatusHistory {
  @Prop({ type: Types.ObjectId, ref: 'Job', required: true })
  jobId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Company', required: true })
  companyId: Types.ObjectId;

  @Prop({ type: String, enum: JobStatus, default: null })
  fromStatus?: JobStatus | null;

  @Prop({ required: true, enum: JobStatus })
  toStatus: JobStatus;

  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  actorId: Types.ObjectId;

  @Prop({ type: String, default: null })
  reason?: string | null;
}

export type JobStatusHistoryDocument = HydratedDocument<JobStatusHistory>;
export const JobStatusHistorySchema =
  SchemaFactory.createForClass(JobStatusHistory);
JobStatusHistorySchema.index({ jobId: 1, createdAt: -1 });
