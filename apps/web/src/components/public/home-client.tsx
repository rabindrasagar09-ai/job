'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BadgeCheck,
  Building2,
  MapPin,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  PlatformRole,
  PublicCompanyDto,
  PublicJobCardDto,
  TaxonomyItemDto,
} from '@job-portal/shared';
import { apiGet, apiRequest, ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/ui/toast';
import { JobCard } from '@/components/recruitment/job-card';
import { EmptyState, LoadingSkeleton } from '@/components/ui/feedback';
import { Alert } from '@/components/ui/alert';

export function HomeClient({
  initialCategories,
  initialJobs,
  initialCompanies,
  initialLoadError,
}: {
  initialCategories: TaxonomyItemDto[];
  initialJobs: PublicJobCardDto[];
  initialCompanies: PublicCompanyDto[];
  initialLoadError?: string | null;
}) {
  const router = useRouter();
  const { auth } = useAuth();
  const { pushToast } = useToast();

  const [keyword, setKeyword] = useState('');
  const [location, setLocation] = useState('');
  const [jobs, setJobs] = useState<PublicJobCardDto[]>(initialJobs);
  const [categories, setCategories] =
    useState<TaxonomyItemDto[]>(initialCategories);
  const [companies, setCompanies] =
    useState<PublicCompanyDto[]>(initialCompanies);
  const [loading, setLoading] = useState(
    !initialLoadError &&
      initialJobs.length === 0 &&
      initialCategories.length === 0,
  );
  const [error, setError] = useState<string | null>(initialLoadError ?? null);
  const [savingJobId, setSavingJobId] = useState<string | null>(null);

  useEffect(() => {
    if (
      initialJobs.length > 0 ||
      initialCategories.length > 0 ||
      initialCompanies.length > 0
    ) {
      return;
    }
    let active = true;
    (async () => {
      try {
        setLoading(true);
        const [taxRes, jobsRes, compRes] = await Promise.all([
          apiGet<{ categories: TaxonomyItemDto[] }>('/public/taxonomy'),
          apiGet<PublicJobCardDto[]>('/jobs?limit=6&sort=newest'),
          apiGet<PublicCompanyDto[]>('/companies?limit=6'),
        ]);
        if (!active) return;
        setCategories(taxRes.categories || []);
        setJobs(jobsRes || []);
        setCompanies(compRes || []);
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load marketplace data.',
        );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [initialCategories.length, initialCompanies.length, initialJobs.length]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (keyword.trim()) params.set('q', keyword.trim());
    if (location.trim()) params.set('city', location.trim());
    const qs = params.toString();
    router.push(qs ? `/jobs?${qs}` : '/jobs');
  };

  const handleToggleSave = async (job: PublicJobCardDto) => {
    if (!auth) {
      router.push(
        `/login?next=${encodeURIComponent(`/jobs/${job.slug}?action=save`)}`,
      );
      return;
    }
    if (auth.user.platformRole !== PlatformRole.CANDIDATE) {
      pushToast({
        variant: 'info',
        title: 'Candidate account required',
        description: 'Only candidate accounts can save jobs.',
      });
      return;
    }

    try {
      setSavingJobId(job.id);
      if (job.isSaved) {
        await apiRequest(`/candidate/saved-jobs/${job.id}`, {
          method: 'DELETE',
        });
        setJobs((prev) =>
          prev.map((j) => (j.id === job.id ? { ...j, isSaved: false } : j)),
        );
        pushToast({ variant: 'success', title: 'Removed from saved jobs' });
      } else {
        await apiRequest(`/candidate/saved-jobs/${job.id}`, {
          method: 'POST',
        });
        setJobs((prev) =>
          prev.map((j) => (j.id === job.id ? { ...j, isSaved: true } : j)),
        );
        pushToast({ variant: 'success', title: 'Job saved' });
      }
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Could not update saved state',
        description:
          err instanceof ApiClientError ? err.message : 'Please try again.',
      });
    } finally {
      setSavingJobId(null);
    }
  };

  return (
    <div>
      {/* 2. Hero / primary job search */}
      <section className="border-b border-slate-200 bg-gradient-to-b from-brand-50/70 to-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">
              Discover verified opportunities and hire across companies in one
              marketplace
            </h1>
            <p className="mt-4 text-base text-slate-600 sm:text-lg">
              Candidates maintain one reusable profile and track applications.
              Independent companies manage verified teams, vacancies, and
              hiring pipelines.
            </p>
          </div>

          <form
            onSubmit={handleSearchSubmit}
            className="mx-auto mt-8 flex max-w-4xl flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-md sm:flex-row sm:items-center"
          >
            <div className="flex flex-1 items-center gap-2 rounded-lg px-3 py-2">
              <Search className="h-5 w-5 shrink-0 text-slate-400" />
              <input
                type="text"
                aria-label="Job title, company, or skills"
                placeholder="Job title, skills, or company"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                className="w-full text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
            </div>
            <div className="hidden h-7 w-px bg-slate-200 sm:block" />
            <div className="flex flex-1 items-center gap-2 rounded-lg px-3 py-2">
              <MapPin className="h-5 w-5 shrink-0 text-slate-400" />
              <input
                type="text"
                aria-label="City or location"
                placeholder="City, state, or remote region"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-brand-600 px-6 py-3 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Search Jobs
            </button>
          </form>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-4 text-sm">
            <Link
              href={
                auth?.user.platformRole === PlatformRole.EMPLOYER
                  ? '/employer/jobs/create'
                  : '/register?role=employer&next=/employer/company'
              }
              className="font-semibold text-brand-700 hover:underline"
            >
              Hiring? Post a Job →
            </Link>
            <span className="text-slate-300">|</span>
            <Link
              href="/register?role=candidate"
              className="font-medium text-slate-700 hover:underline"
            >
              Create free candidate account
            </Link>
          </div>
        </div>
      </section>

      {error && (
        <div className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:px-8">
          <Alert variant="error" title="Could not load live marketplace data">
            {error}
          </Alert>
        </div>
      )}

      {/* 3. Quick category discovery */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Explore Career Categories
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Active job categories maintained by platform taxonomy.
            </p>
          </div>
          <Link
            href="/jobs"
            className="text-sm font-semibold text-brand-600 hover:underline"
          >
            All jobs →
          </Link>
        </div>

        {loading ? (
          <div className="mt-6">
            <LoadingSkeleton rows={2} />
          </div>
        ) : categories.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              title="No active categories configured yet"
              description="Categories added in the admin taxonomy console will appear here."
            />
          </div>
        ) : (
          <div className="mt-6 grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {categories.slice(0, 8).map((cat) => (
              <Link
                key={cat.id}
                href={`/categories/${cat.slug}`}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-brand-300 hover:bg-brand-50/30"
              >
                <p className="font-semibold text-slate-900">{cat.name}</p>
                {cat.description && (
                  <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                    {cat.description}
                  </p>
                )}
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* 4. Latest / featured jobs */}
      <section className="border-t border-slate-200 bg-slate-50/70">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                Latest Published Jobs
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Only active, moderated, non-expired openings appear here.
              </p>
            </div>
            <Link
              href="/jobs"
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              View all jobs
            </Link>
          </div>

          {loading ? (
            <div className="mt-6">
              <LoadingSkeleton rows={3} />
            </div>
          ) : jobs.length === 0 ? (
            <div className="mt-6">
              <EmptyState
                title="No published jobs available right now"
                description="Approved and published employer vacancies will appear here automatically."
              />
            </div>
          ) : (
            <div className="mt-6 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {jobs.map((job) => (
                <JobCard
                  key={job.id}
                  job={job}
                  onToggleSave={handleToggleSave}
                  saving={savingJobId === job.id}
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 5. Browse companies */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              Verified Hiring Companies
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Companies that have completed verification review.
            </p>
          </div>
          <Link
            href="/companies"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            Explore companies
          </Link>
        </div>

        {companies.length === 0 ? (
          <div className="mt-6">
            <EmptyState
              title="No verified companies listed yet"
              description="Verified company profiles appear here once approved by platform administrators."
              icon={<Building2 className="h-8 w-8" />}
            />
          </div>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {companies.map((c) => (
              <Link
                key={c.id}
                href={`/companies/${c.slug}`}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-brand-300"
              >
                <div>
                  <div className="flex items-center gap-3">
                    {c.logoSignedUrl ? (
                      <img
                        src={c.logoSignedUrl}
                        alt={`${c.name} logo`}
                        className="h-11 w-11 rounded-lg border border-slate-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-100 text-sm font-bold text-slate-700">
                        {c.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-1.5">
                        <p className="font-semibold text-slate-900">
                          {c.name}
                        </p>
                        {c.isVerified && (
                          <BadgeCheck className="h-4 w-4 text-emerald-600" />
                        )}
                      </div>
                      {c.industryName && (
                        <p className="text-xs text-slate-500">
                          {c.industryName}
                        </p>
                      )}
                    </div>
                  </div>
                  {c.about && (
                    <p className="mt-3 line-clamp-2 text-sm text-slate-600">
                      {c.about}
                    </p>
                  )}
                </div>
                <p className="mt-4 text-xs font-semibold text-brand-600">
                  {c.openJobsCount ?? 0} open role(s) →
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* 6. How it works — candidate and employer paths */}
      <section className="border-t border-slate-200 bg-slate-50/70">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <h2 className="text-center text-xl font-bold text-slate-900">
            How the Marketplace Works
          </h2>
          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-base font-bold text-slate-900">
                Candidate Path
              </h3>
              <ol className="mt-4 grid gap-3 text-sm text-slate-700 sm:grid-cols-2">
                {[
                  '1. Create candidate account',
                  '2. Build profile, education & skills',
                  '3. Upload & scan private resume',
                  '4. Search & save eligible jobs',
                  '5. Apply across companies',
                  '6. Track status & interviews',
                ].map((step) => (
                  <li
                    key={step}
                    className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 font-medium"
                  >
                    {step}
                  </li>
                ))}
              </ol>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="text-base font-bold text-slate-900">
                Employer Path
              </h3>
              <ol className="mt-4 grid gap-3 text-sm text-slate-700 sm:grid-cols-2">
                {[
                  '1. Register employer account',
                  '2. Create company & submit verification',
                  '3. Invite recruiters & assign jobs',
                  '4. Create 8-step job & submit moderation',
                  '5. Publish approved vacancies',
                  '6. Manage ATS pipeline & interviews',
                ].map((step) => (
                  <li
                    key={step}
                    className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 font-medium"
                  >
                    {step}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Trust and safety */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:p-8">
          <div className="flex items-start gap-4">
            <div className="rounded-xl bg-emerald-50 p-3 text-emerald-700">
              <ShieldCheck className="h-7 w-7" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Trust, Verification & Job Moderation
              </h2>
              <p className="mt-1 max-w-2xl text-sm text-slate-600">
                Company verification and job moderation are part of our platform
                trust process. A verification badge is displayed only on
                companies whose verification records have been explicitly
                approved. Resumes remain private and accessible only within
                authorized application workflows.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-3">
            <Link
              href="/privacy"
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Privacy Policy
            </Link>
            <Link
              href="/contact"
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Report Abuse / Contact
            </Link>
          </div>
        </div>
      </section>

      {/* 8. Job seeker and employer CTA bands */}
      <section className="border-t border-slate-200 bg-slate-900 text-white">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-14 sm:px-6 lg:grid-cols-2 lg:px-8">
          <div className="rounded-2xl border border-slate-700 bg-slate-800/70 p-7">
            <h2 className="text-xl font-bold">Find your next opportunity</h2>
            <p className="mt-2 text-sm text-slate-300">
              Browse live vacancies across verified employers and manage your
              applications from one candidate workspace.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/jobs"
                className="rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-500"
              >
                Find Jobs
              </Link>
              <Link
                href="/register?role=candidate"
                className="rounded-lg border border-slate-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
              >
                Create free candidate account
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-700 bg-slate-800/70 p-7">
            <h2 className="text-xl font-bold">
              Hiring? Reach relevant candidates
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              Set up your company workspace, invite recruiters, publish
              moderated jobs, and run structured interviews.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/register?role=employer&next=/employer/company"
                className="rounded-lg bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-100"
              >
                Post a Job
              </Link>
              <Link
                href="/about"
                className="rounded-lg border border-slate-500 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
              >
                Learn how employer tools work
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
