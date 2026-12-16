import test from 'node:test';
import assert from 'node:assert/strict';
import {
  APPLICATION_TRANSITIONS,
  INTERVIEW_TRANSITIONS,
  JOB_TRANSITIONS,
  assertTransition,
  canTransition,
} from './state-machines';
import { ApplicationStatus, InterviewStatus, JobStatus } from './enums';

test('Job state transitions enforce lifecycle rules', () => {
  assert.equal(canTransition(JOB_TRANSITIONS, JobStatus.DRAFT, JobStatus.PENDING), true);
  assert.equal(canTransition(JOB_TRANSITIONS, JobStatus.PENDING, JobStatus.PUBLISHED), true);
  assert.equal(canTransition(JOB_TRANSITIONS, JobStatus.ARCHIVED, JobStatus.PUBLISHED), false);
  assert.throws(() => assertTransition(JOB_TRANSITIONS, JobStatus.ARCHIVED, JobStatus.PUBLISHED, 'Job'));
});

test('Application transitions prevent backward changes from terminal states', () => {
  assert.equal(canTransition(APPLICATION_TRANSITIONS, ApplicationStatus.APPLIED, ApplicationStatus.SHORTLISTED), true);
  assert.equal(canTransition(APPLICATION_TRANSITIONS, ApplicationStatus.WITHDRAWN, ApplicationStatus.HIRED), false);
  assert.equal(canTransition(APPLICATION_TRANSITIONS, ApplicationStatus.HIRED, ApplicationStatus.REJECTED), false);
});

test('Completed interviews cannot be silently reopened', () => {
  assert.equal(canTransition(INTERVIEW_TRANSITIONS, InterviewStatus.COMPLETED, InterviewStatus.SCHEDULED), false);
  assert.equal(canTransition(INTERVIEW_TRANSITIONS, InterviewStatus.COMPLETED, InterviewStatus.RESCHEDULED), false);
});
