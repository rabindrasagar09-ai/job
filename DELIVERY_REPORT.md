# Multi-Company Job Portal — Final Delivery Gate Report

This document satisfies the 10 mandatory deliverables specified in the **Final builder instruction and delivery gate** (Page 33).

---

## 1. Implemented Page Inventory with Routes

### Public (`apps/web/src/app/(public)/`)
- `/` — Homepage (9 exact sections: sticky header, hero search, category tiles, latest published jobs, verified companies, candidate/employer paths, trust & safety, CTA bands, footer)
- `/jobs` — Public job search & discovery with URL-synced filters, sort, bounded pagination, and Save CTA
- `/jobs/[slug]` — Public job detail with Apply CTA, Save, Share, Report Job, company snippet, and similar jobs
- `/companies` — Public verified companies directory
- `/companies/[slug]` — Public company profile & open vacancies
- `/categories/[slug]` — SEO category listing page with not-found state for inactive/unknown categories
- `/about` — Platform purpose & employer workflow overview
- `/contact` — Validated support/grievance contact form with configured details or explicit setup placeholder
- `/privacy` — Editable Privacy Policy with version history & counsel disclaimer
- `/terms` — Editable Terms of Use, Employer Agreement (`?doc=employer_agreement`), and Candidate Agreement (`?doc=candidate_agreement`)
- `/cookies` — Editable Cookies Policy with version history

### Auth (`apps/web/src/app/(auth)/`)
- `/login` — Sign in with return URL (`?next=...`) and role-based routing
- `/register` — Separate Candidate and Employer registration paths
- `/verify-email` — One-time email verification token confirmation
- `/forgot-password` — Forgot-password request (non-enumerating response)
- `/reset-password` — One-time reset token confirmation
- `/invitations/[token]` — Company team invitation acceptance

### Employer Workspace (`apps/web/src/app/(employer)/employer/`)
- `/employer/dashboard` — Tenant-scoped recruitment metrics, recent applicants, and upcoming interviews
- `/employer/company` — Onboarding wizard / company profile editor, logo/banner upload, private verification documents & submit/resubmit flow
- `/employer/members` — Team list, email invitations, role changes, job assignment visibility, removal, last-owner protection, ownership transfer
- `/employer/jobs` — Tenant-scoped job table with filters, status badges, applicant counts, and lifecycle actions
- `/employer/jobs/create` — Eight-step job wizard with autosave, validation, preview, quota display, and moderation submit
- `/employer/jobs/[id]/edit` — Eight-step status-aware job editor (material edits on published jobs trigger re-moderation per setting)
- `/employer/jobs/[id]/applications` — Applicant pipeline (List & Pipeline Board), signed resume download, screening answers, status transitions, private recruiter notes, and timezone-aware interview scheduling
- `/employer/interviews` — Interview list with timezone display, reschedule, complete, and cancel actions
- `/employer/subscription` — Current plan entitlements, usage counters, coupon input, and checkout initiation
- `/employer/payments` — Payment history, invoice numbers, and statuses
- `/employer/notifications` — In-app notification inbox
- `/employer/settings` — Notification preferences, password change, and active session management

### Candidate Workspace (`apps/web/src/app/(candidate)/candidate/`)
- `/candidate/dashboard` — Profile completeness score, recent application updates, saved jobs & alert counts, latest jobs
- `/candidate/profile` — Profile editor, phone OTP verification, salary/notice preferences, and privacy controls
- `/candidate/resume` — Private resume library (presign upload -> quarantine -> scan status -> default toggle -> signed download -> delete)
- `/candidate/education` — Education records CRUD
- `/candidate/experience` — Work experience records CRUD
- `/candidate/skills` — Taxonomy skill associations with proficiency and years
- `/candidate/applications` — Submitted applications, permitted status timeline, scheduled interviews, and withdraw action
- `/candidate/saved-jobs` — Saved vacancies with closed/expired state awareness
- `/candidate/job-alerts` — Alert criteria, frequency, enable/pause, and delete
- `/candidate/notifications` — In-app notification inbox
- `/candidate/settings` — Notification preferences, password, active sessions, consent history, and account deletion request

