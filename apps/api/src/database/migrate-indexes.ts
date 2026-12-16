import * as dotenv from 'dotenv';
import * as path from 'node:path';
import mongoose from 'mongoose';

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();
import { UserSchema, UserSessionSchema, AuthTokenSchema } from './schemas/user.schema';
import { CompanySchema, CompanyMembershipSchema, CompanyInvitationSchema } from './schemas/company.schema';
import {
  CandidateProfileSchema,
  CandidateEducationSchema,
  CandidateExperienceSchema,
  CandidateSkillSchema,
  ResumeSchema,
} from './schemas/candidate.schema';
import { JobSchema, JobQuestionSchema, JobStatusHistorySchema } from './schemas/job.schema';
import {
  ApplicationSchema,
  ApplicationNoteSchema,
  InterviewSchema,
  SavedJobSchema,
  JobAlertSchema,
} from './schemas/application.schema';
import { CategorySchema, IndustrySchema, SkillSchema } from './schemas/taxonomy.schema';
import {
  PlanSchema,
  CouponSchema,
  SubscriptionSchema,
  PaymentSchema,
  PaymentWebhookEventSchema,
  InvoiceSchema,
} from './schemas/billing.schema';
import {
  NotificationSchema,
  NotificationPreferenceSchema,
  NotificationTemplateSchema,
  JobReportSchema,
  AuditLogSchema,
  OutboxEventSchema,
  LegalDocumentSchema,
  PlatformSettingSchema,
} from './schemas/platform.schema';

async function migrateIndexes() {
  const uri =
    process.env.MONGODB_URI ||
    'mongodb://localhost:27017/job_portal?replicaSet=rs0';
  await mongoose.connect(uri);

  const models = [
    mongoose.model('User', UserSchema),
    mongoose.model('UserSession', UserSessionSchema),
    mongoose.model('AuthToken', AuthTokenSchema),
    mongoose.model('Company', CompanySchema),
    mongoose.model('CompanyMembership', CompanyMembershipSchema),
    mongoose.model('CompanyInvitation', CompanyInvitationSchema),
    mongoose.model('CandidateProfile', CandidateProfileSchema),
    mongoose.model('CandidateEducation', CandidateEducationSchema),
    mongoose.model('CandidateExperience', CandidateExperienceSchema),
    mongoose.model('CandidateSkill', CandidateSkillSchema),
    mongoose.model('Resume', ResumeSchema),
    mongoose.model('Job', JobSchema),
    mongoose.model('JobQuestion', JobQuestionSchema),
    mongoose.model('JobStatusHistory', JobStatusHistorySchema),
    mongoose.model('Application', ApplicationSchema),
    mongoose.model('ApplicationNote', ApplicationNoteSchema),
    mongoose.model('Interview', InterviewSchema),
    mongoose.model('SavedJob', SavedJobSchema),
    mongoose.model('JobAlert', JobAlertSchema),
    mongoose.model('Category', CategorySchema),
    mongoose.model('Industry', IndustrySchema),
    mongoose.model('Skill', SkillSchema),
    mongoose.model('Plan', PlanSchema),
    mongoose.model('Coupon', CouponSchema),
    mongoose.model('Subscription', SubscriptionSchema),
    mongoose.model('Payment', PaymentSchema),
    mongoose.model('PaymentWebhookEvent', PaymentWebhookEventSchema),
    mongoose.model('Invoice', InvoiceSchema),
    mongoose.model('Notification', NotificationSchema),
    mongoose.model('NotificationPreference', NotificationPreferenceSchema),
    mongoose.model('NotificationTemplate', NotificationTemplateSchema),
    mongoose.model('JobReport', JobReportSchema),
    mongoose.model('AuditLog', AuditLogSchema),
    mongoose.model('OutboxEvent', OutboxEventSchema),
    mongoose.model('LegalDocument', LegalDocumentSchema),
    mongoose.model('PlatformSetting', PlatformSettingSchema),
  ];

  for (const model of models) {
    await model.syncIndexes();
    console.log(`Synced indexes for ${model.modelName}`);
  }

  await mongoose.disconnect();
}

void migrateIndexes().catch((err) => {
  console.error('Index migration failed:', err);
  process.exit(1);
});
