'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CompanyVerificationStatus } from '@job-portal/shared';
import { apiGet, apiGetWithMeta, apiRequest, ApiClientError } from '@/lib/api-client';
import { useToast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/public-layout';
import { FilterBar } from '@/components/ui/data-display';
import { EmptyState, LoadingSkeleton } from '@/components/ui/feedback';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { TextField } from '@/components/ui/forms';
import {
  AdminCompanyItem,
  VerificationReview,
} from '@/components/admin/admin-components';

export default function AdminCompaniesPage() {
  const { pushToast } = useToast();
  const [statusFilter, setStatusFilter] = useState<string>(
    CompanyVerificationStatus.PENDING,
  );
  const [companies, setCompanies] = useState<AdminCompanyItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [reviewTarget, setReviewTarget] = useState<{
    companyId: string;
    decision: CompanyVerificationStatus;
  } | null>(null);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = statusFilter ? `?status=${statusFilter}` : '';
      const res = await apiGetWithMeta<AdminCompanyItem[]>(
        `/admin/companies${qs}`,
      );
      setCompanies(res.data || []);
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleDownloadDoc = async (companyId: string, docId: string) => {
    try {
      const res = await apiGet<{ downloadUrl: string }>(
        `/admin/companies/${companyId}/documents/${docId}/download`,
      );
      window.open(res.downloadUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Cannot open document',
        description:
          err instanceof ApiClientError ? err.message : 'Check S3 storage.',
      });
    }
  };

  const submitReview = async (
    companyId: string,
    decision: CompanyVerificationStatus,
    reviewReason?: string,
  ) => {
    try {
      await apiRequest(`/admin/companies/${companyId}/review`, {
        method: 'POST',
        body: { decision, reason: reviewReason },
      });
      setReviewTarget(null);
      setReason('');
      await load();
      pushToast({
        variant: 'success',
        title: `Verification ${decision}`,
      });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Review failed',
        description:
          err instanceof ApiClientError ? err.message : 'Provide a reason.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Company Verification Queue"
        description="Review private verification documents and approve, reject, or request additional information."
      />

      <FilterBar>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All verification states</option>
          {Object.values(CompanyVerificationStatus).map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
      </FilterBar>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : companies.length === 0 ? (
        <EmptyState
          title="Verification queue is empty"
          description="No companies match the selected verification status."
        />
      ) : (
        <div className="space-y-4">
          {companies.map((c) => (
            <VerificationReview
              key={c.id}
              company={c}
              onDownloadDoc={(cid, did) => void handleDownloadDoc(cid, did)}
              onApprove={(cid) =>
                void submitReview(cid, CompanyVerificationStatus.APPROVED)
              }
              onRequestInfo={(cid) =>
                setReviewTarget({
                  companyId: cid,
                  decision: CompanyVerificationStatus.INFO_REQUESTED,
                })
              }
              onReject={(cid) =>
                setReviewTarget({
                  companyId: cid,
                  decision: CompanyVerificationStatus.REJECTED,
                })
              }
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(reviewTarget)}
        title="Provide Review Reason"
        description="The company owner will be notified of this decision and reason."
        confirmLabel="Submit Decision"
        destructive={reviewTarget?.decision === CompanyVerificationStatus.REJECTED}
        onConfirm={() => {
          if (reviewTarget) {
            void submitReview(
              reviewTarget.companyId,
              reviewTarget.decision,
              reason,
            );
          }
        }}
        onCancel={() => setReviewTarget(null)}
      >
        <TextField
          label="Reason"
          required
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </ConfirmDialog>
    </div>
  );
}