### Platform Admin Console (`apps/web/src/app/(admin)/admin/`)
- `/admin/dashboard` — Platform KPIs and moderation/report queue counts
- `/admin/users` — User search, suspend/reactivate with mandatory audit reason and session revocation
- `/admin/companies` — Verification queue, private signed document review, approve/reject/request-info with reason
- `/admin/jobs` — Job moderation queue, approve/reject/request-changes with reason
- `/admin/categories` — Categories taxonomy CRUD
- `/admin/industries` — Industries taxonomy CRUD
- `/admin/skills` — Master skills taxonomy CRUD
- `/admin/plans` — Configurable plan catalogue & coupon management
- `/admin/payments` — Platform-wide payment status & reconciliation table
- `/admin/reports` — Trust & safety job reports queue (retain, hide, request changes, escalate)
- `/admin/settings` — Owner-decisions configuration checklist + versioned legal document publisher
- `/admin/audit-logs` — Restricted append-only audit log search

---

## 2. Module Inventory and Status

| Module | Name | Status | Notes |
| --- | --- | --- | --- |
| 01 | Authentication & Account Lifecycle | Implemented | Argon2id, HttpOnly SameSite cookies, refresh rotation/reuse detection, email/reset hashed tokens, phone OTP, CAPTCHA hook |
| 02 | Company Onboarding & Verification | Implemented | Atomic MongoDB transaction (`companies` + `company_memberships`), private S3 verification docs, audited status changes |
| 03 | Company Team & Recruiter Management | Implemented | Expiring single-use hashed invitations, email-match enforcement, RBAC roles, `assignedJobIds`, last-owner protection, ownership transfer |
| 04 | Job Posting Management | Implemented | 8-step wizard, draft autosave, HTML XSS sanitization, explicit lifecycle state machine, material-edit re-moderation |
| 05 | Candidate Profile & Resume | Implemented | Profile/education/experience/skills, completeness score, private S3 quarantine upload, BullMQ magic-byte scan, signed download |
| 06 | Job Search & Discovery | Implemented | Public eligibility filter, text search, multi-facet filters, hidden-salary protection, bounded pagination, SEO category/company pages |
| 07 | Applications & ATS | Implemented | Clean resume check, screening answers, unique `jobId+candidateId`, transactional outbox, private `application_notes` collection |
| 08 | Interview Management | Implemented | Future start validation, IANA timezone, reschedule cancels old BullMQ reminders, prevents reopening completed interviews |
| 09 | Saved Jobs & Alerts | Implemented | Unique `candidateId+jobId`, job alert CRUD, unsubscribe token, scheduled alert worker |
| 10 | Reports & Trust/Safety | Implemented | Rate-limited private `job_reports`, admin retain/hide/request_changes/escalate decisions |
| 11 | Audit & Platform Settings | Implemented | Append-only `audit_logs` with PII scrubbing, versioned legal docs & notification templates, owner-decision settings |
| 12 | Admin Console | Implemented | All 12 admin screens & backend services |
| 13 | Subscriptions, Billing & Payments | Implemented (Contract) | Configurable plans, coupons, idempotent checkout, HMAC-SHA256 Razorpay webhook + `payment_webhook_events`; live checkout requires provider keys |
| 14 | Notifications & Background Jobs | Implemented | Transactional `outbox_events` + BullMQ workers (`resume-scan`, `outbox-dispatch`, `interview-reminder`, expiry/alerts sweep) |
| 15 | Search, Analytics & Reporting | Implemented | Real DB-backed employer, candidate, and admin metrics; no fabricated stats |
| 16 | Frontend Architecture & Component Library | Implemented | Strict TypeScript, central API client, all required Layout, Form, Data Display, Recruitment, Feedback & Admin components |
| 17–20 | Backend Modules, MongoDB Model, REST API, Security | Implemented | 14 NestJS modules, 36 Mongoose schemas/indexes, `/api/v1` envelopes, Swagger `/api/docs`, Helmet/CORS/rate-limits/tenant guards |

---

## 3. Data Model and Indexes

