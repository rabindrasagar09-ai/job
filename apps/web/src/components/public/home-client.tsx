'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  FolderOpen,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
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
      <section className="bg-hero-grid relative overflow-hidden border-b border-slate-200/80 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
          <div className="mx-auto max-w-3xl text-center">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-brand-200 bg-brand-50/90 px-3.5 py-1 text-xs font-semibold text-brand-700 shadow-sm">
              <Sparkles className="h-3.5 w-3.5" />
              Verified Multi-Company Recruitment Marketplace
            </div>
            <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">
              Discover verified roles and{' '}
              <span className="bg-gradient-to-r from-brand-600 to-indigo-600 bg-clip-text text-transparent">
                hire with confidence
              </span>
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
              Candidates maintain one reusable profile with private resume
              storage. Independent companies manage verified teams, vacancies,
              and structured ATS pipelines.
            </p>
          </div>

          <form
            onSubmit={handleSearchSubmit}
            className="mx-auto mt-10 flex max-w-4xl flex-col gap-2.5 rounded-2xl border border-slate-200/90 bg-white p-2.5 shadow-elevated sm:flex-row sm:items-center"
          >
            <div className="flex flex-1 items-center gap-2.5 rounded-xl px-3.5 py-2.5 transition focus-within:bg-slate-50">
              <Search className="h-5 w-5 shrink-0 text-brand-600" />
              <input
                type="text"
                aria-label="Job title, company, or skills"
                placeholder="Job title, skills, or company"
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
            </div>
            <div className="hidden h-8 w-px bg-slate-200 sm:block" />
            <div className="flex flex-1 items-center gap-2.5 rounded-xl px-3.5 py-2.5 transition focus-within:bg-slate-50">
              <MapPin className="h-5 w-5 shrink-0 text-slate-400" />
              <input
                type="text"
                aria-label="City or location"
                placeholder="City, state, or remote"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 to-brand-700 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:from-brand-700 hover:to-brand-800"
            >
              Search Jobs
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-500">
            <span className="font-medium text-slate-600">Popular searches:</span>
            {['Full Stack', 'Backend', 'Product', 'Remote', 'Design'].map(
              (tag) => (
                <Link
                  key={tag}
                  href={`/jobs?q=${encodeURIComponent(tag)}`}
                  className="rounded-full border border-slate-200 bg-white px-3 py-1 font-medium text-slate-700 shadow-sm transition hover:border-brand-300 hover:text-brand-700"
                >
                  {tag}
                </Link>
              ),
            )}
          </div>

          <div className="mt-7 flex flex-wrap items-center justify-center gap-4 text-sm">
            <Link
              href={
                auth?.user.platformRole === PlatformRole.EMPLOYER
                  ? '/employer/jobs/create'
                  : '/register?role=employer&next=/employer/company'
              }
              className="inline-flex items-center gap-1 font-semibold text-brand-700 hover:text-brand-800 hover:underline"
            >
              Hiring? Post a Job
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <span className="text-slate-300">•</span>
            <Link
              href="/register?role=candidate"
              className="font-medium text-slate-700 hover:text-slate-900 hover:underline"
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
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              Explore Career Categories
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Browse curated specializations across active verified roles.
            </p>
          </div>
          <Link
            href="/jobs"
            className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-700"
          >
            All jobs
            <ArrowRight className="h-4 w-4" />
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
          <div className="mt-6 grid gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {categories.slice(0, 8).map((cat) => (
              <Link
                key={cat.id}
                href={`/categories/${cat.slug}`}
                className="group rounded-2xl border border-slate-200/90 bg-white p-5 shadow-soft transition duration-200 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md"
              >
                <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-brand-50 text-brand-600 transition group-hover:bg-brand-600 group-hover:text-white">
                  <FolderOpen className="h-4 w-4" />
                </div>
                <p className="font-semibold text-slate-900 group-hover:text-brand-700">
                  {cat.name}
                </p>
                {cat.description && (
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                    {cat.description}
                  </p>
                )}
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* 4. Latest / featured jobs */}
      <section className="border-t border-slate-200/80 bg-slate-50/80">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                Latest Published Jobs
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Only active, moderated, non-expired openings appear here.
              </p>
            </div>
            <Link
              href="/jobs"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-sm transition hover:border-slate-300 hover:bg-slate-50"
            >
              View all jobs
              <ArrowRight className="h-4 w-4" />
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
            <div className="mt-6 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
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
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              Verified Hiring Companies
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Organizations with approved platform verification credentials.
            </p>
          </div>
          <Link
            href="/companies"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-sm transition hover:border-slate-300 hover:bg-slate-50"
          >
            Explore companies
            <ArrowRight className="h-4 w-4" />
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
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {companies.map((c) => (
              <Link
                key={c.id}
                href={`/companies/${c.slug}`}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-soft transition duration-200 hover:-translate-y-0.5 hover:border-brand-300 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center gap-3.5">
                    {c.logoSignedUrl ? (
                      <img
                        src={c.logoSignedUrl}
                        alt={`${c.name} logo`}
                        className="h-12 w-12 rounded-xl border border-slate-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-slate-100 to-slate-200 text-sm font-bold text-slate-700">
                        {c.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-1.5">
                        <p className="font-semibold text-slate-900 group-hover:text-brand-700">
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
                    <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-slate-600">
                      {c.about}
                    </p>
                  )}
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
                    {c.openJobsCount ?? 0} open role(s)
                  </span>
                  <span className="text-xs font-semibold text-slate-500 transition group-hover:text-brand-600">
                    View company →
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* 6. How it works — candidate and employer paths */}
      <section className="border-t border-slate-200/80 bg-slate-50/80">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="text-center">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              How the Marketplace Works
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Streamlined, security-first workflows for job seekers and hiring
              teams.
            </p>
          </div>
          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-soft">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">
                  Candidate Path
                </h3>
                <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
                  For Job Seekers
                </span>
              </div>
              <ol className="mt-4 grid gap-3 text-sm text-slate-700 sm:grid-cols-2">
                {[
                  ['1', 'Create candidate account'],
                  ['2', 'Build profile, education & skills'],
                  ['3', 'Upload & scan private resume'],
                  ['4', 'Search & save eligible jobs'],
                  ['5', 'Apply across companies'],
                  ['6', 'Track status & interviews'],
                ].map(([num, step]) => (
                  <li
                    key={step}
                    className="flex items-center gap-2.5 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5 font-medium"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">
                      {num}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-soft">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">
                  Employer Path
                </h3>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                  For Hiring Teams
                </span>
              </div>
              <ol className="mt-4 grid gap-3 text-sm text-slate-700 sm:grid-cols-2">
                {[
                  ['1', 'Register employer account'],
                  ['2', 'Create company & submit verification'],
                  ['3', 'Invite recruiters & assign jobs'],
                  ['4', 'Create 8-step job & submit moderation'],
                  ['5', 'Publish approved vacancies'],
                  ['6', 'Manage ATS pipeline & interviews'],
                ].map(([num, step]) => (
                  <li
                    key={step}
                    className="flex items-center gap-2.5 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2.5 font-medium"
                  >
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-xs font-bold text-white">
                      {num}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Trust and safety */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-emerald-200/70 bg-gradient-to-r from-emerald-50/60 via-white to-white p-6 shadow-soft sm:flex-row sm:items-center sm:p-8">
          <div className="flex items-start gap-4">
            <div className="rounded-2xl bg-emerald-100/80 p-3.5 text-emerald-700">
              <ShieldCheck className="h-7 w-7" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Trust, Verification & Job Moderation
              </h2>
              <p className="mt-1 max-w-2xl text-sm leading-relaxed text-slate-600">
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
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              Privacy Policy
            </Link>
            <Link
              href="/contact"
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              Report Abuse / Contact
            </Link>
          </div>
        </div>
      </section>

      {/* 8. Job seeker and employer CTA bands */}
      <section className="border-t border-slate-800 bg-gradient-to-b from-slate-900 to-slate-950 text-white">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:px-8">
          <div className="rounded-2xl border border-slate-800 bg-slate-800/50 p-7 backdrop-blur">
            <h2 className="text-xl font-bold">Find your next opportunity</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              Browse live vacancies across verified employers and manage your
              applications from one candidate workspace.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/jobs"
                className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-brand-500"
              >
                Find Jobs
              </Link>
              <Link
                href="/register?role=candidate"
                className="rounded-xl border border-slate-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
              >
                Create free candidate account
              </Link>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-800/50 p-7 backdrop-blur">
            <h2 className="text-xl font-bold">
              Hiring? Reach relevant candidates
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">
              Set up your company workspace, invite recruiters, publish
              moderated jobs, and run structured interviews.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                href="/register?role=employer&next=/employer/company"
                className="rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 shadow-sm transition hover:bg-slate-100"
              >
                Post a Job
              </Link>
              <Link
                href="/about"
                className="rounded-xl border border-slate-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800"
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
