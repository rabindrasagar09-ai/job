'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { EmployerJobDto, JobStatusHistoryDto } from '@job-portal/shared';
import { apiGet } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { useAuth } from '@/components/providers/auth-provider';
import { PageHeader } from '@/components/layout/public-layout';
import { LoadingSkeleton } from '@/components/ui/feedback';
import { Alert } from '@/components/ui/alert';
import { StatusBadge } from '@/components/ui/status-badge';
import { JobWizard } from '@/components/recruitment/job-wizard';

export default function EditJobPage() {
  const params = useParams<{ id: string }>();
  const { auth } = useAuth();
  const companyId = auth?.activeCompanyId;
  const [job, setJob] = useState<EmployerJobDto | null>(null);
  const [history, setHistory] = useState<JobStatusHistoryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!companyId) return;
    Promise.all([
      apiGet<EmployerJobDto>(`/employer/jobs/${params.id}`, { companyId }),
      apiGet<JobStatusHistoryDto[]>(`/jobs/${params.id}/history`, {
        companyId,
      }).catch(() => []),
    ])
      .then(([j, h]) => {
        setJob(j);
        setHistory(h);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Not found'))
      .finally(() => setLoading(false));
  }, [companyId, params.id]);

  if (loading) return <LoadingSkeleton rows={4} />;
  if (error || !job) {
    return (
      <Alert variant="error" title="Job unavailable">
        {error || 'Job not found in your active company.'}
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Edit: ${job.title}`}
        description="Material edits to published jobs may trigger re-moderation per platform policy."
        breadcrumbs={[
          { label: 'Employer', href: '/employer/dashboard' },
          { label: 'Jobs', href: '/employer/jobs' },
          { label: 'Edit' },
        ]}
      />
      <JobWizard existingJob={job} />

      {history.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">
            Lifecycle Status History
          </h2>
          <ul className="mt-3 space-y-2 text-xs">
            {history.map((h) => (
              <li
                key={h.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2"
              >
                <div className="flex items-center gap-2">
                  {h.fromStatus && <StatusBadge status={h.fromStatus} />}
                  <span>→</span>
                  <StatusBadge status={h.toStatus} />
                  {h.reason && (
                    <span className="text-slate-700">({h.reason})</span>
                  )}
                </div>
                <span className="text-slate-500">
                  {formatDateTime(h.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
