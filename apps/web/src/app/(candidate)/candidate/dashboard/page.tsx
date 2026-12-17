'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  CandidateApplicationDto,
  CandidateProfileDto,
  JobAlertDto,
  PublicJobCardDto,
} from '@job-portal/shared';
import { apiGet, apiGetWithMeta } from '@/lib/api-client';
import { PageHeader } from '@/components/layout/public-layout';
import { StatCard } from '@/components/ui/data-display';
import { LoadingSkeleton } from '@/components/ui/feedback';
import { StatusBadge } from '@/components/ui/status-badge';
import { JobCard } from '@/components/recruitment/job-card';

export default function CandidateDashboardPage() {
  const [profile, setProfile] = useState<CandidateProfileDto | null>(null);
  const [applications, setApplications] = useState<CandidateApplicationDto[]>(
    [],
  );
  const [savedCount, setSavedCount] = useState(0);
  const [alerts, setAlerts] = useState<JobAlertDto[]>([]);
  const [recentJobs, setRecentJobs] = useState<PublicJobCardDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const [prof, apps, saved, al, jobs] = await Promise.all([
          apiGet<CandidateProfileDto>('/candidate/profile'),
          apiGetWithMeta<CandidateApplicationDto[]>(
            '/candidate/applications?limit=5',
          ),
          apiGet<unknown[]>('/candidate/saved-jobs'),
          apiGet<JobAlertDto[]>('/candidate/job-alerts'),
          apiGet<PublicJobCardDto[]>('/jobs?limit=4&sort=newest'),
        ]);
        setProfile(prof);
        setApplications(apps.data || []);
        setSavedCount(saved.length);
        setAlerts(al || []);
        setRecentJobs(jobs || []);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <LoadingSkeleton rows={4} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Candidate Dashboard"
        description="Track your profile completeness, active applications, saved vacancies, and job alerts."
        actions={
          <Link
            href="/jobs"
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            Find Jobs
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Profile Completeness"
          value={`${profile?.completenessScore ?? 0}%`}
          hint="Headline, verified contact, resume & skills"
        />
        <StatCard label="Recent Applications" value={applications.length} />
        <StatCard label="Saved Jobs" value={savedCount} />
        <StatCard
          label="Active Job Alerts"
          value={alerts.filter((a) => a.active).length}
        />
      </div>

      {profile?.completenessChecklist &&
        profile.completenessChecklist.length > 0 && (
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-900">
                Profile Completeness Checklist ({profile.completenessScore}%)
              </h2>
              <div className="h-2 w-40 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-brand-600 transition-all"
                  style={{ width: `${profile.completenessScore}%` }}
                />
              </div>
            </div>
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {profile.completenessChecklist.map((item) => (
                <Link
                  key={item.key}
                  href={item.href}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs transition ${
                    item.completed
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-brand-300'
                  }`}
                >
                  <span>{item.label}</span>
                  <span className="font-semibold">
                    {item.completed ? 'Done' : 'Add →'}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            Recent Application Updates
          </h2>
          <Link
            href="/candidate/applications"
            className="text-xs font-semibold text-brand-600 hover:underline"
          >
            View all →
          </Link>
        </div>
        {applications.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600">
            No applications submitted yet.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-slate-100">
            {applications.map((a) => (
              <div
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
              >
                <div>
                  <p className="font-semibold text-slate-900">{a.jobTitle}</p>
                  <p className="text-xs text-slate-500">{a.companyName}</p>
                </div>
                <StatusBadge status={a.status} />
              </div>
            ))}
          </div>
        )}
      </section>

      {recentJobs.length > 0 && (
        <section>
          <h2 className="mb-3 text-base font-bold text-slate-900">
            Latest Published Openings
          </h2>
          <div className="grid gap-4 md:grid-cols-2">
            {recentJobs.map((j) => (
              <JobCard key={j.id} job={j} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
