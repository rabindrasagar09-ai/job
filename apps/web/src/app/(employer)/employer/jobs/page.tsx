'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { EmployerJobDto, JobStatus } from '@job-portal/shared';
import { apiGetWithMeta, apiRequest, ApiClientError } from '@/lib/api-client';
import { formatDateOnly } from '@/lib/format';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/public-layout';
import { DataTable, FilterBar } from '@/components/ui/data-display';
import { StatusBadge } from '@/components/ui/status-badge';
import { LoadingSkeleton } from '@/components/ui/feedback';
import { Pagination } from '@/components/ui/pagination';

export default function EmployerJobsPage() {
  const { auth } = useAuth();
  const { pushToast } = useToast();
  const companyId = auth?.activeCompanyId;

  const [jobs, setJobs] = useState<EmployerJobDto[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter) params.set('status', statusFilter);
      if (q.trim()) params.set('q', q.trim());
      params.set('page', String(page));
      params.set('limit', '20');
      const res = await apiGetWithMeta<EmployerJobDto[]>(
        `/employer/jobs?${params.toString()}`,
        { companyId },
      );
      setJobs(res.data || []);
      setTotalPages(res.meta.totalPages ?? 1);
    } finally {
      setLoading(false);
    }
  }, [companyId, statusFilter, q, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const triggerAction = async (
    jobId: string,
    action: 'pause' | 'resume' | 'close' | 'archive' | 'submit',
  ) => {
    if (!companyId) return;
    try {
      await apiRequest(`/jobs/${jobId}/${action}`, {
        method: 'POST',
        companyId,
      });
      pushToast({ variant: 'success', title: `Job ${action} completed` });
      await load();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Action failed',
        description:
          err instanceof ApiClientError ? err.message : 'Check job status.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Company Jobs"
        description="Manage tenant-scoped job drafts, moderation submissions, and live vacancies."
        actions={
          <Link
            href="/employer/jobs/create"
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            + Create Job
          </Link>
        }
      />

      <FilterBar
        onClear={() => {
          setQ('');
          setStatusFilter('');
          setPage(1);
        }}
      >
        <input
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Filter by title..."
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All statuses</option>
          {Object.values(JobStatus).map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </FilterBar>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <>
          <DataTable
            rows={jobs}
            rowKey={(j) => j.id}
            emptyTitle="No company jobs found"
            emptyDescription="Create your first job posting using the eight-step wizard."
            columns={[
              {
                key: 'title',
                header: 'Title',
                render: (j) => (
                  <div>
                    <Link
                      href={`/employer/jobs/${j.id}/edit`}
                      className="font-semibold text-slate-900 hover:text-brand-600"
                    >
                      {j.title}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {j.workMode} • {j.employmentType.replace(/_/g, ' ')}
                    </p>
                  </div>
                ),
              },
              {
                key: 'status',
                header: 'Status',
                render: (j) => <StatusBadge status={j.status} />,
              },
              {
                key: 'applicants',
                header: 'Applicants',
                render: (j) => (
                  <Link
                    href={`/employer/jobs/${j.id}/applications`}
                    className="font-semibold text-brand-600 hover:underline"
                  >
                    {j.applicantCount ?? 0} applicant(s)
                  </Link>
                ),
              },
              {
                key: 'dates',
                header: 'Created / Expiry',
                render: (j) => (
                  <span className="text-xs text-slate-600">
                    {formatDateOnly(j.createdAt)} /{' '}
                    {j.expiresAt ? formatDateOnly(j.expiresAt) : 'None'}
                  </span>
                ),
              },
              {
                key: 'actions',
                header: 'Actions',
                render: (j) => (
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    <Link
                      href={`/employer/jobs/${j.id}/edit`}
                      className="rounded border border-slate-300 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50"
                    >
                      Edit
                    </Link>
                    {j.status === JobStatus.DRAFT && (
                      <button
                        type="button"
                        onClick={() => void triggerAction(j.id, 'submit')}
                        className="rounded bg-brand-600 px-2.5 py-1 font-medium text-white"
                      >
                        Submit
                      </button>
                    )}
                    {j.status === JobStatus.PUBLISHED && (
                      <button
                        type="button"
                        onClick={() => void triggerAction(j.id, 'pause')}
                        className="rounded border border-amber-300 px-2.5 py-1 font-medium text-amber-800"
                      >
                        Pause
                      </button>
                    )}
                    {j.status === JobStatus.PAUSED && (
                      <button
                        type="button"
                        onClick={() => void triggerAction(j.id, 'resume')}
                        className="rounded border border-emerald-300 px-2.5 py-1 font-medium text-emerald-800"
                      >
                        Resume
                      </button>
                    )}
                    {(j.status === JobStatus.PUBLISHED ||
                      j.status === JobStatus.PAUSED) && (
                      <button
                        type="button"
                        onClick={() => void triggerAction(j.id, 'close')}
                        className="rounded border border-slate-300 px-2.5 py-1 font-medium text-slate-700"
                      >
                        Close
                      </button>
                    )}
                    {j.status !== JobStatus.ARCHIVED && (
                      <button
                        type="button"
                        onClick={() => void triggerAction(j.id, 'archive')}
                        className="rounded border border-slate-200 px-2.5 py-1 text-slate-500"
                      >
                        Archive
                      </button>
                    )}
                  </div>
                ),
              },
            ]}
          />
          <Pagination
            page={page}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}
