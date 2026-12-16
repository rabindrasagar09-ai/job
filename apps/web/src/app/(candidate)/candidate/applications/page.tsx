'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ApplicationStatus, CandidateApplicationDto } from '@job-portal/shared';
import { apiGetWithMeta, apiRequest, ApiClientError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { useToast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/public-layout';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState, LoadingSkeleton } from '@/components/ui/feedback';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Pagination } from '@/components/ui/pagination';
import {
  ApplicationTimeline,
  InterviewCard,
} from '@/components/recruitment/ats-components';

export default function CandidateApplicationsPage() {
  const { pushToast } = useToast();
  const [items, setItems] = useState<CandidateApplicationDto[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [withdrawTargetId, setWithdrawTargetId] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiGetWithMeta<CandidateApplicationDto[]>(
        `/candidate/applications?page=${page}&limit=20`,
      );
      setItems(res.data || []);
      setTotalPages(res.meta.totalPages ?? 1);
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    void load();
  }, [load]);

  const confirmWithdraw = async () => {
    if (!withdrawTargetId) return;
    try {
      setWithdrawing(true);
      await apiRequest(`/applications/${withdrawTargetId}/withdraw`, {
        method: 'POST',
      });
      pushToast({ variant: 'success', title: 'Application withdrawn' });
      setWithdrawTargetId(null);
      await load();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Cannot withdraw',
        description:
          err instanceof ApiClientError ? err.message : 'Please try again.',
      });
    } finally {
      setWithdrawing(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Applications"
        description="Track submitted applications, status timelines, and scheduled interviews."
      />

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No applications yet"
          description="Browse published jobs and submit your first application."
          action={
            <Link
              href="/jobs"
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Find Jobs
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {items.map((app) => {
            const canWithdraw =
              app.status !== ApplicationStatus.WITHDRAWN &&
              app.status !== ApplicationStatus.HIRED &&
              app.status !== ApplicationStatus.REJECTED;
            return (
              <div
                key={app.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <Link
                      href={`/jobs/${app.jobSlug}`}
                      className="text-base font-bold text-slate-900 hover:text-brand-600"
                    >
                      {app.jobTitle}
                    </Link>
                    <p className="text-sm text-slate-600">
                      {app.companyName} • Applied{' '}
                      {formatDateTime(app.submittedAt)}
                    </p>
                    {app.resumeFilename && (
                      <p className="mt-1 text-xs text-slate-500">
                        Resume: {app.resumeFilename}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={app.status} />
                    {canWithdraw && (
                      <button
                        type="button"
                        onClick={() => setWithdrawTargetId(app.id)}
                        className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Withdraw
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-4 border-t border-slate-100 pt-4">
                  <p className="mb-2 text-xs font-semibold uppercase text-slate-500">
                    Status Timeline
                  </p>
                  <ApplicationTimeline history={app.statusHistory} />
                </div>

                {app.interviews.length > 0 && (
                  <div className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                    <p className="text-xs font-semibold uppercase text-slate-500">
                      Interviews
                    </p>
                    {app.interviews.map((iv) => (
                      <InterviewCard key={iv.id} interview={iv} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
          <Pagination
            page={page}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        </div>
      )}

      <ConfirmDialog
        open={Boolean(withdrawTargetId)}
        title="Withdraw application?"
        description="Withdrawing an application is final and notifies the hiring team."
        confirmLabel="Withdraw Application"
        destructive
        loading={withdrawing}
        onConfirm={() => void confirmWithdraw()}
        onCancel={() => setWithdrawTargetId(null)}
      />
    </div>
  );
}
