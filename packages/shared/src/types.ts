import {
  AccountStatus,
  AlertFrequency,
  ApplicationStatus,
  BillingInterval,
  CompanyRole,
  CompanySize,
  CompanyVerificationStatus,
  EmploymentType,
  InterviewMode,
  InterviewStatus,
  JobQuestionType,
  JobReportDecision,
  JobReportReason,
  JobReportStatus,
  JobStatus,
  LegalDocType,
  MembershipStatus,
  NotificationChannel,
  NotificationStatus,
  PayPeriod,
  PaymentStatus,
  PlatformRole,
  ResumeScanStatus,
  SkillProficiency,
  SubscriptionStatus,
  WorkMode,
} from './enums';

export interface AuthUserDto {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  platformRole: PlatformRole;
  status: AccountStatus;
  createdAt: string;
}

export interface CompanyMembershipSummaryDto {
  id: string;
  companyId: string;
  companyName: string;
  companySlug: string;
  verificationStatus: CompanyVerificationStatus;
  role: CompanyRole;
  status: MembershipStatus;
  permissions: string[];
  assignedJobIds: string[];
}

export interface AuthContextDto {
  user: AuthUserDto;
  memberships: CompanyMembershipSummaryDto[];
  activeCompanyId: string | null;
}

export interface PublicCompanyDto {
  id: string;
  name: string;
  slug: string;
  industryId?: string | null;
  industryName?: string | null;
  size?: CompanySize | null;
  website?: string | null;
  location?: {
    city?: string;
    state?: string;
    country?: string;
  } | null;
  about?: string | null;
  logoSignedUrl?: string | null;
  bannerSignedUrl?: string | null;
  verificationStatus: CompanyVerificationStatus;
  isVerified: boolean;
  openJobsCount?: number;
}

