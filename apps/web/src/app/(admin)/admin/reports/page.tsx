'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { JobReportDto, JobReportStatus } from '@job-portal/shared';
import { apiGetWithMeta, apiRequest, ApiClientError } from '@/lib/api-client';
import { useToast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/public-layout';
import { FilterBar } from '@/components/ui/data-display';
import { EmptyState, LoadingSkeleton } from '@/components/ui/feedback';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { TextField } from '@/components/ui/forms';
import { ReportDetail } from '@/components/admin/admin-components';

export default function AdminReportsPage() {
  const { pushToast } = useToast();
  const [statusFilter, setStatusFilter] = useState<string>(
    JobReportStatus.OPEN,
  );
  const [reports, setReports] = useState<JobReportDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [pendingDecision, setPendingDecision] = useState<{
    reportId: string;
    decision: 'retain' | 'hide' | 'request_changes' | 'escalate';
  } | null>(null);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      const res = await apiGetWithMeta<JobReportDto[]>(
        `/admin/reports/jobs${qs}`,
      );
      setReports(res.data || []);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleConfirm = async () => {
    if (!pendingDecision) return;
    try {
      await apiRequest(
        `/admin/reports/jobs/${pendingDecision.reportId}/resolve`,
        {
          method: 'POST',
          body: { decision: pendingDecision.decision, reason },
        },
      );
      setPendingDecision(null);
      setReason('');
      await load();
      pushToast({ variant: 'success', title: 'Report decision recorded' });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Resolution failed',
        description:
          err instanceof ApiClientError ? err.message : 'Provide a reason.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Job Reports & Trust/Safety"
        description="Review private abuse/scam reports and retain, hide, request changes, or escalate listings."
      />

      <FilterBar>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All statuses</option>
          {Object.values(JobReportStatus).map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
      </FilterBar>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : reports.length === 0 ? (
        <EmptyState
          title="No reports in this queue"
          description="Submitted trust & safety reports will appear here."
        />
      ) : (
        <div className="space-y-4">
          {reports.map((r) => (
            <ReportDetail
              key={r.id}
              report={r}
              onResolve={(reportId, decision) =>
                setPendingDecision({ reportId, decision })
              }
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingDecision)}
        title="Confirm Trust & Safety Decision"
        description={`Decision: ${pendingDecision?.decision.replace(/_/g, ' ')}. Reporter identity remains private.`}
        confirmLabel="Record Decision"
        destructive={pendingDecision?.decision === 'hide'}
        onConfirm={() => void handleConfirm()}
        onCancel={() => setPendingDecision(null)}
      >
        <TextField
          label="Decision Reason"
          required
          minLength={4}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </ConfirmDialog>
    </div>
  );
}
