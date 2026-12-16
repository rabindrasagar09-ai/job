'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import {
  APPLICATION_TRANSITIONS,
  ApplicationNoteDto,
  ApplicationStatus,
  EmployerApplicationDto,
  InterviewMode,
} from '@job-portal/shared';
import { apiGet, apiGetWithMeta, apiRequest, ApiClientError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/public-layout';
import { FilterBar } from '@/components/ui/data-display';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState, LoadingSkeleton } from '@/components/ui/feedback';
import {
  ApplicantCard,
  PipelineBoard,
} from '@/components/recruitment/ats-components';
import { DatePicker, SelectField, TextField } from '@/components/ui/forms';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

export default function EmployerJobApplicationsPage() {
  const params = useParams<{ id: string }>();
  const { auth } = useAuth();
  const { pushToast } = useToast();
  const companyId = auth?.activeCompanyId;

  const [viewMode, setViewMode] = useState<'list' | 'board'>('list');
  const [statusFilter, setStatusFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [confirmStatusOpen, setConfirmStatusOpen] = useState(false);
  const [apps, setApps] = useState<EmployerApplicationDto[]>([]);
  const [selectedApp, setSelectedApp] =
    useState<EmployerApplicationDto | null>(null);
  const [notes, setNotes] = useState<ApplicationNoteDto[]>([]);
  const [newNote, setNewNote] = useState('');
  const [loading, setLoading] = useState(true);

  const [nextStatus, setNextStatus] = useState<ApplicationStatus | ''>('');
  const [statusReason, setStatusReason] = useState('');

  // Interview form state
  const [showSchedule, setShowSchedule] = useState(false);
  const [ivStartAt, setIvStartAt] = useState('');
  const [ivTimezone, setIvTimezone] = useState('Asia/Kolkata');
  const [ivDuration, setIvDuration] = useState('45');
  const [ivMode, setIvMode] = useState<InterviewMode>(InterviewMode.VIDEO);
  const [ivLocation, setIvLocation] = useState('');
  const [ivInterviewers, setIvInterviewers] = useState('');

  const loadApps = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    try {
      const qs = new URLSearchParams({ jobId: params.id, limit: '50' });
      if (statusFilter) qs.set('status', statusFilter);
      if (fromDate) qs.set('fromDate', fromDate);
      if (toDate) qs.set('toDate', toDate);
      const res = await apiGetWithMeta<EmployerApplicationDto[]>(
        `/employer/applications?${qs.toString()}`,
        { companyId },
      );
      setApps(res.data || []);
      if (selectedApp) {
        const updated = res.data.find((a) => a.id === selectedApp.id);
        if (updated) setSelectedApp(updated);
      }
    } finally {
      setLoading(false);
    }
  }, [companyId, params.id, statusFilter, selectedApp]);

  useEffect(() => {
    void loadApps();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [companyId, params.id, statusFilter, fromDate, toDate]);

  const loadNotes = useCallback(
    async (applicationId: string) => {
      if (!companyId) return;
      try {
        const list = await apiGet<ApplicationNoteDto[]>(
          `/applications/${applicationId}/notes`,
          { companyId },
        );
        setNotes(list);
      } catch {
        setNotes([]);
      }
    },
    [companyId],
  );

  const selectApplication = (app: EmployerApplicationDto) => {
    setSelectedApp(app);
    setNextStatus('');
    setStatusReason('');
    void loadNotes(app.id);
  };

  const handleDownloadResume = async (appId: string) => {
    if (!companyId) return;
    try {
      const res = await apiGet<{ downloadUrl: string }>(
        `/employer/applications/${appId}/resume-download`,
        { companyId },
      );
      window.open(res.downloadUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Resume unavailable',
        description:
          err instanceof ApiClientError ? err.message : 'Try again.',
      });
    }
  };

  const handleStatusUpdate = async () => {
    if (!companyId || !selectedApp || !nextStatus) return;
    try {
      await apiRequest(`/applications/${selectedApp.id}/status`, {
        method: 'PATCH',
        companyId,
        body: { status: nextStatus, reason: statusReason || undefined },
      });
      pushToast({ variant: 'success', title: 'Application stage updated' });
      setNextStatus('');
      setStatusReason('');
      await loadApps();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Transition rejected',
        description:
          err instanceof ApiClientError ? err.message : 'Invalid transition.',
      });
    }
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId || !selectedApp || !newNote.trim()) return;
    try {
      await apiRequest(`/applications/${selectedApp.id}/notes`, {
        method: 'POST',
        companyId,
        body: { body: newNote },
      });
      setNewNote('');
      await loadNotes(selectedApp.id);
      pushToast({ variant: 'success', title: 'Private note added' });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Failed to add note',
        description:
          err instanceof ApiClientError ? err.message : 'Check permissions.',
      });
    }
  };

  const handleScheduleInterview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId || !selectedApp) return;
    try {
      await apiRequest(`/applications/${selectedApp.id}/interviews`, {
        method: 'POST',
        companyId,
        body: {
          startAt: new Date(ivStartAt).toISOString(),
          timezone: ivTimezone,
          durationMinutes: Number(ivDuration),
          mode: ivMode,
          meetingUrlOrLocation: ivLocation,
          interviewerNames: ivInterviewers
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        },
      });
      setShowSchedule(false);
      setIvStartAt('');
      setIvLocation('');
      setIvInterviewers('');
      pushToast({
        variant: 'success',
        title: 'Interview scheduled',
        description: 'Participants notified and reminders queued.',
      });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Scheduling failed',
        description:
          err instanceof ApiClientError ? err.message : 'Check date & timezone.',
      });
    }
  };

  const allowedTransitions = selectedApp
    ? APPLICATION_TRANSITIONS[selectedApp.status].filter(
        (s) => s !== ApplicationStatus.WITHDRAWN,
      )
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Applicant Pipeline"
        description="Review applicants, download clean resumes, record private notes, update stages, and schedule interviews."
        breadcrumbs={[
          { label: 'Employer', href: '/employer/dashboard' },
          { label: 'Jobs', href: '/employer/jobs' },
          { label: 'Applications' },
        ]}
        actions={
          <div className="flex rounded-lg border border-slate-300 bg-white p-0.5 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`rounded-md px-3 py-1.5 ${viewMode === 'list' ? 'bg-brand-600 text-white' : 'text-slate-700'}`}
            >
              List View
            </button>
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`rounded-md px-3 py-1.5 ${viewMode === 'board' ? 'bg-brand-600 text-white' : 'text-slate-700'}`}
            >
              Pipeline Board
            </button>
          </div>
        }
      />

      <FilterBar
        onClear={() => {
          setStatusFilter('');
          setFromDate('');
          setToDate('');
        }}
      >
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All stages</option>
          {Object.values(ApplicationStatus).map((s) => (
            <option key={s} value={s}>
              {s.replace(/_/g, ' ')}
            </option>
          ))}
        </select>
        <input
          type="date"
          aria-label="Submitted from date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        />
        <input
          type="date"
          aria-label="Submitted to date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        />
      </FilterBar>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : apps.length === 0 ? (
        <EmptyState
          title="No applicants found"
          description="Submitted candidate applications for this job will appear here."
        />
      ) : viewMode === 'board' ? (
        <PipelineBoard
          applications={apps}
          onSelect={(app) => {
            setViewMode('list');
            selectApplication(app);
          }}
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-5">
          <div className="space-y-3 lg:col-span-2">
            {apps.map((app) => (
              <ApplicantCard
                key={app.id}
                application={app}
                selected={selectedApp?.id === app.id}
                onSelect={selectApplication}
              />
            ))}
          </div>

          <div className="lg:col-span-3">
            {!selectedApp ? (
              <EmptyState
                title="Select an applicant"
                description="Choose an applicant on the left to review their answers, resume, private notes, and interview actions."
              />
            ) : (
              <div className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      {selectedApp.candidateName}
                    </h2>
                    <p className="text-xs text-slate-600">
                      {selectedApp.candidateEmail}
                      {selectedApp.candidatePhone
                        ? ` • ${selectedApp.candidatePhone}`
                        : ''}
                    </p>
                  </div>
                  <StatusBadge status={selectedApp.status} />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleDownloadResume(selectedApp.id)}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    Download Resume ({selectedApp.resumeFilename || 'PDF'})
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowSchedule((v) => !v)}
                    className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                  >
                    Schedule Interview
                  </button>
                </div>

                {allowedTransitions.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs font-semibold uppercase text-slate-600">
                      Update Stage
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <select
                        value={nextStatus}
                        onChange={(e) =>
                          setNextStatus(e.target.value as ApplicationStatus)
                        }
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                      >
                        <option value="">Select next stage...</option>
                        {allowedTransitions.map((st) => (
                          <option key={st} value={st}>
                            {st.replace(/_/g, ' ')}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={statusReason}
                        onChange={(e) => setStatusReason(e.target.value)}
                        placeholder="Optional reason/note..."
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                      />
                      <button
                        type="button"
                        disabled={!nextStatus}
                        onClick={() => setConfirmStatusOpen(true)}
                        className="rounded-lg bg-brand-600 px-4 py-1.5 text-xs font-semibold text-white disabled:opacity-40"
                      >
                        Update
                      </button>
                    </div>
                  </div>
                )}

                {showSchedule && (
                  <form
                    onSubmit={handleScheduleInterview}
                    className="space-y-3 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4"
                  >
                    <h3 className="text-sm font-bold text-slate-900">
                      Schedule Interview
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <DatePicker
                        label="Start Date & Time"
                        required
                        includeTime
                        value={ivStartAt}
                        onChange={setIvStartAt}
                      />
                      <TextField
                        label="IANA Timezone"
                        required
                        value={ivTimezone}
                        onChange={(e) => setIvTimezone(e.target.value)}
                      />
                      <TextField
                        label="Duration (Minutes)"
                        type="number"
                        required
                        min={10}
                        max={480}
                        value={ivDuration}
                        onChange={(e) => setIvDuration(e.target.value)}
                      />
                      <SelectField
                        label="Mode"
                        required
                        value={ivMode}
                        onChange={(e) =>
                          setIvMode(e.target.value as InterviewMode)
                        }
                        options={Object.values(InterviewMode).map((m) => ({
                          value: m,
                          label: m.replace(/_/g, ' '),
                        }))}
                      />
                    </div>
                    <TextField
                      label="Meeting URL or Office Address"
                      required
                      value={ivLocation}
                      onChange={(e) => setIvLocation(e.target.value)}
                    />
                    <TextField
                      label="Interviewer Names (comma-separated)"
                      value={ivInterviewers}
                      onChange={(e) => setIvInterviewers(e.target.value)}
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      Confirm Interview
                    </button>
                  </form>
                )}

                {selectedApp.answers.length > 0 && (
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Screening Answers
                    </h3>
                    <dl className="mt-2 space-y-2 text-sm">
                      {selectedApp.answers.map((ans) => (
                        <div
                          key={ans.questionId}
                          className="rounded-lg bg-slate-50 p-3"
                        >
                          <dt className="text-xs font-medium text-slate-500">
                            {ans.prompt}
                          </dt>
                          <dd className="mt-0.5 font-medium text-slate-900">
                            {String(ans.value)}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}

                <div className="border-t border-slate-100 pt-4">
                  <h3 className="text-sm font-bold text-slate-900">
                    Private Recruiter Notes
                  </h3>
                  <p className="text-xs text-slate-500">
                    Stored privately in company scope; never exposed to
                    candidates.
                  </p>
                  <form onSubmit={handleAddNote} className="mt-3 flex gap-2">
                    <input
                      type="text"
                      value={newNote}
                      onChange={(e) => setNewNote(e.target.value)}
                      placeholder="Add internal evaluation note..."
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white"
                    >
                      Add Note
                    </button>
                  </form>
                  <div className="mt-3 space-y-2">
                    {notes.map((n) => (
                      <div
                        key={n.id}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                      >
                        <p className="font-semibold text-slate-800">
                          {n.authorName} • {formatDateTime(n.createdAt)}
                        </p>
                        <p className="mt-1 text-slate-700">{n.body}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmStatusOpen}
        title="Confirm Stage Change"
        description={`Move ${selectedApp?.candidateName || 'applicant'} to "${String(nextStatus).replace(/_/g, ' ')}"? Permitted updates will notify the candidate.`}
        confirmLabel="Confirm Stage Update"
        onConfirm={() => {
          setConfirmStatusOpen(false);
          void handleStatusUpdate();
        }}
        onCancel={() => setConfirmStatusOpen(false)}
      />
    </div>
  );
}
