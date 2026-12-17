import React from 'react';
import { cn } from '@/lib/format';

const STATUS_STYLE_MAP: Record<string, string> = {
  published: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  clean: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  succeeded: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  hired: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  offered: 'bg-teal-50 text-teal-700 border-teal-200',
  shortlisted: 'bg-blue-50 text-blue-700 border-blue-200',
  interview: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  scheduled: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  rescheduled: 'bg-amber-50 text-amber-700 border-amber-200',
  pending: 'bg-amber-50 text-amber-700 border-amber-200',
  pending_verification: 'bg-amber-50 text-amber-700 border-amber-200',
  info_requested: 'bg-amber-50 text-amber-700 border-amber-200',
  under_review: 'bg-sky-50 text-sky-700 border-sky-200',
  applied: 'bg-slate-100 text-slate-700 border-slate-200',
  draft: 'bg-slate-100 text-slate-700 border-slate-200',
  paused: 'bg-orange-50 text-orange-700 border-orange-200',
  quarantined: 'bg-amber-50 text-amber-700 border-amber-200',
  scanning: 'bg-sky-50 text-sky-700 border-sky-200',
  rejected: 'bg-red-50 text-red-700 border-red-200',
  failed: 'bg-red-50 text-red-700 border-red-200',
  suspended: 'bg-red-50 text-red-700 border-red-200',
  cancelled: 'bg-red-50 text-red-700 border-red-200',
  closed: 'bg-slate-100 text-slate-600 border-slate-300',
  expired: 'bg-slate-100 text-slate-600 border-slate-300',
  withdrawn: 'bg-slate-100 text-slate-600 border-slate-300',
  archived: 'bg-slate-100 text-slate-500 border-slate-200',
};

export function StatusBadge({
  status,
  className,
}: {
  status: string;
  className?: string;
}) {
  const key = status.toLowerCase();
  const colors =
    STATUS_STYLE_MAP[key] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize',
        colors,
        className,
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-80" aria-hidden="true" />
      {status.replace(/_/g, ' ')}
    </span>
  );
}
