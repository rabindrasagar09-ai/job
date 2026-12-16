import {
  ACCOUNT_TRANSITIONS,
  APPLICATION_TRANSITIONS,
  AccountStatus,
  ApplicationStatus,
  INTERVIEW_TRANSITIONS,
  InterviewStatus,
  JOB_TRANSITIONS,
  JobStatus,
  PAYMENT_TRANSITIONS,
  PaymentStatus,
  assertTransition,
  canTransition,
} from '@job-portal/shared';
import { sanitizeRichText, stripHtmlToPlainText } from '../src/common/utils/sanitize.util';

describe('State machines & XSS sanitization acceptance tests (Module 04, 07, 08, 21)', () => {
  it('strips stored XSS script tags and event handlers from rich text fields', () => {
    const dirty =
      '<p>Build APIs</p><script>alert("xss")</script><img src=x onerror=alert(1) />';
    const clean = sanitizeRichText(dirty);
    expect(clean).toBe('<p>Build APIs</p>');
    expect(stripHtmlToPlainText(clean)).toBe('Build APIs');
  });

  it('enforces Job lifecycle state machine', () => {
    expect(canTransition(JOB_TRANSITIONS, JobStatus.DRAFT, JobStatus.PENDING)).toBe(true);
    expect(canTransition(JOB_TRANSITIONS, JobStatus.PENDING, JobStatus.PUBLISHED)).toBe(true);
    expect(canTransition(JOB_TRANSITIONS, JobStatus.ARCHIVED, JobStatus.PUBLISHED)).toBe(false);
  });

  it('prevents reopening completed interviews or changing withdrawn applications', () => {
    expect(() =>
      assertTransition(
        INTERVIEW_TRANSITIONS,
        InterviewStatus.COMPLETED,
        InterviewStatus.SCHEDULED,
        'Interview',
      ),
    ).toThrow();

    expect(() =>
      assertTransition(
        APPLICATION_TRANSITIONS,
        ApplicationStatus.WITHDRAWN,
        ApplicationStatus.SHORTLISTED,
        'Application',
      ),
    ).toThrow();
  });

  it('enforces account lifecycle transitions', () => {
    expect(
      canTransition(
        ACCOUNT_TRANSITIONS,
        AccountStatus.PENDING_VERIFICATION,
        AccountStatus.ACTIVE,
      ),
    ).toBe(true);
    expect(
      canTransition(
        ACCOUNT_TRANSITIONS,
        AccountStatus.SUSPENDED,
        AccountStatus.ACTIVE,
      ),
    ).toBe(true);
    expect(
      canTransition(
        PAYMENT_TRANSITIONS,
        PaymentStatus.SUCCEEDED,
        PaymentStatus.DISPUTED,
      ),
    ).toBe(true);
  });
});
