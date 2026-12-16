'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { InterviewDto, InterviewStatus } from '@job-portal/shared';
import { apiGet, apiRequest, ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/public-layout';
import { EmptyState, LoadingSkeleton } from '@/components/ui/feedback';
import { InterviewCard } from '@/components/recruitment/ats-components';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { DatePicker, TextField } from '@/components/ui/forms';

export default function EmployerInterviewsPage() {
  const { auth } = useAuth();
  const { pushToast } = useToast();
  const companyId = auth?.activeCompanyId;

  const [interviews, setInterviews] = useState<InterviewDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [rescheduleTarget, setRescheduleTarget] = useState<InterviewDto | null>(
    null,
  );
  const [newStartAt, setNewStartAt] = useState('');
  const [newTimezone, setNewTimezone] = useState('Asia/Kolkata');

  const [cancelTarget, setCancelTarget] = useState<InterviewDto | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const load = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    try {
      setInterviews(
        await apiGet<InterviewDto[]>('/employer/interviews', { companyId }),
      );
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleComplete = async (id: string) => {
    if (!companyId) return;
    try {
      await apiRequest(`/interviews/${id}/complete`, {
        method: 'POST',
        companyId,
      });
      await load();
      pushToast({ variant: 'success', title: 'Interview marked completed' });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Failed',
        description:
          err instanceof ApiClientError ? err.message : 'Check status.',
      });
    }
  };

  const handleReschedule = async () => {
    if (!companyId || !rescheduleTarget || !newStartAt) return;
    try {
      await apiRequest(`/interviews/${rescheduleTarget.id}/reschedule`, {
        method: 'POST',
        companyId,
        body: {
          startAt: new Date(newStartAt).toISOString(),
          timezone: newTimezone,
        },
      });
      setRescheduleTarget(null);
      await load();
      pushToast({
        variant: 'success',
        title: 'Interview rescheduled & reminders updated',
      });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Reschedule failed',
        description:
          err instanceof ApiClientError ? err.message : 'Check inputs.',
      });
    }
  };

  const handleCancel = async () => {
    if (!companyId || !cancelTarget) return;
    try {
      await apiRequest(`/interviews/${cancelTarget.id}/cancel`, {
        method: 'POST',
        companyId,
        body: { reason: cancelReason || 'Cancelled by recruiter' },
      });
      setCancelTarget(null);
      setCancelReason('');
      await load();
      pushToast({ variant: 'success', title: 'Interview cancelled' });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Cancel failed',
        description:
          err instanceof ApiClientError ? err.message : 'Check status.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Interviews"
        description="Timezone-aware interview schedule and lifecycle management."
      />

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : interviews.length === 0 ? (
        <EmptyState
          title="No interviews scheduled"
          description="Schedule interviews directly from any job's applicant pipeline."
        />
      ) : (
        <div className="space-y-3">
          {interviews.map((iv) => {
            const active =
              iv.status === InterviewStatus.SCHEDULED ||
              iv.status === InterviewStatus.RESCHEDULED;
            return (
              <InterviewCard
                key={iv.id}
                interview={iv}
                actions={
                  active ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setRescheduleTarget(iv);
                          setNewTimezone(iv.timezone);
                        }}
                        className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Reschedule
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleComplete(iv.id)}
                        className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white"
                      >
                        Mark Completed
                      </button>
                      <button
                        type="button"
                        onClick={() => setCancelTarget(iv)}
                        className="rounded-lg border border-red-200 px-3 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        Cancel
                      </button>
                    </>
                  ) : null
                }
              />
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(rescheduleTarget)}
        title="Reschedule Interview"
        description="Old reminder tasks will be cancelled and new timezone-aware reminders scheduled."
        confirmLabel="Confirm Reschedule"
        onConfirm={() => void handleReschedule()}
        onCancel={() => setRescheduleTarget(null)}
      >
        <div className="space-y-3">
          <DatePicker
            label="New Start Time"
            required
            includeTime
            value={newStartAt}
            onChange={setNewStartAt}
          />
          <TextField
            label="Timezone"
            required
            value={newTimezone}
            onChange={(e) => setNewTimezone(e.target.value)}
          />
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Cancel Interview?"
        description="Participants will be notified of the cancellation."
        confirmLabel="Cancel Interview"
        destructive
        onConfirm={() => void handleCancel()}
        onCancel={() => setCancelTarget(null)}
      >
        <TextField
          label="Cancellation Reason"
          required
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
        />
      </ConfirmDialog>
    </div>
  );
}
