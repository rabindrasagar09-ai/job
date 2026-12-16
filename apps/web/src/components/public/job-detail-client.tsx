'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  BadgeCheck,
  Bookmark,
  Briefcase,
  CheckCircle2,
  ExternalLink,
  Flag,
  MapPin,
  Share2,
} from 'lucide-react';
import {
  CandidateApplicationDto,
  JobReportReason,
  PlatformRole,
  PublicJobCardDto,
  PublicJobDetailDto,
  ResumeDto,
  ResumeScanStatus,
} from '@job-portal/shared';
import { apiGet, apiRequest, ApiClientError } from '@/lib/api-client';
import {
  formatDateOnly,
  formatDateTime,
  formatExperienceRange,
  formatSalaryRange,
} from '@/lib/format';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/ui/toast';
import { Breadcrumbs } from '@/components/layout/public-layout';
import { Alert } from '@/components/ui/alert';
import { LoadingSkeleton } from '@/components/ui/feedback';
import { StatusBadge } from '@/components/ui/status-badge';
import { JobCard } from '@/components/recruitment/job-card';
import { ApplicationTimeline } from '@/components/recruitment/ats-components';

export function JobDetailClient({
  initialData,
}: {
  initialData?: {
    job: PublicJobDetailDto;
    similarJobs: PublicJobCardDto[];
    companyOtherJobs: PublicJobCardDto[];
  } | null;
}) {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const { auth } = useAuth();
  const { pushToast } = useToast();

  const [job, setJob] = useState<PublicJobDetailDto | null>(
    initialData?.job ?? null,
  );
  const [similarJobs, setSimilarJobs] = useState<PublicJobCardDto[]>(
    initialData?.similarJobs ?? [],
  );
  const [companyOtherJobs, setCompanyOtherJobs] = useState<PublicJobCardDto[]>(
    initialData?.companyOtherJobs ?? [],
  );
  const [resumes, setResumes] = useState<ResumeDto[]>([]);
  const [selectedResumeId, setSelectedResumeId] = useState('');
  const [answers, setAnswers] = useState<
    Record<string, string | string[] | boolean | number>
  >({});
  const [loading, setLoading] = useState(!initialData);
  const [error, setError] = useState<string | null>(null);

  const [applyOpen, setApplyOpen] = useState(false);
  const [submittingApp, setSubmittingApp] = useState(false);
  const [receipt, setReceipt] = useState<CandidateApplicationDto | null>(null);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<JobReportReason>(
    JobReportReason.SCAM,
  );
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  const loadJob = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await apiGet<{
        job: PublicJobDetailDto;
        similarJobs: PublicJobCardDto[];
        companyOtherJobs: PublicJobCardDto[];
      }>(`/jobs/slug/${params.slug}`);
      setJob(data.job);
      setSimilarJobs(data.similarJobs || []);
      setCompanyOtherJobs(data.companyOtherJobs || []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load job details.',
      );
    } finally {
      setLoading(false);
    }
  }, [params.slug]);

  useEffect(() => {
    if (!initialData) {
      void loadJob();
    } else if (auth?.user.platformRole === PlatformRole.CANDIDATE) {
      void loadJob();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auth?.user.userId]);

  useEffect(() => {
    if (auth?.user.platformRole === PlatformRole.CANDIDATE) {
      void apiGet<ResumeDto[]>('/candidate/resumes')
        .then((list) => {
          setResumes(list);
          const cleanDefault =
            list.find(
              (r) => r.isDefault && r.scanStatus === ResumeScanStatus.CLEAN,
            ) || list.find((r) => r.scanStatus === ResumeScanStatus.CLEAN);
          if (cleanDefault) setSelectedResumeId(cleanDefault.id);
        })
        .catch(() => undefined);
    }
  }, [auth]);

  const handleApplyClick = () => {
    if (!job) return;
    if (!auth) {
      router.push(
        `/login?next=${encodeURIComponent(`/jobs/${job.slug}?apply=1`)}`,
      );
      return;
    }
    if (auth.user.platformRole !== PlatformRole.CANDIDATE) {
      pushToast({
        variant: 'info',
        title: 'Candidate account required',
        description: 'Sign in with a candidate account to apply.',
      });
      return;
    }
    setApplyOpen(true);
  };

  const handleApplySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!job || submittingApp) return;

    if (!selectedResumeId) {
      pushToast({
        variant: 'error',
        title: 'Clean resume required',
        description:
          'Upload and select a clean resume in your candidate workspace.',
      });
      return;
    }

    try {
      setSubmittingApp(true);
      const formattedAnswers = job.questions
        .filter((q) => answers[q.id] !== undefined)
        .map((q) => ({ questionId: q.id, value: answers[q.id] }));

      const res = await apiRequest<CandidateApplicationDto>(
        `/jobs/${job.id}/applications`,
        {
          method: 'POST',
          body: {
            resumeId: selectedResumeId,
            answers: formattedAnswers,
            source: 'job_detail',
          },
        },
      );
      setReceipt(res.data);
      setApplyOpen(false);
      pushToast({
        variant: 'success',
        title: 'Application submitted',
        description: 'Receipt and status timeline recorded below.',
      });
      await loadJob();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Application failed',
        description:
          err instanceof ApiClientError ? err.message : 'Please try again.',
      });
    } finally {
      setSubmittingApp(false);
    }
  };

  const handleToggleSave = async () => {
    if (!job) return;
    if (!auth) {
      router.push(`/login?next=${encodeURIComponent(`/jobs/${job.slug}`)}`);
      return;
    }
    if (auth.user.platformRole !== PlatformRole.CANDIDATE) return;
    try {
      if (job.isSaved) {
        await apiRequest(`/candidate/saved-jobs/${job.id}`, {
          method: 'DELETE',
        });
        setJob({ ...job, isSaved: false });
      } else {
        await apiRequest(`/candidate/saved-jobs/${job.id}`, {
          method: 'POST',
        });
        setJob({ ...job, isSaved: true });
      }
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Could not update saved job',
        description:
          err instanceof ApiClientError ? err.message : 'Please try again.',
      });
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      pushToast({ variant: 'success', title: 'Job link copied to clipboard' });
    } catch {
      pushToast({ variant: 'info', title: 'Copy URL from address bar' });
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!job) return;
    try {
      setSubmittingReport(true);
      await apiRequest(`/jobs/${job.id}/report`, {
        method: 'POST',
        body: { reason: reportReason, details: reportDetails },
      });
      pushToast({
        variant: 'success',
        title: 'Report submitted privately',
        description:
          'Trust & safety moderators will review this listing. Your identity is kept private.',
      });
      setReportOpen(false);
      setReportDetails('');
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Report failed',
        description:
          err instanceof ApiClientError ? err.message : 'Check details length.',
      });
    } finally {
      setSubmittingReport(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl p-8">
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  if (error || !job) {
    return (
      <div className="mx-auto max-w-3xl p-8">
        <Alert variant="error" title="Job not available">
          {error || 'This job listing could not be found.'}
        </Alert>
      </div>
    );
  }

  const salaryText = job.isSalaryDisclosed
    ? formatSalaryRange(job.salary)
    : null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumbs
        items={[
          { label: 'Home', href: '/' },
          { label: 'Jobs', href: '/jobs' },
          { label: job.title },
        ]}
      />

      {!job.isAcceptingApplications && (
        <Alert
          variant="warning"
          title="Applications closed"
          className="mb-6"
        >
          This listing is currently {job.status} or past its deadline and is no
          longer accepting new applications.
        </Alert>
      )}

      <div className="grid gap-8 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="text-2xl font-bold text-slate-900">
                  {job.title}
                </h1>
                <div className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-slate-700">
                  <Link
                    href={`/companies/${job.company.slug}`}
                    className="font-semibold text-brand-700 hover:underline"
                  >
                    {job.company.name}
                  </Link>
                  {job.company.isVerified && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                      <BadgeCheck className="h-3.5 w-3.5" />
                      Verified company
                    </span>
                  )}
                </div>
              </div>
              <StatusBadge status={job.status} />
            </div>

            <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-700">
              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-3 py-1">
                <MapPin className="h-3.5 w-3.5" />
                {job.location.city ||
                  job.location.eligibleRegion ||
                  'Location flexible'}
              </span>
              <span className="rounded-md bg-slate-100 px-3 py-1 capitalize">
                {job.workMode}
              </span>
              <span className="rounded-md bg-slate-100 px-3 py-1 capitalize">
                {job.employmentType.replace(/_/g, ' ')}
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-3 py-1">
                <Briefcase className="h-3.5 w-3.5" />
                {formatExperienceRange(
                  job.experienceMinMonths,
                  job.experienceMaxMonths,
                )}
              </span>
              {salaryText && (
                <span className="rounded-md bg-emerald-50 px-3 py-1 font-semibold text-emerald-800">
                  {salaryText}
                  {job.salary?.negotiable ? ' (Negotiable)' : ''}
                </span>
              )}
              <span className="rounded-md bg-slate-100 px-3 py-1">
                {job.vacancies} opening(s)
              </span>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-5">
              {job.hasApplied ? (
                <div className="inline-flex items-center gap-2 rounded-lg bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4" />
                  Applied ({job.myApplicationStatus?.replace(/_/g, ' ')})
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!job.isAcceptingApplications}
                  onClick={handleApplyClick}
                  className="rounded-lg bg-brand-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-300"
                >
                  Apply Now
                </button>
              )}

              {job.applicationSettings.externalApplyUrl &&
                job.isAcceptingApplications && (
                  <a
                    href={job.applicationSettings.externalApplyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-brand-300 bg-brand-50 px-4 py-2.5 text-sm font-semibold text-brand-800 hover:bg-brand-100"
                  >
                    External Apply
                    <ExternalLink className="h-4 w-4" />
                  </a>
                )}

              <button
                type="button"
                onClick={handleToggleSave}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Bookmark
                  className={`h-4 w-4 ${job.isSaved ? 'fill-current text-brand-600' : ''}`}
                />
                {job.isSaved ? 'Saved' : 'Save job'}
              </button>

              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Share2 className="h-4 w-4" />
                Share
              </button>

              <button
                type="button"
                onClick={() => setReportOpen(true)}
                className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-600"
              >
                <Flag className="h-3.5 w-3.5" />
                Report job
              </button>
            </div>

            {job.applicationSettings.externalApplyUrl && (
              <p className="mt-3 text-xs text-slate-500">
                Note: This employer also provides an external application URL.
                Applications submitted off-platform may not display status
                tracking here.
              </p>
            )}
          </div>

          {receipt && (
            <div className="rounded-xl border-2 border-emerald-200 bg-emerald-50/40 p-6">
              <h2 className="text-base font-bold text-slate-900">
                Application Receipt
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Reference ID:{' '}
                <span className="font-mono font-semibold">{receipt.id}</span> •
                Submitted {formatDateTime(receipt.submittedAt)} • Resume:{' '}
                {receipt.resumeFilename || receipt.resumeId}
              </p>
              <div className="mt-4">
                <ApplicationTimeline history={receipt.statusHistory} />
              </div>
              <Link
                href="/candidate/applications"
                className="mt-4 inline-block text-xs font-semibold text-brand-700 hover:underline"
              >
                View all applications →
              </Link>
            </div>
          )}

          {applyOpen && (
            <form
              onSubmit={handleApplySubmit}
              className="rounded-xl border-2 border-brand-200 bg-white p-6 shadow-sm"
            >
              <h2 className="text-lg font-bold text-slate-900">
                Submit Application
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Select one of your verified clean resumes and answer any
                employer screening questions.
              </p>

              <div className="mt-4 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-800">
                    Select Resume *
                  </label>
                  {resumes.filter((r) => r.scanStatus === ResumeScanStatus.CLEAN)
                    .length === 0 ? (
                    <Alert variant="warning" className="mt-2">
                      You have no clean scanned resume yet.{' '}
                      <Link
                        href="/candidate/resume"
                        className="font-semibold underline"
                      >
                        Upload your resume
                      </Link>{' '}
                      first.
                    </Alert>
                  ) : (
                    <select
                      required
                      value={selectedResumeId}
                      onChange={(e) => setSelectedResumeId(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      {resumes
                        .filter((r) => r.scanStatus === ResumeScanStatus.CLEAN)
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.filename} {r.isDefault ? '(Default)' : ''}
                          </option>
                        ))}
                    </select>
                  )}
                </div>

                {job.questions.map((q) => (
                  <div key={q.id}>
                    <label className="block text-sm font-medium text-slate-800">
                      {q.prompt}
                      {q.required && (
                        <span className="ml-1 text-red-600">*</span>
                      )}
                    </label>
                    {q.type === 'textarea' ? (
                      <textarea
                        required={q.required}
                        rows={3}
                        value={String(answers[q.id] ?? '')}
                        onChange={(e) =>
                          setAnswers({ ...answers, [q.id]: e.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    ) : q.type === 'select' ? (
                      <select
                        required={q.required}
                        value={String(answers[q.id] ?? '')}
                        onChange={(e) =>
                          setAnswers({ ...answers, [q.id]: e.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="">Select...</option>
                        {(q.options || []).map((o) => (
                          <option key={o} value={o}>
                            {o}
                          </option>
                        ))}
                      </select>
                    ) : q.type === 'boolean' ? (
                      <select
                        required={q.required}
                        value={
                          answers[q.id] === undefined
                            ? ''
                            : String(answers[q.id])
                        }
                        onChange={(e) =>
                          setAnswers({
                            ...answers,
                            [q.id]: e.target.value === 'true',
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="">Select...</option>
                        <option value="true">Yes</option>
                        <option value="false">No</option>
                      </select>
                    ) : (
                      <input
                        type={q.type === 'number' ? 'number' : 'text'}
                        required={q.required}
                        value={String(answers[q.id] ?? '')}
                        onChange={(e) =>
                          setAnswers({
                            ...answers,
                            [q.id]:
                              q.type === 'number'
                                ? Number(e.target.value)
                                : e.target.value,
                          })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    )}
                  </div>
                ))}

                <div className="flex gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={submittingApp || !selectedResumeId}
                    className="rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                  >
                    {submittingApp ? 'Submitting...' : 'Confirm Application'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setApplyOpen(false)}
                    className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </form>
          )}

          {reportOpen && (
            <form
              onSubmit={handleReportSubmit}
              className="rounded-xl border border-red-200 bg-red-50/40 p-6"
            >
              <h2 className="text-base font-bold text-slate-900">
                Report Suspicious or Prohibited Job
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Reports are private between you and platform trust/safety
                moderators.
              </p>
              <div className="mt-4 space-y-3">
                <select
                  value={reportReason}
                  onChange={(e) =>
                    setReportReason(e.target.value as JobReportReason)
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {Object.values(JobReportReason).map((r) => (
                    <option key={r} value={r}>
                      {r.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
                <textarea
                  required
                  minLength={10}
                  rows={3}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  placeholder="Describe why you are reporting this listing (min 10 chars)..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={submittingReport}
                    className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    {submittingReport ? 'Submitting...' : 'Submit Report'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportOpen(false)}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Job Description
              </h2>
              <div
                className="prose prose-sm mt-3 max-w-none text-slate-700"
                dangerouslySetInnerHTML={{ __html: job.description }}
              />
            </div>

            {job.responsibilities && (
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Responsibilities
                </h2>
                <div
                  className="prose prose-sm mt-3 max-w-none text-slate-700"
                  dangerouslySetInnerHTML={{ __html: job.responsibilities }}
                />
              </div>
            )}

            {job.requirements && (
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Requirements
                </h2>
                <div
                  className="prose prose-sm mt-3 max-w-none text-slate-700"
                  dangerouslySetInnerHTML={{ __html: job.requirements }}
                />
              </div>
            )}

            {job.benefits && (
              <div>
                <h2 className="text-lg font-bold text-slate-900">Benefits</h2>
                <div
                  className="prose prose-sm mt-3 max-w-none text-slate-700"
                  dangerouslySetInnerHTML={{ __html: job.benefits }}
                />
              </div>
            )}

            {job.workingConditions &&
              Object.values(job.workingConditions).some(Boolean) && (
                <div className="border-t border-slate-100 pt-5">
                  <h2 className="text-lg font-bold text-slate-900">
                    Working Conditions
                  </h2>
                  <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
                    {job.workingConditions.shifts && (
                      <div>
                        <dt className="text-xs text-slate-500">Shifts</dt>
                        <dd className="font-medium text-slate-900">
                          {job.workingConditions.shifts}
                        </dd>
                      </div>
                    )}
                    {job.workingConditions.hoursPerWeek && (
                      <div>
                        <dt className="text-xs text-slate-500">
                          Hours per week
                        </dt>
                        <dd className="font-medium text-slate-900">
                          {job.workingConditions.hoursPerWeek} hrs
                        </dd>
                      </div>
                    )}
                    {job.workingConditions.timezone && (
                      <div>
                        <dt className="text-xs text-slate-500">Time zone</dt>
                        <dd className="font-medium text-slate-900">
                          {job.workingConditions.timezone}
                        </dd>
                      </div>
                    )}
                    {job.workingConditions.probationPeriod && (
                      <div>
                        <dt className="text-xs text-slate-500">Probation</dt>
                        <dd className="font-medium text-slate-900">
                          {job.workingConditions.probationPeriod}
                        </dd>
                      </div>
                    )}
                    {job.workingConditions.joiningDate && (
                      <div>
                        <dt className="text-xs text-slate-500">
                          Target joining
                        </dt>
                        <dd className="font-medium text-slate-900">
                          {job.workingConditions.joiningDate}
                        </dd>
                      </div>
                    )}
                    {job.workingConditions.travelRequirement && (
                      <div>
                        <dt className="text-xs text-slate-500">Travel</dt>
                        <dd className="font-medium text-slate-900">
                          {job.workingConditions.travelRequirement}
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>
              )}
          </div>
        </div>

        <aside className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900">Role Summary</h3>
            <dl className="mt-3 space-y-2.5 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Posted</dt>
                <dd className="font-medium text-slate-900">
                  {formatDateOnly(job.publishedAt)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500">Deadline</dt>
                <dd className="font-medium text-slate-900">
                  {job.deadline
                    ? `${formatDateOnly(job.deadline)}${job.deadlineTimezone ? ` (${job.deadlineTimezone})` : ''}`
                    : 'Open'}
                </dd>
              </div>
              {job.educationRequirement && (
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Education</dt>
                  <dd className="font-medium text-slate-900">
                    {job.educationRequirement}
                  </dd>
                </div>
              )}
              {job.department && (
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Department</dt>
                  <dd className="font-medium text-slate-900">
                    {job.department}
                  </dd>
                </div>
              )}
            </dl>

            {(job.requiredSkills?.length > 0 || job.skills.length > 0) && (
              <div className="mt-4 border-t border-slate-100 pt-4">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Required Skills
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {(job.requiredSkills?.length
                    ? job.requiredSkills
                    : job.skills
                  ).map((s) => (
                    <span
                      key={s}
                      className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-800"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {job.preferredSkills?.length > 0 && (
              <div className="mt-4 border-t border-slate-100 pt-4">
                <p className="text-xs font-semibold uppercase text-slate-500">
                  Preferred Skills
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {job.preferredSkills.map((s) => (
                    <span
                      key={s}
                      className="rounded-full border border-slate-200 px-2.5 py-0.5 text-xs text-slate-700"
                    >
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900">
              About {job.company.name}
            </h3>
            <p className="mt-2 text-xs text-slate-600">
              View company profile and other published vacancies.
            </p>
            <Link
              href={`/companies/${job.company.slug}`}
              className="mt-3 inline-block text-sm font-semibold text-brand-600 hover:underline"
            >
              Visit company page →
            </Link>
          </div>
        </aside>
      </div>

      {companyOtherJobs.length > 0 && (
        <section className="mt-12 border-t border-slate-200 pt-8">
          <h2 className="text-xl font-bold text-slate-900">
            Other Vacancies at {job.company.name}
          </h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {companyOtherJobs.map((cj) => (
              <JobCard key={cj.id} job={cj} />
            ))}
          </div>
        </section>
      )}

      {similarJobs.length > 0 && (
        <section className="mt-12 border-t border-slate-200 pt-8">
          <h2 className="text-xl font-bold text-slate-900">Similar Jobs</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {similarJobs.map((sj) => (
              <JobCard key={sj.id} job={sj} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
