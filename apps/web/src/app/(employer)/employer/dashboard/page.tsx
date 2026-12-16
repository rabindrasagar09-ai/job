'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { EmployerApplicationDto, InterviewDto } from '@job-portal/shared';
import { apiGet, apiGetWithMeta } from '@/lib/api-client';
import { useAuth } from '@/components/providers/auth-provider';
import { PageHeader } from '@/components/layout/public-layout';
import { StatCard } from '@/components/ui/data-display';
import { EmptyState, LoadingSkeleton } from '@/components/ui/feedback';
import { StatusBadge } from '@/components/ui/status-badge';
import { formatDateTime } from '@/lib/format';

interface EmployerMetrics {
  jobsByState: Record<string, number>;
  totalJobs: number;
  totalJobViews: number;
  totalApplications: number;
  shortlistedCount: number;
  hiredCount: number;
  upcomingInterviews: number;
}

export default function EmployerDashboardPage() {
  const { auth } = useAuth();
  const [metrics, setMetrics] = useState<EmployerMetrics | null>(null);
  const [recentApps, setRecentApps] = useState<EmployerApplicationDto[]>([]);
  const [interviews, setInterviews] = useState<InterviewDto[]>([]);
  const [loading, setLoading] = useState(true);

  const hasCompany = (auth?.memberships.length ?? 0) > 0;

  useEffect(() => {
    if (!hasCompany) {
      setLoading(false);
      return;
    }
    (async () => {
      try {
        setLoading(true);
        const [m, apps, ivs] = await Promise.all([
          apiGet<EmployerMetrics>('/employer/analytics'),
          apiGetWithMeta<EmployerApplicationDto[]>(
            '/employer/applications?limit=5',
          ),
          apiGet<InterviewDto[]>('/employer/interviews'),
        ]);
        setMetrics(m);
        setRecentApps(apps.data || []);
        setInterviews((ivs || []).slice(0, 5));
      } finally {
        setLoading(false);
      }
    })();
  }, [hasCompany, auth?.activeCompanyId]);

  if (loading) return <LoadingSkeleton rows={4} />;

  if (!hasCompany) {
    return (
      <EmptyState
        title="Create your company workspace"
        description="You do not belong to a company yet. Complete company onboarding to post jobs and invite recruiters."
        action={
          <Link
            href="/employer/company"
            className="rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
          >
            Create Your Company
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Employer Dashboard"
        description="Tenant-scoped overview of vacancies, applicants, and upcoming interviews."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/employer/jobs/create"
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Create a Job
            </Link>
            <Link
              href="/employer/jobs"
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              View Jobs
            </Link>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Jobs"
          value={metrics?.totalJobs ?? 0}
          hint={`Published: ${metrics?.jobsByState?.published ?? 0} • Pending: ${metrics?.jobsByState?.pending ?? 0}`}
        />
        <StatCard label="Job Views" value={metrics?.totalJobViews ?? 0} />
        <StatCard
          label="Total Applications"
          value={metrics?.totalApplications ?? 0}
          hint={`Shortlisted: ${metrics?.shortlistedCount ?? 0} • Hired: ${metrics?.hiredCount ?? 0}`}
        />
        <StatCard
          label="Upcoming Interviews"
          value={metrics?.upcomingInterviews ?? 0}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Recent Applicants
            </h2>
            <Link
              href="/employer/jobs"
              className="text-xs font-semibold text-brand-600 hover:underline"
            >
              Manage pipelines →
            </Link>
          </div>
          {recentApps.length === 0 ? (
            <p className="mt-4 text-sm text-slate-600">
              No applications received yet.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {recentApps.map((app) => (
                <div
                  key={app.id}
                  className="flex items-center justify-between gap-2 py-3 text-sm"
                >
                  <div>
                    <Link
                      href={`/employer/jobs/${app.jobId}/applications`}
                      className="font-semibold text-slate-900 hover:text-brand-600"
                    >
                      {app.candidateName}
                    </Link>
                    <p className="text-xs text-slate-500">{app.jobTitle}</p>
                  </div>
                  <StatusBadge status={app.status} />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">
              Scheduled Interviews
            </h2>
            <Link
              href="/employer/interviews"
              className="text-xs font-semibold text-brand-600 hover:underline"
            >
              View all →
            </Link>
          </div>
          {interviews.length === 0 ? (
            <p className="mt-4 text-sm text-slate-600">
              No interviews scheduled.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-slate-100">
              {interviews.map((iv) => (
                <div
                  key={iv.id}
                  className="flex items-center justify-between gap-2 py-3 text-sm"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {iv.candidateName || 'Candidate'} — {iv.jobTitle}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatDateTime(iv.startAt, iv.timezone)} ({iv.timezone})
                    </p>
                  </div>
                  <StatusBadge status={iv.status} />
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
