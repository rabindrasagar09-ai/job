'use client';

import React from 'react';
import Link from 'next/link';
import {
  BadgeCheck,
  Bookmark,
  Briefcase,
  Clock,
  MapPin,
} from 'lucide-react';
import { PublicJobCardDto, PublicJobDetailDto } from '@job-portal/shared';
import {
  formatDateOnly,
  formatExperienceRange,
  formatSalaryRange,
} from '@/lib/format';
import { StatusBadge } from '@/components/ui/status-badge';

export function JobCard({
  job,
  onToggleSave,
  saving = false,
}: {
  job: PublicJobCardDto;
  onToggleSave?: (job: PublicJobCardDto) => void;
  saving?: boolean;
}) {
  const salaryText = job.isSalaryDisclosed
    ? formatSalaryRange(job.salary)
    : null;

  return (
    <article className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-soft transition duration-200 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            {job.company.logoSignedUrl ? (
              <img
                src={job.company.logoSignedUrl}
                alt={`${job.company.name} logo`}
                className="h-11 w-11 rounded-xl border border-slate-200 object-cover"
              />
            ) : (
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-gradient-to-br from-slate-100 to-slate-200 text-sm font-bold text-slate-700">
                {job.company.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div>
              <Link
                href={`/jobs/${job.slug}`}
                className="text-base font-semibold text-slate-900 transition group-hover:text-brand-600"
              >
                {job.title}
              </Link>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm text-slate-600">
                <Link
                  href={`/companies/${job.company.slug}`}
                  className="hover:underline"
                >
                  {job.company.name}
                </Link>
                {job.company.isVerified && (
                  <span
                    title="Verified company"
                    className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700"
                  >
                    <BadgeCheck className="h-3.5 w-3.5 text-emerald-600" />
                    Verified
                  </span>
                )}
              </div>
            </div>
          </div>

          {onToggleSave && (
            <button
              type="button"
              disabled={saving}
              aria-label={job.isSaved ? 'Unsave job' : 'Save job'}
              onClick={() => onToggleSave(job)}
              className={`rounded-xl border p-2 transition ${
                job.isSaved
                  ? 'border-brand-300 bg-brand-50 text-brand-700'
                  : 'border-slate-200 text-slate-400 hover:bg-slate-50 hover:text-slate-700'
              }`}
            >
              <Bookmark
                className={`h-4 w-4 ${job.isSaved ? 'fill-current' : ''}`}
              />
            </button>
          )}
        </div>

        <div className="mt-4 flex flex-wrap gap-1.5 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100/90 px-2.5 py-1">
            <MapPin className="h-3.5 w-3.5 text-slate-500" />
            {job.location.city ||
              job.location.eligibleRegion ||
              'Location flexible'}
          </span>
          <span className="rounded-lg bg-slate-100/90 px-2.5 py-1 capitalize">
            {job.workMode}
          </span>
          <span className="rounded-lg bg-slate-100/90 px-2.5 py-1 capitalize">
            {job.employmentType.replace(/_/g, ' ')}
          </span>
          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100/90 px-2.5 py-1">
            <Briefcase className="h-3.5 w-3.5 text-slate-500" />
            {formatExperienceRange(
              job.experienceMinMonths,
              job.experienceMaxMonths,
            )}
          </span>
          {salaryText && (
            <span className="rounded-lg bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-800">
              {salaryText}
            </span>
          )}
        </div>

        {job.skills.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {job.skills.slice(0, 5).map((skill) => (
              <span
                key={skill}
                className="rounded-full border border-slate-200/80 bg-slate-50 px-2.5 py-0.5 text-xs text-slate-600"
              >
                {skill}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3.5 w-3.5" />
          Posted {formatDateOnly(job.publishedAt)}
        </span>
        <Link
          href={`/jobs/${job.slug}`}
          className="font-semibold text-brand-600 transition group-hover:translate-x-0.5 hover:text-brand-700"
        >
          View details →
        </Link>
      </div>
    </article>
  );
}

export function JobPreview({
  job,
}: {
  job: Partial<PublicJobDetailDto> & {
    title: string;
    companyName?: string;
    isSalaryHidden?: boolean;
  };
}) {
  const salaryText =
    !job.isSalaryHidden && job.isSalaryDisclosed !== false && job.salary
      ? formatSalaryRange(job.salary)
      : null;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            {job.title || 'Untitled Job'}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {job.company?.name || job.companyName || 'Your Company'}
          </p>
        </div>
        {job.status && <StatusBadge status={job.status} />}
      </div>

      <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-700">
        {job.workMode && (
          <span className="rounded bg-slate-100 px-2.5 py-1 capitalize">
            {job.workMode}
          </span>
        )}
        {job.employmentType && (
          <span className="rounded bg-slate-100 px-2.5 py-1 capitalize">
            {job.employmentType.replace(/_/g, ' ')}
          </span>
        )}
        {job.location?.city && (
          <span className="rounded bg-slate-100 px-2.5 py-1">
            {job.location.city}
          </span>
        )}
        {salaryText ? (
          <span className="rounded bg-emerald-50 px-2.5 py-1 font-medium text-emerald-800">
            {salaryText}
          </span>
        ) : (
          <span className="rounded bg-slate-100 px-2.5 py-1 text-slate-500">
            Salary hidden
          </span>
        )}
      </div>

      {job.description && (
        <div className="mt-5">
          <h3 className="text-sm font-semibold text-slate-900">Description</h3>
          <div
            className="prose prose-sm mt-2 max-w-none text-slate-700"
            dangerouslySetInnerHTML={{ __html: job.description }}
          />
        </div>
      )}

      {job.responsibilities && (
        <div className="mt-5">
          <h3 className="text-sm font-semibold text-slate-900">
            Responsibilities
          </h3>
          <div
            className="prose prose-sm mt-2 max-w-none text-slate-700"
            dangerouslySetInnerHTML={{ __html: job.responsibilities }}
          />
        </div>
      )}

      {job.requirements && (
        <div className="mt-5">
          <h3 className="text-sm font-semibold text-slate-900">Requirements</h3>
          <div
            className="prose prose-sm mt-2 max-w-none text-slate-700"
            dangerouslySetInnerHTML={{ __html: job.requirements }}
          />
        </div>
      )}
    </div>
  );
}