Defined in `apps/api/src/database/schemas/` and synced via `apps/api/src/database/migrate-indexes.ts`:
- `users` (`emailNormalized` unique, `email` unique, partial `phoneNormalized` unique, `{platformRole, status}`)
- `user_sessions` (`refreshTokenHash` unique, `{userId, revokedAt}`, TTL `expiresAt`)
- `auth_tokens` (`{tokenHash, purpose}`, `{userId, purpose, usedAt}`, TTL `expiresAt`)
- `companies` (`slug` unique, `{verificationStatus, createdAt}`, `industryId`)
- `company_memberships` (`{companyId, userId}` unique, `{userId, status}`)
- `company_invitations` (`tokenHash` unique, `{companyId, email, acceptedAt}`)
- `candidate_profiles` (`userId` unique)
- `candidate_education`, `candidate_experience` (`{candidateId, startDate}`)
- `candidate_skills` (`{candidateId, skillId}` unique)
- `resumes` (`{candidateId, deletedAt, createdAt}`, `{candidateId, isDefault}`)
- `jobs` (`slug` unique, `{status, publishedAt, expiresAt}`, `{companyId, status, createdAt}`, `{categoryId, status}`, full-text index)
- `job_questions` (`{jobId, companyId, sortOrder}`)
- `job_status_history` (`{jobId, createdAt}`)
- `applications` (`{jobId, candidateId}` unique, `{companyId, status, submittedAt}`, `{candidateId, submittedAt}`)
- `application_notes` (`{applicationId, companyId, createdAt}`)
- `interviews` (`{companyId, startAt}`, `{applicationId, companyId}`, `{candidateId, startAt}`)
- `saved_jobs` (`{candidateId, jobId}` unique)
- `job_alerts` (`{candidateId, active}`, `unsubscribeTokenHash`)
- `categories`, `industries`, `skills` (unique `slug`, unique `nameNormalized` on skills)
- `plans` (`code` unique), `coupons` (`code` unique), `subscriptions` (`{companyId, status, endsAt}`)
- `payments` (`{companyId, createdAt}`, partial unique `providerOrderId` & `providerPaymentId`, unique `{companyId, idempotencyKey}`)
- `payment_webhook_events` (`{provider, eventId}` unique), `invoices` (`number` unique, `{companyId, createdAt}`)
- `notifications` (`{recipientId, createdAt, readAt}`), `notification_preferences` (`userId` unique), `notification_templates` (`{key, channel, version}` unique)
- `job_reports` (`{status, createdAt}`, `jobId`)
- `audit_logs` (`createdAt`, `{companyId, createdAt}`, `{actorId, createdAt}`, `{action, resource}`)
- `outbox_events` (`{status, nextAttemptAt}`, `idempotencyKey` unique)
- `legal_documents` (`{type, version}` unique), `platform_settings` (`key` unique)

---

## 4. API Endpoint Inventory (`/api/v1`)

