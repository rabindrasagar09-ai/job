'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { JobStatus, JobStatusHistoryDto } from '@job-portal/shared';
import { apiGet, apiGetWithMeta, apiRequest, ApiClientError } from '@/lib/api-client';
import { useToast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/public-layout';
import { FilterBar } from '@/components/ui/data-display';
import { EmptyState, LoadingSkeleton } from '@/components/ui/feedback';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { TextField } from '@/components/ui/forms';
import {
  AdminJobQueueItem,
  ModerationQueue,
} from '@/components/admin/admin-components';

export default function AdminJobsModerationPage() {
  const { pushToast } = useToast();
  const [statusFilter, setStatusFilter] = useState<string>(JobStatus.PENDING);
  const [jobs, setJobs] = useState<AdminJobQueueItem[]>([]);
  const [histories, setHistories] = useState<
    Record<string, JobStatusHistoryDto[]>
  >({});
  const [loading, setLoading] = useState(true);

  const [reasonDialog, setReasonDialog] = useState<{
    jobId: string;
    action: 'reject' | 'request-changes';
  } | null>(null);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      const res = await apiGetWithMeta<AdminJobQueueItem[]>(`/admin/jobs${qs}`);
      setJobs(res.data || []);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleAction = async (
    jobId: string,
    action: 'approve' | 'reject' | 'request-changes',
    actionReason?: string,
  ) => {
    try {
      await apiRequest(`/admin/jobs/${jobId}/${action}`, {
        method: 'POST',
        body: { reason: actionReason },
      });
      setReasonDialog(null);
      setReason('');
      await load();
      pushToast({ variant: 'success', title: `Job ${action} completed` });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Moderation failed',
        description:
          err instanceof ApiClientError ? err.message : 'Provide a reason.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Job Moderation Queue"
        description="Inspect submitted jobs and approve, request changes, or reject with an audited reason."
      />

      <FilterBar>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All job states</option>
          {Object.values(JobStatus).map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </FilterBar>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : jobs.length === 0 ? (
        <EmptyState
          title="No jobs in this moderation queue"
          description="Submitted jobs awaiting review will appear here."
        />
      ) : (
        <ModerationQueue
          jobs={jobs}
          histories={histories}
          onLoadHistory={async (id) => {
            const list = await apiGet<JobStatusHistoryDto[]>(
              `/admin/jobs/${id}/history`,
            );
            setHistories((prev) => ({ ...prev, [id]: list }));
          }}
          onApprove={(id) => void handleAction(id, 'approve')}
          onRequestChanges={(id) =>
            setReasonDialog({ jobId: id, action: 'request-changes' })
          }
          onReject={(id) => setReasonDialog({ jobId: id, action: 'reject' })}
        />
      )}

      <ConfirmDialog
        open={Boolean(reasonDialog)}
        title={
          reasonDialog?.action === 'reject'
            ? 'Reject Job Posting'
            : 'Request Changes on Job'
        }
        description="Explain why this listing cannot be published yet."
        confirmLabel="Submit"
        destructive={reasonDialog?.action === 'reject'}
        onConfirm={() => {
          if (reasonDialog) {
            void handleAction(
              reasonDialog.jobId,
              reasonDialog.action,
              reason,
            );
          }
        }}
        onCancel={() => setReasonDialog(null)}
      >
        <TextField
          label="Moderation Reason"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </ConfirmDialog>
    </div>
  );
}
