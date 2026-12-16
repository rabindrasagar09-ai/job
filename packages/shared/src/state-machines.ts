import {
  AccountStatus,
  ApplicationStatus,
  CompanyVerificationStatus,
  InterviewStatus,
  JobReportStatus,
  JobStatus,
  PaymentStatus,
} from './enums';

export const JOB_TRANSITIONS: Record<JobStatus, readonly JobStatus[]> = {
  [JobStatus.DRAFT]: [JobStatus.PENDING, JobStatus.PUBLISHED, JobStatus.ARCHIVED],
  [JobStatus.PENDING]: [JobStatus.PUBLISHED, JobStatus.REJECTED, JobStatus.DRAFT, JobStatus.ARCHIVED],
  [JobStatus.PUBLISHED]: [JobStatus.PAUSED, JobStatus.CLOSED, JobStatus.EXPIRED, JobStatus.PENDING, JobStatus.ARCHIVED],
  [JobStatus.REJECTED]: [JobStatus.DRAFT, JobStatus.PENDING, JobStatus.ARCHIVED],
  [JobStatus.PAUSED]: [JobStatus.PUBLISHED, JobStatus.CLOSED, JobStatus.EXPIRED, JobStatus.ARCHIVED],
  [JobStatus.CLOSED]: [JobStatus.ARCHIVED, JobStatus.DRAFT],
  [JobStatus.EXPIRED]: [JobStatus.ARCHIVED, JobStatus.DRAFT],
  [JobStatus.ARCHIVED]: [],
};

export const APPLICATION_TRANSITIONS: Record<ApplicationStatus, readonly ApplicationStatus[]> = {
  [ApplicationStatus.APPLIED]: [
    ApplicationStatus.UNDER_REVIEW,
    ApplicationStatus.SHORTLISTED,
    ApplicationStatus.INTERVIEW,
    ApplicationStatus.REJECTED,
    ApplicationStatus.WITHDRAWN,
  ],
  [ApplicationStatus.UNDER_REVIEW]: [
    ApplicationStatus.SHORTLISTED,
    ApplicationStatus.INTERVIEW,
    ApplicationStatus.REJECTED,
    ApplicationStatus.WITHDRAWN,
  ],
  [ApplicationStatus.SHORTLISTED]: [
    ApplicationStatus.INTERVIEW,
    ApplicationStatus.OFFERED,
    ApplicationStatus.REJECTED,
    ApplicationStatus.WITHDRAWN,
  ],
  [ApplicationStatus.INTERVIEW]: [
    ApplicationStatus.OFFERED,
    ApplicationStatus.HIRED,
    ApplicationStatus.REJECTED,
    ApplicationStatus.WITHDRAWN,
  ],
  [ApplicationStatus.OFFERED]: [
    ApplicationStatus.HIRED,
    ApplicationStatus.REJECTED,
    ApplicationStatus.WITHDRAWN,
  ],
  [ApplicationStatus.HIRED]: [],
  [ApplicationStatus.REJECTED]: [],
  [ApplicationStatus.WITHDRAWN]: [],
};

export const INTERVIEW_TRANSITIONS: Record<InterviewStatus, readonly InterviewStatus[]> = {
  [InterviewStatus.SCHEDULED]: [
    InterviewStatus.RESCHEDULED,
    InterviewStatus.COMPLETED,
    InterviewStatus.CANCELLED,
  ],
  [InterviewStatus.RESCHEDULED]: [
    InterviewStatus.RESCHEDULED,
    InterviewStatus.COMPLETED,
    InterviewStatus.CANCELLED,
  ],
  [InterviewStatus.COMPLETED]: [], // Completed interviews cannot be silently reopened
  [InterviewStatus.CANCELLED]: [],
};

export const VERIFICATION_TRANSITIONS: Record<
  CompanyVerificationStatus,
  readonly CompanyVerificationStatus[]
> = {
  [CompanyVerificationStatus.PENDING]: [
    CompanyVerificationStatus.APPROVED,
    CompanyVerificationStatus.REJECTED,
    CompanyVerificationStatus.INFO_REQUESTED,
  ],
  [CompanyVerificationStatus.INFO_REQUESTED]: [
    CompanyVerificationStatus.PENDING,
    CompanyVerificationStatus.APPROVED,
    CompanyVerificationStatus.REJECTED,
  ],
  [CompanyVerificationStatus.REJECTED]: [CompanyVerificationStatus.PENDING],
  [CompanyVerificationStatus.APPROVED]: [CompanyVerificationStatus.INFO_REQUESTED],
};

export const ACCOUNT_TRANSITIONS: Record<AccountStatus, readonly AccountStatus[]> = {
  [AccountStatus.PENDING_VERIFICATION]: [
    AccountStatus.ACTIVE,
    AccountStatus.SUSPENDED,
    AccountStatus.DELETION_REQUESTED,
  ],
  [AccountStatus.ACTIVE]: [
    AccountStatus.SUSPENDED,
    AccountStatus.DEACTIVATED,
    AccountStatus.DELETION_REQUESTED,
  ],
  [AccountStatus.SUSPENDED]: [AccountStatus.ACTIVE, AccountStatus.DELETION_REQUESTED],
  [AccountStatus.DEACTIVATED]: [AccountStatus.ACTIVE, AccountStatus.DELETION_REQUESTED],
  [AccountStatus.DELETION_REQUESTED]: [AccountStatus.ACTIVE],
};

export const PAYMENT_TRANSITIONS: Record<PaymentStatus, readonly PaymentStatus[]> = {
  [PaymentStatus.CREATED]: [PaymentStatus.PENDING, PaymentStatus.SUCCEEDED, PaymentStatus.FAILED],
  [PaymentStatus.PENDING]: [PaymentStatus.SUCCEEDED, PaymentStatus.FAILED],
  [PaymentStatus.SUCCEEDED]: [
    PaymentStatus.REFUNDED,
    PaymentStatus.PARTIALLY_REFUNDED,
    PaymentStatus.DISPUTED,
  ],
  [PaymentStatus.FAILED]: [],
  [PaymentStatus.REFUNDED]: [],
  [PaymentStatus.PARTIALLY_REFUNDED]: [PaymentStatus.REFUNDED, PaymentStatus.DISPUTED],
  [PaymentStatus.DISPUTED]: [PaymentStatus.REFUNDED, PaymentStatus.SUCCEEDED],
};

export const REPORT_TRANSITIONS: Record<JobReportStatus, readonly JobReportStatus[]> = {
  [JobReportStatus.OPEN]: [
    JobReportStatus.UNDER_REVIEW,
    JobReportStatus.RESOLVED,
    JobReportStatus.ESCALATED,
  ],
  [JobReportStatus.UNDER_REVIEW]: [JobReportStatus.RESOLVED, JobReportStatus.ESCALATED],
  [JobReportStatus.ESCALATED]: [JobReportStatus.RESOLVED],
  [JobReportStatus.RESOLVED]: [],
};

export function canTransition<T extends string>(
  matrix: Record<T, readonly T[]>,
  from: T,
  to: T,
): boolean {
  const allowed = matrix[from];
  if (!allowed) return false;
  return allowed.includes(to);
}

export function assertTransition<T extends string>(
  matrix: Record<T, readonly T[]>,
  from: T,
  to: T,
  entityName: string,
): void {
  if (!canTransition(matrix, from, to)) {
    throw new Error(`Invalid ${entityName} transition from "${from}" to "${to}"`);
  }
}