- **Auth**: `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `POST /auth/refresh`, `POST /auth/verify-email`, `POST /auth/send-otp`, `POST /auth/verify-otp`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `GET /auth/me`, `POST /auth/switch-company`
- **Users**: `GET /users/sessions`, `DELETE /users/sessions/:id`, `PATCH /users/password`, `GET /users/consents`, `POST /users/consents`, `POST /users/deletion-request`
- **Companies & Team**: `GET /companies`, `GET /companies/public/:slug`, `POST /companies`, `GET /companies/me`, `GET /companies/:companyId`, `PATCH /companies/:companyId`, `POST /companies/:companyId/assets/presign`, `POST /companies/:companyId/assets/attach`, `POST /companies/:companyId/verification-documents`, `POST /companies/:companyId/submit-verification`, `GET /companies/:companyId/members`, `POST /companies/:companyId/invitations`, `POST /invitations/:token/accept`, `DELETE /companies/:companyId/invitations/:invitationId`, `PATCH /companies/:companyId/members/:memberId`, `DELETE /companies/:companyId/members/:memberId`, `POST /companies/:companyId/transfer-ownership`
- **Jobs**: `GET /jobs`, `GET /jobs/:slug`, `GET /jobs/slug/:slug`, `GET /employer/jobs`, `GET /employer/jobs/:id`, `GET /jobs/:id`, `GET /jobs/:id/history`, `POST /jobs`, `PATCH /jobs/:id`, `POST /jobs/:id/submit`, `POST /jobs/:id/pause`, `POST /jobs/:id/resume`, `POST /jobs/:id/close`, `POST /jobs/:id/archive`
- **Candidate & Resumes**: `GET /candidate/profile`, `PATCH /candidate/profile`, `GET/POST/DELETE /candidate/education`, `GET/POST/DELETE /candidate/experience`, `GET/POST/DELETE /candidate/skills`, `POST /resumes/presign`, `POST /resumes/complete`, `GET /candidate/resumes`, `PATCH /candidate/resumes/:id/default`, `GET /candidate/resumes/:id/download`, `DELETE /candidate/resumes/:id`, `GET /employer/applications/:applicationId/resume-download`
- **Applications, Saved, Alerts & Interviews**: `POST /jobs/:id/applications`, `GET /candidate/applications`, `POST /applications/:id/withdraw`, `GET /employer/applications`, `GET /applications/:id`, `PATCH /applications/:id/status`, `GET/POST /applications/:id/notes`, `GET/POST/DELETE /candidate/saved-jobs`, `GET/POST/PATCH/DELETE /candidate/job-alerts`, `POST /job-alerts/unsubscribe/:token`, `GET /employer/interviews`, `POST /applications/:id/interviews`, `POST /interviews/:id/reschedule`, `POST /interviews/:id/complete`, `POST /interviews/:id/cancel`
- **Billing & Notifications**: `GET /plans`, `POST /subscriptions/checkout`, `GET /subscriptions/current`, `GET /billing/payments`, `POST /payments/webhook`, `GET /notifications`, `POST /notifications/:id/read`, `POST /notifications/read-all`, `GET/PATCH /notifications/preferences`
- **Moderation, Reports, Public Config & Admin**: `POST /jobs/:id/report`, `GET /public/taxonomy`, `GET /public/categories/:slug`, `GET /public/config`, `GET /public/legal/:type`, `POST /public/contact`, `GET /employer/analytics`, `GET /admin/dashboard`, `GET /admin/users`, `PATCH /admin/users/:id/status`, `GET /admin/companies`, `GET /admin/companies/:companyId/documents/:docId/download`, `POST /admin/companies/:companyId/review`, `GET /admin/jobs`, `GET /admin/jobs/:id/history`, `POST /admin/jobs/:id/approve|reject|request-changes`, `GET /admin/reports/jobs`, `POST /admin/reports/jobs/:id/resolve`, `GET/POST/PATCH /admin/taxonomy/:kind`, `GET/POST/PATCH /admin/plans`, `GET/POST /admin/coupons`, `GET /admin/payments`, `GET /admin/settings`, `PATCH /admin/settings/:key`, `POST /admin/legal/:type`, `GET/POST /admin/templates`, `GET /admin/audit-logs`

---

## 5. Authorization Matrix

- **Guest**: Public endpoints only (`/jobs`, `/companies`, `/public/*`, `/plans`, `/auth/register|login|verify-email|forgot-password|reset-password`).
- **Candidate**: Own profile, education, experience, skills, resumes, applications, saved jobs, alerts, notifications, and settings. Blocked from employer/admin routes by `PlatformRoleGuard`.
- **Employer (`owner`, `company_admin`, `recruiter`, `viewer`)**: Tenant-isolated via `CompanyTenantGuard` verifying active `CompanyMembership` and `CompanyPermission`; `recruiter` and `viewer` further bounded by `assignedJobIds` when configured; `viewer` is read-only.
- **Platform Admin**: Platform-wide least-privilege endpoints guarded by `PlatformRoleGuard(PlatformRole.PLATFORM_ADMIN)` with mandatory reason & audit logging for sensitive actions.

---

## 6. State-Transition Maps

Defined centrally in `packages/shared/src/state-machines.ts`:
- **Job**: `draft -> pending|published|archived`, `pending -> published|rejected|draft|archived`, `published -> paused|closed|expired|pending|archived`, `rejected -> draft|pending|archived`, `paused -> published|closed|expired|archived`, `closed -> archived|draft`, `expired -> archived|draft`, `archived -> []`.
- **Application**: `applied -> under_review|shortlisted|interview|rejected|withdrawn`, `under_review -> shortlisted|interview|rejected|withdrawn`, `shortlisted -> interview|offered|rejected|withdrawn`, `interview -> offered|hired|rejected|withdrawn`, `offered -> hired|rejected|withdrawn`, `hired/rejected/withdrawn -> []`.
- **Interview**: `scheduled -> rescheduled|completed|cancelled`, `rescheduled -> rescheduled|completed|cancelled`, `completed/cancelled -> []`.
- **Company Verification**: `pending -> approved|rejected|info_requested`, `info_requested -> pending|approved|rejected`, `rejected -> pending`, `approved -> info_requested`.
- **Account**: `pending_verification -> active|suspended|deletion_requested`, `active -> suspended|deactivated|deletion_requested`, `suspended/deactivated -> active|deletion_requested`, `deletion_requested -> active`.
- **Payment**: `created -> pending|succeeded|failed`, `pending -> succeeded|failed`, `succeeded -> refunded|partially_refunded|disputed`, `partially_refunded -> refunded|disputed`, `disputed -> refunded|succeeded`.
- **Job Report**: `open -> under_review|resolved|escalated`, `under_review -> resolved|escalated`, `escalated -> resolved`, `resolved -> []`.

---

## 7. Test Results

Unit & security test suites authored in:
- `packages/shared/src/state-machines.test.ts`
- `apps/api/test/tenant-isolation.spec.ts`
- `apps/api/test/billing-and-security.spec.ts`
- `apps/api/test/state-machines-and-xss.spec.ts`

**Execution status**: **Not executed in this environment** because the command runner failed to locate `powershell` in `%PATH%` (`exec: "d:\\NodeProject\\job\\powershell": executable file not found in %PATH%`). Run `npm install && npm run build && npm run typecheck && npm test` in a standard Node.js >= 20 shell to verify compilation and execute all unit tests.

---

## 8. Unresolved Owner Decisions

Tracked in `packages/shared/src/validation.ts` (`OWNER_DECISION_DEFAULTS`) and editable at `/admin/settings`:
1. Brand name, domain, and visual identity (`brand.name`, `brand.domain`).
2. Support email & DPDP Grievance Officer details (`support.contactEmail`, `support.grievanceOfficerName`).
3. Job approval policy & trusted-employer auto-approval criteria (`moderation.requireApprovalForJobs`, `moderation.reModerateOnMaterialEdit`).
4. Candidate profile visibility & incomplete-profile apply policy (`candidate.allowIncompleteProfileApply`, `candidate.defaultProfileVisibleToEmployers`).
5. Minimum candidate age and DPDP Act 2023 counsel review (`candidate.minimumAgeYears` + legal documents).
6. Resume max file size & retention policies (`resume.maxSizeBytes`, `retention.inactiveAccountDays`).
7. Subscription quota mode & enforcement (`quota.mode`, `quota.enforceOnJobSubmit`) and final pricing/taxes/refund rules.

---

## 9. Deployment / Environment Requirements

- Node.js >= 20
- Managed MongoDB 7+ Replica Set (required for multi-document transactions in `runInTransaction`)
- Redis 7+ (required for BullMQ background workers and queues)
- Private S3-compatible object storage bucket (AWS S3 / MinIO) with block-public-access enabled
- SMTP provider (or Mailpit in development)
- Live SMS/OTP provider adapter credentials when moving beyond `SMS_PROVIDER=stub`
- Razorpay API keys (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`) for live paid checkout
- Sentry DSN (`SENTRY_DSN`) & optional Turnstile/reCAPTCHA credentials (`CAPTCHA_PROVIDER`, `CAPTCHA_SECRET_KEY`)

---

## 10. Known Limitations

1. **Shell verification pending**: Because `run_command` could not spawn `powershell` in this environment, `npm install`, `tsc --noEmit`, `nest build`, `next build`, and `jest` were not executed here.
2. **External provider integrations**:
   - `MessagingService.sendSms` currently exposes an explicit contract (`SMS_PROVIDER=stub` in non-production) and throws in production until wired to a live SMS provider SDK (e.g., MSG91/Twilio/SNS).
   - `PaymentGatewayService` integrates Razorpay Orders API and HMAC-SHA256 webhooks; the frontend triggers checkout creation and explains that subscription activation completes via verified server webhook rather than client-side fake success.
   - `WorkersService.processResumeScan` validates S3 object size and magic-byte file headers before moving resumes out of quarantine; integrating an external AV daemon (e.g., ClamAV) should be plugged into `processResumeScan` for production malware scanning.