export interface EmployerCompanyDto extends PublicCompanyDto {
  officialEmail: string;
  phone?: string | null;
  registrationNumber?: string | null;
  gstinOrCin?: string | null;
  address?: {
    line1?: string;
    city?: string;
    state?: string;
    postalCode?: string;
    country?: string;
  } | null;
  verificationNotes?: string | null;
  verificationDocuments: Array<{
    id: string;
    label: string;
    filename: string;
    mime: string;
    size: number;
    uploadedAt: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface PublicJobCardDto {
  id: string;
  slug: string;
  title: string;
  company: {
    id: string;
    name: string;
    slug: string;
    logoSignedUrl?: string | null;
    isVerified: boolean;
  };
  categoryId: string;
  categoryName?: string | null;
  industryId?: string | null;
  industryName?: string | null;
  location: {
    city?: string;
    state?: string;
    country?: string;
    eligibleRegion?: string;
  };
  workMode: WorkMode;
  employmentType: EmploymentType;
  experienceMinMonths: number;
  experienceMaxMonths: number;
  salary?: {
    minMinor: number;
    maxMinor: number;
    currency: string;
    payPeriod: PayPeriod;
    negotiable?: boolean;
  } | null; // Null when hidden by employer!
  isSalaryDisclosed: boolean;
  skills: string[];
  publishedAt: string;
  expiresAt?: string | null;
  isSaved?: boolean;
}

export interface PublicJobDetailDto extends PublicJobCardDto {
  department?: string | null;
  description: string;
  descriptionPlain?: string;
  responsibilities?: string | null;
  requirements?: string | null;
  requiredSkills: string[];
  preferredSkills: string[];
  educationRequirement?: string | null;
  benefits?: string | null;
  workingConditions?: {
    shifts?: string;
    hoursPerWeek?: number;
    timezone?: string;
    probationPeriod?: string;
    joiningDate?: string;
    travelRequirement?: string;
  } | null;
  vacancies: number;
  status: JobStatus;
  deadline?: string | null;
  deadlineTimezone?: string | null;
  applicationSettings: {
    requireResume: boolean;
    requirePortfolio: boolean;
    requireCertificates: boolean;
    externalApplyUrl?: string | null;
  };
  questions: Array<{
    id: string;
    prompt: string;
    type: JobQuestionType;
    options?: string[];
    required: boolean;
  }>;
  hasApplied?: boolean;
  myApplicationId?: string | null;
  myApplicationStatus?: ApplicationStatus | null;
  isAcceptingApplications: boolean;
}

export interface JobStatusHistoryDto {
  id: string;
  fromStatus?: JobStatus | null;
  toStatus: JobStatus;
  actorId: string;
  reason?: string | null;
  createdAt: string;
}

export interface EmployerJobDto extends PublicJobDetailDto {
  companyId: string;
  createdBy: string;
  isSalaryHidden: boolean;
  wizardStepCompleted: number;
  applicantCount?: number;
  viewsCount?: number;
  moderationReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CandidateCompletenessItemDto {
  key: string;
  label: string;
  completed: boolean;
  href: string;
}

export interface CandidateProfileDto {
  id: string;
  userId: string;
  fullName: string;
  email: string;
  emailVerified: boolean;
  phone?: string | null;
  phoneVerified: boolean;
  headline?: string | null;
  summary?: string | null;
  location?: {
    city?: string;
    state?: string;
    country?: string;
  } | null;
  preferredRoles: string[];
  preferredLocations: string[];
  expectedSalaryMinor?: number | null;
  expectedSalaryCurrency?: string | null;
  noticePeriodDays?: number | null;
  isProfilePublic: boolean;
  showContactBeforeApply: boolean;
  completenessScore: number;
  completenessChecklist?: CandidateCompletenessItemDto[];
}

export interface ResumeDto {
  id: string;
  filename: string;
  mime: string;
  size: number;
  scanStatus: ResumeScanStatus;
  isDefault: boolean;
  createdAt: string;
}

export interface CandidateEducationDto {
  id: string;
  institution: string;
  qualification: string;
  fieldOfStudy?: string | null;
  startDate: string;
  endDate?: string | null;
  isCurrent: boolean;
  grade?: string | null;
}

export interface CandidateExperienceDto {
  id: string;
  employer: string;
  designation: string;
  location?: string | null;
  startDate: string;
  endDate?: string | null;
  isCurrent: boolean;
  summary?: string | null;
}

export interface CandidateSkillDto {
  id: string;
  skillId: string;
  skillName: string;
  proficiency: SkillProficiency;
  years?: number | null;
}

export interface CandidateApplicationDto {
  id: string;
  jobId: string;
  jobSlug: string;
  jobTitle: string;
  companyName: string;
  companySlug: string;
  status: ApplicationStatus;
  resumeId: string;
  resumeFilename?: string | null;
  submittedAt: string;
  statusHistory: Array<{
    from?: ApplicationStatus | null;
    to: ApplicationStatus;
    changedAt: string;
  }>;
  interviews: InterviewDto[];
}

export interface EmployerApplicationDto {
  id: string;
  jobId: string;
  jobTitle: string;
  companyId: string;
  candidateId: string;
  candidateName: string;
  candidateHeadline?: string | null;
  candidateEmail?: string | null;
  candidatePhone?: string | null;
  resumeId: string;
  resumeFilename?: string | null;
  resumeScanStatus: ResumeScanStatus;
  status: ApplicationStatus;
  answers: Array<{
    questionId: string;
    prompt: string;
    value: string | string[] | boolean | number;
  }>;
  submittedAt: string;
  statusHistory: Array<{
    from?: ApplicationStatus | null;
    to: ApplicationStatus;
    actorId: string;
    reason?: string | null;
    changedAt: string;
  }>;
}

export interface ApplicationNoteDto {
  id: string;
  applicationId: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export interface InterviewDto {
  id: string;
  applicationId: string;
  jobId: string;
  jobTitle?: string;
  candidateName?: string;
  startAt: string;
  timezone: string;
  durationMinutes: number;
  mode: InterviewMode;
  meetingUrlOrLocation: string;
  interviewerNames: string[];
  status: InterviewStatus;
  notes?: string | null;
  createdAt: string;
}

export interface JobAlertDto {
  id: string;
  name: string;
  keyword?: string | null;
  location?: string | null;
  workMode?: WorkMode | null;
  frequency: AlertFrequency;
  active: boolean;
  lastSentAt?: string | null;
  createdAt: string;
}

export interface NotificationDto {
  id: string;
  channel: NotificationChannel;
  templateKey: string;
  title: string;
  message: string;
  linkUrl?: string | null;
  status: NotificationStatus;
  readAt?: string | null;
  createdAt: string;
}

export interface PlanDto {
  id: string;
  code: string;
  name: string;
  description: string;
  priceMinor: number;
  currency: string;
  interval: BillingInterval;
  limits: {
    activeJobs: number;
    totalJobPosts: number;
    featuredCredits: number;
    teamMembers: number;
  };
  features: string[];
  active: boolean;
  isIllustrativePlaceholder: boolean;
}

export interface SubscriptionDto {
  id: string;
  companyId: string;
  planId: string;
  planCode: string;
  planName: string;
  status: SubscriptionStatus;
  startsAt: string;
  endsAt: string;
  entitlements: {
    activeJobs: number;
    totalJobPosts: number;
    featuredCredits: number;
    teamMembers: number;
  };
  usage: {
    activeJobsCount: number;
    totalJobPostsCount: number;
    membersCount: number;
  };
}

export interface PaymentDto {
  id: string;
  companyId: string;
  subscriptionId?: string | null;
  provider: string;
  providerOrderId?: string | null;
  providerPaymentId?: string | null;
  amountMinor: number;
  currency: string;
  status: PaymentStatus;
  invoiceNumber?: string | null;
  createdAt: string;
}

export interface JobReportDto {
  id: string;
  jobId: string;
  jobTitle?: string;
  companyName?: string;
  reason: JobReportReason;
  details: string;
  evidenceUrls: string[];
  status: JobReportStatus;
  decision?: JobReportDecision | null;
  decisionReason?: string | null;
  createdAt: string;
}

export interface AuditLogDto {
  id: string;
  actorId: string;
  actorEmail?: string | null;
  companyId?: string | null;
  action: string;
  resource: string;
  resourceId?: string | null;
  oldState?: unknown;
  newState?: unknown;
  reason?: string | null;
  requestId?: string | null;
  createdAt: string;
}

export interface TaxonomyItemDto {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  parentId?: string | null;
  active: boolean;
}

export interface LegalDocumentDto {
  id: string;
  type: LegalDocType;
  title: string;
  contentMarkdown: string;
  version: number;
  disclaimerNote: string;
  updatedAt: string;
}
