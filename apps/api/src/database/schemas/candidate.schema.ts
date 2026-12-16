import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { ResumeScanStatus, SkillProficiency } from '@job-portal/shared';

@Schema({ collection: 'candidate_profiles', timestamps: true })
export class CandidateProfile {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  userId: Types.ObjectId;

  @Prop({ type: String, trim: true, maxlength: 200, default: null })
  headline?: string | null;

  @Prop({ type: String, trim: true, maxlength: 4000, default: null })
  summary?: string | null;

  @Prop({
    type: {
      city: { type: String, trim: true },
      state: { type: String, trim: true },
      country: { type: String, trim: true },
    },
    default: {},
  })
  location: {
    city?: string;
    state?: string;
    country?: string;
  };

  @Prop({ type: [String], default: [] })
  preferredRoles: string[];

  @Prop({ type: [String], default: [] })
  preferredLocations: string[];

  @Prop({ type: Number, default: null })
  expectedSalaryMinor?: number | null;

  @Prop({ type: String, default: 'INR' })
  expectedSalaryCurrency?: string | null;

  @Prop({ type: Number, default: null })
  noticePeriodDays?: number | null;

  @Prop({ default: false })
  isProfilePublic: boolean;

  @Prop({ default: false })
  showContactBeforeApply: boolean;
}

export type CandidateProfileDocument = HydratedDocument<CandidateProfile>;
export const CandidateProfileSchema =
  SchemaFactory.createForClass(CandidateProfile);
CandidateProfileSchema.index({ userId: 1 }, { unique: true });

@Schema({ collection: 'candidate_education', timestamps: true })
export class CandidateEducation {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  candidateId: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 200 })
  institution: string;

  @Prop({ required: true, trim: true, maxlength: 160 })
  qualification: string;

  @Prop({ type: String, trim: true, maxlength: 160, default: null })
  fieldOfStudy?: string | null;

  @Prop({ required: true })
  startDate: Date;

  @Prop({ type: Date, default: null })
  endDate?: Date | null;

  @Prop({ default: false })
  isCurrent: boolean;

  @Prop({ type: String, default: null })
  grade?: string | null;
}

export type CandidateEducationDocument = HydratedDocument<CandidateEducation>;
export const CandidateEducationSchema =
  SchemaFactory.createForClass(CandidateEducation);
CandidateEducationSchema.index({ candidateId: 1, startDate: -1 });

@Schema({ collection: 'candidate_experience', timestamps: true })
export class CandidateExperience {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  candidateId: Types.ObjectId;

  @Prop({ required: true, trim: true, maxlength: 160 })
  employer: string;

  @Prop({ required: true, trim: true, maxlength: 160 })
  designation: string;

  @Prop({ type: String, trim: true, default: null })
  location?: string | null;

  @Prop({ required: true })
  startDate: Date;

  @Prop({ type: Date, default: null })
  endDate?: Date | null;

  @Prop({ default: false })
  isCurrent: boolean;

  @Prop({ type: String, maxlength: 2000, default: null })
  summary?: string | null;
}

export type CandidateExperienceDocument = HydratedDocument<CandidateExperience>;
export const CandidateExperienceSchema =
  SchemaFactory.createForClass(CandidateExperience);
CandidateExperienceSchema.index({ candidateId: 1, startDate: -1 });

@Schema({ collection: 'candidate_skills', timestamps: true })
export class CandidateSkill {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  candidateId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Skill', required: true })
  skillId: Types.ObjectId;

  @Prop({ required: true })
  skillName: string;

  @Prop({
    required: true,
    enum: SkillProficiency,
    default: SkillProficiency.INTERMEDIATE,
  })
  proficiency: SkillProficiency;

  @Prop({ type: Number, min: 0, max: 60, default: null })
  years?: number | null;
}

export type CandidateSkillDocument = HydratedDocument<CandidateSkill>;
export const CandidateSkillSchema =
  SchemaFactory.createForClass(CandidateSkill);
CandidateSkillSchema.index({ candidateId: 1, skillId: 1 }, { unique: true });

@Schema({ collection: 'resumes', timestamps: true })
export class Resume {
  @Prop({ type: Types.ObjectId, ref: 'User', required: true })
  candidateId: Types.ObjectId;

  @Prop({ required: true })
  objectKey: string;

  @Prop({ required: true })
  filename: string;

  @Prop({ required: true })
  mime: string;

  @Prop({ required: true })
  size: number;

  @Prop({
    required: true,
    enum: ResumeScanStatus,
    default: ResumeScanStatus.QUARANTINED,
  })
  scanStatus: ResumeScanStatus;

  @Prop({ type: String, default: null })
  scanMessage?: string | null;

  @Prop({ default: false })
  isDefault: boolean;

  @Prop({ default: false })
  legalHold: boolean;

  @Prop({ type: Date, default: null })
  deletedAt?: Date | null;
}

export type ResumeDocument = HydratedDocument<Resume>;
export const ResumeSchema = SchemaFactory.createForClass(Resume);
ResumeSchema.index({ candidateId: 1, deletedAt: 1, createdAt: -1 });
ResumeSchema.index({ candidateId: 1, isDefault: 1 });
