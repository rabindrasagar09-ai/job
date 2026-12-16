'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { BadgeCheck, Globe, MapPin, Users } from 'lucide-react';
import { PublicCompanyDto, PublicJobCardDto } from '@job-portal/shared';
import { apiGet } from '@/lib/api-client';
import { Breadcrumbs } from '@/components/layout/public-layout';
import { Alert } from '@/components/ui/alert';
import { EmptyState, LoadingSkeleton } from '@/components/ui/feedback';
import { JobCard } from '@/components/recruitment/job-card';

export default function CompanyDetailPage() {
  const params = useParams<{ slug: string }>();
  const [company, setCompany] = useState<PublicCompanyDto | null>(null);
  const [jobs, setJobs] = useState<PublicJobCardDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const [comp, jobList] = await Promise.all([
          apiGet<PublicCompanyDto>(`/companies/public/${params.slug}`),
          apiGet<PublicJobCardDto[]>(
            `/jobs?companySlug=${encodeURIComponent(params.slug)}&limit=50`,
          ),
        ]);
        setCompany(comp);
        setJobs(jobList || []);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Company profile not found.',
        );
      } finally {
        setLoading(false);
      }
    })();
  }, [params.slug]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl p-8">
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  if (error || !company) {
    return (
      <div className="mx-auto max-w-3xl p-8">
        <Alert variant="error" title="Company not found">
          {error || 'This company profile is unavailable or not yet verified.'}
        </Alert>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumbs
        items={[
          { label: 'Home', href: '/' },
          { label: 'Companies', href: '/companies' },
          { label: company.name },
        ]}
      />

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {company.bannerSignedUrl ? (
          <img
            src={company.bannerSignedUrl}
            alt={`${company.name} banner`}
            className="h-44 w-full object-cover"
          />
        ) : (
          <div className="h-28 w-full bg-gradient-to-r from-brand-900 to-brand-600" />
        )}

        <div className="p-6">
          <div className="flex flex-wrap items-start gap-4">
            {company.logoSignedUrl ? (
              <img
                src={company.logoSignedUrl}
                alt={`${company.name} logo`}
                className="h-16 w-16 rounded-xl border border-slate-200 bg-white object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-lg font-bold text-slate-700">
                {company.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold text-slate-900">
                  {company.name}
                </h1>
                {company.isVerified && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                    <BadgeCheck className="h-4 w-4" />
                    Verified Company
                  </span>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-600">
                {company.industryName && <span>{company.industryName}</span>}
                {company.size && (
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" />
                    {company.size} employees
                  </span>
                )}
                {company.location?.city && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5" />
                    {[
                      company.location.city,
                      company.location.state,
                      company.location.country,
                    ]
                      .filter(Boolean)
                      .join(', ')}
                  </span>
                )}
                {company.website && (
                  <a
                    href={company.website}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-brand-600 hover:underline"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    Website
                  </a>
                )}
              </div>
            </div>
          </div>

          {company.about && (
            <div className="mt-6 border-t border-slate-100 pt-5">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-500">
                About
              </h2>
              <p className="mt-2 whitespace-pre-line text-sm text-slate-700">
                {company.about}
              </p>
            </div>
          )}
        </div>
      </div>

      <section className="mt-10">
        <h2 className="text-xl font-bold text-slate-900">
          Open Positions ({jobs.length})
        </h2>
        {jobs.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No active openings right now"
              description="Check back later for published vacancies from this employer."
            />
          </div>
        ) : (
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {jobs.map((job) => (
              <JobCard key={job.id} job={job} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
