export const FIELD_LIMITS = {
  JOB_TITLE_MIN: 2,
  JOB_TITLE_MAX: 200,
  JOB_DESCRIPTION_MIN: 20,
  JOB_DESCRIPTION_MAX: 20000,
  VACANCIES_MIN: 1,
  VACANCIES_MAX: 5000,
  EXPERIENCE_MONTHS_MIN: 0,
  EXPERIENCE_MONTHS_MAX: 600,
  PAGINATION_DEFAULT_LIMIT: 20,
  PAGINATION_MAX_LIMIT: 50,
  MAX_CUSTOM_QUESTIONS_PER_JOB: 15,
  MAX_SKILLS_PER_JOB: 30,
  RESUME_MAX_SIZE_BYTES: 5 * 1024 * 1024, // Configurable owner-decision placeholder (5 MB default)
  LOGO_MAX_SIZE_BYTES: 2 * 1024 * 1024,
  VERIFICATION_DOC_MAX_SIZE_BYTES: 10 * 1024 * 1024,
} as const;

export const ALLOWED_RESUME_MIMES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
] as const;

export const ALLOWED_RESUME_EXTENSIONS = ['.pdf', '.doc', '.docx'] as const;

export const ALLOWED_IMAGE_MIMES = ['image/png', 'image/jpeg', 'image/webp'] as const;

export const ALLOWED_VERIFICATION_MIMES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
] as const;

export const MATERIAL_JOB_EDIT_FIELDS = [
  'title',
  'salaryMinMinor',
  'salaryMaxMinor',
  'salaryCurrency',
  'location',
  'workMode',
  'requirements',
  'description',
] as const;

export interface OwnerDecisionSettingItem {
  key: string;
  label: string;
  category: string;
  currentValue: unknown;
  ownerSignedOff: boolean;
  notes: string;
}

export const OWNER_DECISION_DEFAULTS: OwnerDecisionSettingItem[] = [
  {
    key: 'brand.name',
    label: 'Brand Name',
    category: 'Identity',
    currentValue: '[Brand Name Placeholder]',
    ownerSignedOff: false,
    notes: 'Replace placeholder with official brand name before launch.',
  },
  {
    key: 'brand.domain',
    label: 'Primary Domain',
    category: 'Identity',
    currentValue: 'portal.example.com',
    ownerSignedOff: false,
    notes: 'Configure production domain, TLS and CORS origins.',
  },
  {
    key: 'support.contactEmail',
    label: 'Support & Grievance Email',
    category: 'Support & Legal',
    currentValue: '',
    ownerSignedOff: false,
    notes: 'Shown on /contact and legal notices when configured.',
  },
  {
    key: 'support.grievanceOfficerName',
    label: 'DPDP Grievance Officer Name',
    category: 'Support & Legal',
    currentValue: '',
    ownerSignedOff: false,
    notes: 'Required for DPDP Act 2023 compliance review.',
  },
  {
    key: 'moderation.requireApprovalForJobs',
    label: 'Require Admin Moderation Before Job Publish',
    category: 'Moderation',
    currentValue: true,
    ownerSignedOff: false,
    notes: 'Trusted-employer auto-approval only enabled after owner policy confirmation.',
  },
  {
    key: 'moderation.reModerateOnMaterialEdit',
    label: 'Re-moderate Published Job on Material Edit',
    category: 'Moderation',
    currentValue: true,
    ownerSignedOff: false,
    notes: 'Triggers pending state when title, salary, location, or requirements change.',
  },
  {
    key: 'candidate.allowIncompleteProfileApply',
    label: 'Allow Apply with Minimum Name & Verified Contact Only',
    category: 'Candidate Policy',
    currentValue: true,
    ownerSignedOff: false,
    notes: 'Applies minimum name, verified contact, and clean resume without forcing optional fields.',
  },
  {
    key: 'candidate.defaultProfileVisibleToEmployers',
    label: 'Default Candidate Profile Visibility Before Application',
    category: 'Privacy',
    currentValue: false,
    ownerSignedOff: false,
    notes: 'Candidate contact details remain hidden until application unless explicitly made public.',
  },
  {
    key: 'candidate.minimumAgeYears',
    label: 'Minimum Candidate Age (Years)',
    category: 'Privacy',
    currentValue: 18,
    ownerSignedOff: false,
    notes: 'Confirm legal minimum-age safeguard with counsel.',
  },
  {
    key: 'resume.maxSizeBytes',
    label: 'Resume Maximum File Size (Bytes)',
    category: 'Resumes',
    currentValue: 5 * 1024 * 1024,
    ownerSignedOff: false,
    notes: 'Default 5 MB placeholder.',
  },
  {
    key: 'quota.mode',
    label: 'Subscription Quota Mode (active_jobs vs total_posts)',
    category: 'Billing',
    currentValue: 'active_jobs',
    ownerSignedOff: false,
    notes: 'Confirm active-job vs total-post quota and edit/repost/pause/renew treatment.',
  },
  {
    key: 'quota.enforceOnJobSubmit',
    label: 'Enforce Paid Subscription Quota on Job Submit',
    category: 'Billing',
    currentValue: false,
    ownerSignedOff: false,
    notes: 'Billing launch gate: enable only after entitlements and webhooks are signed off.',
  },
  {
    key: 'retention.inactiveAccountDays',
    label: 'Inactive Account Retention (Days)',
    category: 'Retention',
    currentValue: 730,
    ownerSignedOff: false,
    notes: 'Confirm retention periods for accounts, resumes, applications, invoices, and audit logs.',
  },
];
