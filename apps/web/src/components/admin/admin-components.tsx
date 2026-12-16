'use client';

import React from 'react';
import {
  AuditLogDto,
  JobReportDto,
  JobStatusHistoryDto,
} from '@job-portal/shared';
import { formatDateTime } from '@/lib/format';
import { StatusBadge } from '@/components/ui/status-badge';
import { DataTable } from '@/components/ui/data-display';

export interface AdminCompanyItem {
  id: string;
  name: string;
  slug: string;
  officialEmail: string;
  gstinOrCin?: string | null;
  registrationNumber?: string | null;
  verificationStatus: string;
  verificationReason?: string | null;
  verificationDocuments: Array<{
    id: string;
    label: string;
    filename: string;
    mime: string;
    size: number;
    uploadedAt: string;
  }>;
  createdAt: string;
}

export function VerificationReview({
  company,
  onDownloadDoc,
  onApprove,
  onReject,
  onRequestInfo,
}: {
  company: AdminCompanyItem;
  onDownloadDoc: (companyId: string, docId: string) => void;
  onApprove: (companyId: string) => void;
  onReject: (companyId: string) => void;
  onRequestInfo: (companyId: string) => void;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            {company.name}
          </h3>
          <p className="text-xs text-slate-600">
            Official Email: {company.officialEmail} • Submitted{' '}
            {formatDateTime(company.createdAt)}
          </p>
          <p className="mt-1 text-xs text-slate-600">
            GSTIN/CIN: {company.gstinOrCin || '—'} • Reg No:{' '}
            {company.registrationNumber || '—'}
          </p>
        </div>
        <StatusBadge status={company.verificationStatus} />
      </div>

      {company.verificationReason && (
        <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          Last review note: {company.verificationReason}
        </p>
      )}

      <div className="mt-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Private Verification Documents
        </p>
        {company.verificationDocuments.length === 0 ? (
          <p className="mt-1 text-xs text-slate-500">No documents attached.</p>
        ) : (
          <ul className="mt-2 space-y-1.5">
            {company.verificationDocuments.map((doc) => (
              <li
                key={doc.id}
                className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs"
              >
                <span>
                  <strong>{doc.label}</strong> — {doc.filename}
                </span>
                <button
                  type="button"
                  onClick={() => onDownloadDoc(company.id, doc.id)}
                  className="font-semibold text-brand-600 hover:underline"
                >
                  Open signed link
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
        <button
          type="button"
          onClick={() => onApprove(company.id)}
          className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
        >
          Approve
        </button>
        <button
          type="button"
          onClick={() => onRequestInfo(company.id)}
          className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
        >
          Request Info
        </button>
        <button
          type="button"
          onClick={() => onReject(company.id)}
          className="rounded-lg border border-red-300 bg-red-50 px-3.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
        >
          Reject
        </button>
      </div>
    </div>
  );
}

export interface AdminJobQueueItem {
  id: string;
  title: string;
  slug: string;
  companyName: string;
  companyVerificationStatus: string;
  status: string;
  workMode: string;
  employmentType: string;
  descriptionPlain: string;
  moderationReason?: string | null;
  createdAt: string;
}

export function ModerationQueue({
  jobs,
  histories = {},
  onLoadHistory,
  onApprove,
  onRequestChanges,
  onReject,
}: {
  jobs: AdminJobQueueItem[];
  histories?: Record<string, JobStatusHistoryDto[]>;
  onLoadHistory?: (jobId: string) => void;
  onApprove: (jobId: string) => void;
  onRequestChanges: (jobId: string) => void;
  onReject: (jobId: string) => void;
}) {
  return (
    <div className="space-y-4">
      {jobs.map((job) => {
        const jobHistory = histories[job.id];
        return (
          <div
            key={job.id}
            className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  {job.title}
                </h3>
                <p className="text-xs text-slate-600">
                  {job.companyName} (Verification:{' '}
                  {job.companyVerificationStatus}) • {job.workMode} •{' '}
                  {job.employmentType.replace(/_/g, ' ')}
                </p>
              </div>
              <StatusBadge status={job.status} />
            </div>

            <p className="mt-3 text-sm text-slate-700">{job.descriptionPlain}</p>

            {job.moderationReason && (
              <p className="mt-2 rounded bg-slate-100 px-3 py-1.5 text-xs text-slate-700">
                Previous note: {job.moderationReason}
              </p>
            )}

            {jobHistory && (
              <div className="mt-3 rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs">
                <p className="font-semibold text-slate-700">Status History</p>
                {jobHistory.length === 0 ? (
                  <p className="mt-1 text-slate-500">No history entries.</p>
                ) : (
                  <ul className="mt-1.5 space-y-1">
                    {jobHistory.map((h) => (
                      <li key={h.id} className="text-slate-600">
                        {h.fromStatus || 'new'} → <strong>{h.toStatus}</strong>
                        {h.reason ? ` (${h.reason})` : ''} •{' '}
                        {formatDateTime(h.createdAt)}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => onApprove(job.id)}
                className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
              >
                Approve & Publish
              </button>
              <button
                type="button"
                onClick={() => onRequestChanges(job.id)}
                className="rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
              >
                Request Changes
              </button>
              <button
                type="button"
                onClick={() => onReject(job.id)}
                className="rounded-lg border border-red-300 bg-red-50 px-3.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                Reject
              </button>
              {onLoadHistory && (
                <button
                  type="button"
                  onClick={() => onLoadHistory(job.id)}
                  className="ml-auto rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                >
                  {jobHistory ? 'Refresh History' : 'Status History'}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ReportDetail({
  report,
  onResolve,
}: {
  report: JobReportDto;
  onResolve: (
    reportId: string,
    decision: 'retain' | 'hide' | 'request_changes' | 'escalate',
  ) => void;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            {report.jobTitle || report.jobId}
          </h3>
          <p className="text-xs text-slate-600">
            Company: {report.companyName || '—'} • Reason:{' '}
            <span className="font-semibold capitalize">
              {report.reason.replace(/_/g, ' ')}
            </span>{' '}
            • Reported {formatDateTime(report.createdAt)}
          </p>
        </div>
        <StatusBadge status={report.status} />
      </div>

      <p className="mt-3 text-sm text-slate-700">{report.details}</p>

      {report.decisionReason && (
        <p className="mt-2 rounded bg-slate-100 px-3 py-2 text-xs text-slate-700">
          Decision ({report.decision}): {report.decisionReason}
        </p>
      )}

      {report.status !== 'resolved' && (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => onResolve(report.id, 'retain')}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Retain Listing
          </button>
          <button
            type="button"
            onClick={() => onResolve(report.id, 'request_changes')}
            className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
          >
            Request Changes
          </button>
          <button
            type="button"
            onClick={() => onResolve(report.id, 'hide')}
            className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
          >
            Hide Listing
          </button>
          <button
            type="button"
            onClick={() => onResolve(report.id, 'escalate')}
            className="rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
          >
            Escalate
          </button>
        </div>
      )}
    </div>
  );
}

export function AuditLogTable({ logs }: { logs: AuditLogDto[] }) {
  return (
    <DataTable
      rows={logs}
      rowKey={(r) => r.id}
      columns={[
        {
          key: 'createdAt',
          header: 'Timestamp',
          render: (r) => (
            <span className="whitespace-nowrap text-xs text-slate-600">
              {formatDateTime(r.createdAt)}
            </span>
          ),
        },
        {
          key: 'action',
          header: 'Action',
          render: (r) => (
            <span className="font-mono text-xs font-semibold text-slate-900">
              {r.action}
            </span>
          ),
        },
        {
          key: 'resource',
          header: 'Resource',
          render: (r) => (
            <span className="text-xs text-slate-700">
              {r.resource} {r.resourceId ? `(${r.resourceId.slice(-6)})` : ''}
            </span>
          ),
        },
        {
          key: 'actor',
          header: 'Actor',
          render: (r) => (
            <span className="text-xs text-slate-600">
              {r.actorEmail || r.actorId.slice(-8)}
            </span>
          ),
        },
        {
          key: 'reason',
          header: 'Reason / Request ID',
          render: (r) => (
            <div className="text-xs text-slate-600">
              {r.reason && <p>{r.reason}</p>}
              {r.requestId && (
                <p className="font-mono text-[11px] text-slate-400">
                  {r.requestId}
                </p>
              )}
            </div>
          ),
        },
      ]}
    />
  );
}
