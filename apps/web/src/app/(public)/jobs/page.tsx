'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Search } from 'lucide-react';
import {
  EmploymentType,
  PlatformRole,
  PublicJobCardDto,
  TaxonomyItemDto,
  WorkMode,
} from '@job-portal/shared';
import { apiGet, apiGetWithMeta, apiRequest, ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/public-layout';
import { FilterBar } from '@/components/ui/data-display';
import { EmptyState, LoadingSkeleton } from '@/components/ui/feedback';
import { Alert } from '@/components/ui/alert';
import { Pagination } from '@/components/ui/pagination';
import { JobCard } from '@/components/recruitment/job-card';

function JobsSearchInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { auth } = useAuth();
  const { pushToast } = useToast();

  const [q, setQ] = useState(searchParams.get('q') || '');
  const [city, setCity] = useState(searchParams.get('city') || '');
  const [category, setCategory] = useState(searchParams.get('category') || '');
  const [industry, setIndustry] = useState(searchParams.get('industry') || '');
  const [workMode, setWorkMode] = useState(searchParams.get('workMode') || '');
  const [employmentType, setEmploymentType] = useState(
    searchParams.get('employmentType') || '',
  );
  const [minSalary, setMinSalary] = useState(
    searchParams.get('minSalary') || '',
  );
  const [maxExperienceMonths, setMaxExperienceMonths] = useState(
    searchParams.get('maxExperienceMonths') || '',
  );
  const [qualification, setQualification] = useState(
    searchParams.get('qualification') || '',
  );
  const [postedWindow, setPostedWindow] = useState(
    searchParams.get('postedWindow') || '',
  );
  const [sort, setSort] = useState(searchParams.get('sort') || 'newest');
  const [page, setPage] = useState(Number(searchParams.get('page')) || 1);

  const [categories, setCategories] = useState<TaxonomyItemDto[]>([]);
  const [industries, setIndustries] = useState<TaxonomyItemDto[]>([]);
  const [jobs, setJobs] = useState<PublicJobCardDto[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingJobId, setSavingJobId] = useState<string | null>(null);

  useEffect(() => {
    void apiGet<{
      categories: TaxonomyItemDto[];
      industries: TaxonomyItemDto[];
    }>('/public/taxonomy')
      .then((t) => {
        setCategories(t.categories || []);
        setIndustries(t.industries || []);
      })
      .catch(() => undefined);
  }, []);

  const fetchJobs = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (city.trim()) params.set('city', city.trim());
    if (category) params.set('category', category);
    if (industry) params.set('industry', industry);
    if (workMode) params.set('workMode', workMode);
    if (employmentType) params.set('employmentType', employmentType);
    if (minSalary) params.set('minSalary', String(Number(minSalary) * 100));
    if (maxExperienceMonths) {
      params.set('maxExperienceMonths', maxExperienceMonths);
    }
    if (qualification.trim()) params.set('qualification', qualification.trim());
    if (postedWindow) params.set('postedWindow', postedWindow);
    if (sort) params.set('sort', sort);
    params.set('page', String(page));
    params.set('limit', '20');

    try {
      const res = await apiGetWithMeta<PublicJobCardDto[]>(
        `/jobs?${params.toString()}`,
      );
      setJobs(res.data || []);
      setTotal(res.meta.total ?? res.data.length);
      setTotalPages(res.meta.totalPages ?? 1);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to fetch job listings.',
      );
    } finally {
      setLoading(false);
    }
  }, [
    q,
    city,
    category,
    industry,
    workMode,
    employmentType,
    minSalary,
    maxExperienceMonths,
    qualification,
    postedWindow,
    sort,
    page,
  ]);

  useEffect(() => {
    void fetchJobs();
  }, [fetchJobs]);

  const applyUrlFilters = (nextPage = 1) => {
    setPage(nextPage);
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (city.trim()) params.set('city', city.trim());
    if (category) params.set('category', category);
    if (industry) params.set('industry', industry);
    if (workMode) params.set('workMode', workMode);
    if (employmentType) params.set('employmentType', employmentType);
    if (minSalary) params.set('minSalary', minSalary);
    if (maxExperienceMonths) {
      params.set('maxExperienceMonths', maxExperienceMonths);
    }
    if (qualification.trim()) params.set('qualification', qualification.trim());
    if (postedWindow) params.set('postedWindow', postedWindow);
    if (sort) params.set('sort', sort);
    if (nextPage > 1) params.set('page', String(nextPage));
    const qs = params.toString();
    router.replace(qs ? `/jobs?${qs}` : '/jobs');
  };

  const clearAll = () => {
    setQ('');
    setCity('');
    setCategory('');
    setIndustry('');
    setWorkMode('');
    setEmploymentType('');
    setMinSalary('');
    setMaxExperienceMonths('');
    setQualification('');
    setPostedWindow('');
    setSort('newest');
    setPage(1);
    router.replace('/jobs');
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
        title: 'Candidate account required to save jobs',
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
      } else {
        await apiRequest(`/candidate/saved-jobs/${job.id}`, {
          method: 'POST',
        });
        setJobs((prev) =>
          prev.map((j) => (j.id === job.id ? { ...j, isSaved: true } : j)),
        );
      }
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Save failed',
        description:
          err instanceof ApiClientError ? err.message : 'Please retry.',
      });
    } finally {
      setSavingJobId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="Find Jobs"
        description="Search moderated, published vacancies across verified employers."
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Jobs' }]}
      />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          applyUrlFilters(1);
        }}
        className="mb-4"
      >
        <FilterBar onClear={clearAll}>
          <div className="min-w-[200px] flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Keyword
            </label>
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Title, skills..."
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
              />
            </div>
          </div>

          <div className="min-w-[160px] flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-600">
              City / Location
            </label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="e.g. Bengaluru"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Industry
            </label>
            <select
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">All industries</option>
              {industries.map((i) => (
                <option key={i.id} value={i.slug}>
                  {i.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Work mode
            </label>
            <select
              value={workMode}
              onChange={(e) => setWorkMode(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Any mode</option>
              {Object.values(WorkMode).map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Employment type
            </label>
            <select
              value={employmentType}
              onChange={(e) => setEmploymentType(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Any type</option>
              {Object.values(EmploymentType).map((t) => (
                <option key={t} value={t}>
                  {t.replace(/_/g, ' ')}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Min disclosed salary
            </label>
            <input
              type="number"
              min={0}
              value={minSalary}
              onChange={(e) => setMinSalary(e.target.value)}
              placeholder="e.g. 600000"
              className="w-32 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Max exp (months)
            </label>
            <input
              type="number"
              min={0}
              value={maxExperienceMonths}
              onChange={(e) => setMaxExperienceMonths(e.target.value)}
              placeholder="e.g. 60"
              className="w-28 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Posted
            </label>
            <select
              value={postedWindow}
              onChange={(e) => setPostedWindow(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Any time</option>
              <option value="24h">Last 24 hours</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Sort
            </label>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="newest">Newest</option>
              <option value="relevance">Relevance</option>
              <option value="salary_desc">Disclosed Salary: High to Low</option>
              <option value="salary_asc">Disclosed Salary: Low to High</option>
            </select>
          </div>

          <button
            type="submit"
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            Apply Filters
          </button>
        </FilterBar>
      </form>

      <div className="mb-4 flex items-center justify-between text-sm text-slate-600">
        <p>
          Showing <span className="font-semibold text-slate-900">{total}</span>{' '}
          published job(s)
        </p>
      </div>

      {error && (
        <Alert variant="error" title="Search error" className="mb-6">
          {error}
        </Alert>
      )}

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : jobs.length === 0 ? (
        <EmptyState
          title="No matching published jobs"
          description="Try broadening your keywords, clearing filters, or searching another city."
          action={
            <button
              type="button"
              onClick={clearAll}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Reset all filters
            </button>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {jobs.map((job) => (
              <JobCard
                key={job.id}
                job={job}
                onToggleSave={handleToggleSave}
                saving={savingJobId === job.id}
              />
            ))}
          </div>
          <div className="mt-8">
            <Pagination
              page={page}
              totalPages={totalPages}
              total={total}
              onPageChange={(p) => applyUrlFilters(p)}
            />
          </div>
        </>
      )}
    </div>
  );
}

export default function JobsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl p-8">
          <LoadingSkeleton rows={4} />
        </div>
      }
    >
      <JobsSearchInner />
    </Suspense>
  );
}
