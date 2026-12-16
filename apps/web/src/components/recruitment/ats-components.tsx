'use client';

import React from 'react';
import { Calendar, Clock, FileText, MapPin, Video } from 'lucide-react';
import {
  ApplicationStatus,
  EmployerApplicationDto,
  InterviewDto,
} from '@job-portal/shared';
import { formatDateTime } from '@/lib/format';
import { StatusBadge } from '@/components/ui/status-badge';

export function ApplicantCard({
  application,
  selected = false,
  onSelect,
}: {
  application: EmployerApplicationDto;
  selected?: boolean;
  onSelect: (app: EmployerApplicationDto) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onSelect(application)}
      className={`w-full rounded-xl border p-4 text-left transition ${
        selected
          ? 'border-brand-500 bg-brand-50/40 ring-1 ring-brand-500'
          : 'border-slate-200 bg-white hover:border-slate-300'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-slate-900">
            {application.candidateName}
          </p>
          {application.candidateHeadline && (
            <p className="mt-0.5 text-xs text-slate-600">
              {application.candidateHeadline}
            </p>
          )}
        </div>
        <StatusBadge status={application.status} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1">
          <FileText className="h-3.5 w-3.5" />
          {application.resumeFilename || 'Resume'} ({application.resumeScanStatus})
        </span>
        <span>Applied {formatDateTime(application.submittedAt)}</span>
      </div>
    </button>
  );
}

const PIPELINE_STAGES: ApplicationStatus[] = [
  ApplicationStatus.APPLIED,
  ApplicationStatus.UNDER_REVIEW,
  ApplicationStatus.SHORTLISTED,
  ApplicationStatus.INTERVIEW,
  ApplicationStatus.OFFERED,
  ApplicationStatus.HIRED,
  ApplicationStatus.REJECTED,
];

export function PipelineBoard({
  applications,
  onSelect,
}: {
  applications: EmployerApplicationDto[];
  onSelect: (app: EmployerApplicationDto) => void;
}) {
  return (
    <div className="grid gap-4 overflow-x-auto pb-2 md:grid-cols-3 lg:grid-cols-4">
      {PIPELINE_STAGES.map((stage) => {
        const items = applications.filter((a) => a.status === stage);
        return (
          <div
            key={stage}
            className="flex min-h-[200px] flex-col rounded-xl border border-slate-200 bg-slate-50 p-3"
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-700">
                {stage.replace(/_/g, ' ')}
              </span>
              <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-slate-700">
                {items.length}
              </span>
            </div>
            <div className="space-y-2">
              {items.map((app) => (
                <button
                  key={app.id}
                  type="button"
                  onClick={() => onSelect(app)}
                  className="w-full rounded-lg border border-slate-200 bg-white p-3 text-left shadow-sm hover:border-brand-300"
                >
                  <p className="text-sm font-semibold text-slate-900">
                    {app.candidateName}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-slate-500">
                    {app.jobTitle}
                  </p>
                </button>
              ))}
              {items.length === 0 && (
                <p className="py-6 text-center text-xs text-slate-400">
                  No applicants
                </p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ApplicationTimeline({
  history,
}: {
  history: Array<{
    from?: ApplicationStatus | null;
    to: ApplicationStatus;
    changedAt: string;
  }>;
}) {
  return (
    <ol className="space-y-3 border-l-2 border-slate-200 pl-4">
      {history.map((item, idx) => (
        <li key={`${item.to}-${idx}`} className="relative text-sm">
          <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-brand-600" />
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={item.to} />
            <span className="text-xs text-slate-500">
              {formatDateTime(item.changedAt)}
            </span>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function InterviewCard({
  interview,
  actions,
}: {
  interview: InterviewDto;
  actions?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-semibold text-slate-900">
            {interview.jobTitle || 'Interview'}
            {interview.candidateName ? ` — ${interview.candidateName}` : ''}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-600">
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5" />
              {formatDateTime(interview.startAt, interview.timezone)} (
              {interview.timezone})
            </span>
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              {interview.durationMinutes} min
            </span>
            <span className="inline-flex items-center gap-1 capitalize">
              {interview.mode === 'video' ? (
                <Video className="h-3.5 w-3.5" />
              ) : (
                <MapPin className="h-3.5 w-3.5" />
              )}
              {interview.mode.replace(/_/g, ' ')}
            </span>
          </div>
        </div>
        <StatusBadge status={interview.status} />
      </div>

      <p className="mt-2 rounded-md bg-slate-50 px-3 py-2 text-xs text-slate-700">
        Location / Link: {interview.meetingUrlOrLocation}
      </p>
      {interview.interviewerNames.length > 0 && (
        <p className="mt-2 text-xs text-slate-500">
          Interviewers: {interview.interviewerNames.join(', ')}
        </p>
      )}
      {actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
