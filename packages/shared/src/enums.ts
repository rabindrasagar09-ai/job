export enum PlatformRole {
  PLATFORM_ADMIN = 'platform_admin',
  EMPLOYER = 'employer',
  CANDIDATE = 'candidate',
}

export enum AccountStatus {
  PENDING_VERIFICATION = 'pending_verification',
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  DEACTIVATED = 'deactivated',
  DELETION_REQUESTED = 'deletion_requested',
}

export enum CompanyRole {
  OWNER = 'owner',
  COMPANY_ADMIN = 'company_admin',
  RECRUITER = 'recruiter',
  VIEWER = 'viewer',
}

export enum MembershipStatus {
  ACTIVE = 'active',
  SUSPENDED = 'suspended',
  REMOVED = 'removed',
}

export enum CompanyVerificationStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
  INFO_REQUESTED = 'info_requested',
}

export enum CompanySize {
  SIZE_1_10 = '1-10',
  SIZE_11_50 = '11-50',
  SIZE_51_200 = '51-200',
  SIZE_201_500 = '201-500',
  SIZE_501_1000 = '501-1000',
  SIZE_1000_PLUS = '1000+',
}

export enum JobStatus {
  DRAFT = 'draft',
  PENDING = 'pending',
  PUBLISHED = 'published',
  REJECTED = 'rejected',
  PAUSED = 'paused',
  CLOSED = 'closed',
  EXPIRED = 'expired',
  ARCHIVED = 'archived',
}

export enum EmploymentType {
  FULL_TIME = 'full_time',
  PART_TIME = 'part_time',
  CONTRACT = 'contract',
  INTERNSHIP = 'internship',
  TEMPORARY = 'temporary',
  FREELANCE = 'freelance',
}

export enum WorkMode {
  OFFICE = 'office',
  HYBRID = 'hybrid',
  REMOTE = 'remote',
}

export enum PayPeriod {
  YEARLY = 'yearly',
  MONTHLY = 'monthly',
  WEEKLY = 'weekly',
  HOURLY = 'hourly',
}

export enum ResumeScanStatus {
  QUARANTINED = 'quarantined',
  SCANNING = 'scanning',
  CLEAN = 'clean',
  REJECTED = 'rejected',
}

export enum ApplicationStatus {
  APPLIED = 'applied',
  UNDER_REVIEW = 'under_review',
  SHORTLISTED = 'shortlisted',
  INTERVIEW = 'interview',
  OFFERED = 'offered',
  HIRED = 'hired',
  REJECTED = 'rejected',
  WITHDRAWN = 'withdrawn',
}

export enum InterviewStatus {
  SCHEDULED = 'scheduled',
  RESCHEDULED = 'rescheduled',
  COMPLETED = 'completed',
  CANCELLED = 'cancelled',
}

export enum InterviewMode {
  VIDEO = 'video',
  PHONE = 'phone',
  IN_PERSON = 'in_person',
}

export enum JobQuestionType {
  TEXT = 'text',
  TEXTAREA = 'textarea',
  SELECT = 'select',
  MULTI_SELECT = 'multi_select',
  BOOLEAN = 'boolean',
  NUMBER = 'number',
}

export enum AlertFrequency {
  INSTANT = 'instant',
  DAILY = 'daily',
  WEEKLY = 'weekly',
}

export enum NotificationChannel {
  IN_APP = 'in_app',
  EMAIL = 'email',
  SMS = 'sms',
}

export enum NotificationStatus {
  PENDING = 'pending',
  SENT = 'sent',
  FAILED = 'failed',
  READ = 'read',
}

export enum JobReportReason {
  SCAM = 'scam',
  IMPERSONATION = 'impersonation',
  MISLEADING_SALARY = 'misleading_salary',
  PROHIBITED_CONTENT = 'prohibited_content',
  CANDIDATE_FEE = 'candidate_fee',
  DISCRIMINATORY = 'discriminatory',
  OTHER = 'other',
}

export enum JobReportStatus {
  OPEN = 'open',
  UNDER_REVIEW = 'under_review',
  RESOLVED = 'resolved',
  ESCALATED = 'escalated',
}

export enum JobReportDecision {
  RETAIN = 'retain',
  HIDE = 'hide',
  REQUEST_CHANGES = 'request_changes',
  ESCALATE = 'escalate',
}

export enum PaymentStatus {
  CREATED = 'created',
  PENDING = 'pending',
  SUCCEEDED = 'succeeded',
  FAILED = 'failed',
  REFUNDED = 'refunded',
  PARTIALLY_REFUNDED = 'partially_refunded',
  DISPUTED = 'disputed',
}

export enum SubscriptionStatus {
  ACTIVE = 'active',
  EXPIRED = 'expired',
  CANCELLED = 'cancelled',
  PAST_DUE = 'past_due',
}

export enum BillingInterval {
  DAYS_15 = '15_days',
  MONTHLY = 'monthly',
  QUARTERLY = 'quarterly',
  YEARLY = 'yearly',
  CONTRACT = 'contract',
}

export enum OutboxStatus {
  PENDING = 'pending',
  PROCESSING = 'processing',
  SENT = 'sent',
  DEAD_LETTER = 'dead_letter',
}

export enum SkillProficiency {
  BEGINNER = 'beginner',
  INTERMEDIATE = 'intermediate',
  ADVANCED = 'advanced',
  EXPERT = 'expert',
}

export enum LegalDocType {
  PRIVACY = 'privacy',
  TERMS = 'terms',
  COOKIES = 'cookies',
  EMPLOYER_AGREEMENT = 'employer_agreement',
  CANDIDATE_AGREEMENT = 'candidate_agreement',
}
