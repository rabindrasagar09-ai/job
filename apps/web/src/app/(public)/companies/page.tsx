'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { BadgeCheck, Building2, MapPin } from 'lucide-react';
import { PublicCompanyDto, TaxonomyItemDto } from '@job-portal/shared';
import { apiGet, apiGetWithMeta } from '@/lib/api-client';
import { PageHeader } from '@/components/layout/public-layout';
import { FilterBar } from '@/components/ui/data-display';
import { EmptyState, LoadingSkeleton } from '@/components/ui/feedback';
import { Pagination } from '@/components/ui/pagination';
import { Alert } from '@/components/ui/alert';

export default function CompaniesDirectoryPage() {
  const [q, setQ] = useState('');
  const [industryId, setIndustryId] = useState('');
  const [industries, setIndustries] = useState<TaxonomyItemDto[]>([]);
  const [companies, setCompanies] = useState<PublicCompanyDto[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void apiGet<{ industries: TaxonomyItemDto[] }>('/public/taxonomy')
      .then((t) => setIndustries(t.industries || []))
      .catch(() => undefined);
  }, []);

  const loadCompanies = async (nextPage = page) => {
    try {
      setLoading(true);
      setError(null);
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (industryId) params.set('industryId', industryId);
      params.set('page', String(nextPage));
      params.set('limit', '18');
      const res = await apiGetWithMeta<PublicCompanyDto[]>(
        `/companies?${params.toString()}`,
      );
      setCompanies(res.data || []);
      setTotal(res.meta.total ?? res.data.length);
      setTotalPages(res.meta.totalPages ?? 1);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load companies.',
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCompanies(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title="Companies Directory"
        description="Browse verified company profiles and their published job openings."
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Companies' }]}
      />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          void loadCompanies(1);
        }}
        className="mb-6"
      >
        <FilterBar
          onClear={() => {
            setQ('');
            setIndustryId('');
            setPage(1);
            void loadCompanies(1);
          }}
        >
          <div className="min-w-[220px] flex-1">
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Company name
            </label>
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search companies..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">
              Industry
            </label>
            <select
              value={industryId}
              onChange={(e) => setIndustryId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">All industries</option>
              {industries.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            Search
          </button>
        </FilterBar>
      </form>

      {error && (
        <Alert variant="error" title="Error loading companies" className="mb-6">
          {error}
        </Alert>
      )}

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : companies.length === 0 ? (
        <EmptyState
          title="No verified companies found"
          description="Only companies with approved verification appear in the public directory."
          icon={<Building2 className="h-8 w-8" />}
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
                        className="h-12 w-12 rounded-lg border border-slate-200 object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-lg bg-slate-100 text-sm font-bold text-slate-700">
                        {c.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h2 className="font-semibold text-slate-900">
                          {c.name}
                        </h2>
                        {c.isVerified && (
                          <BadgeCheck className="h-4 w-4 text-emerald-600" />
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        {c.industryName || 'Industry not specified'}
                        {c.size ? ` • ${c.size} employees` : ''}
                      </p>
                    </div>
                  </div>
                  {c.about && (
                    <p className="mt-3 line-clamp-3 text-sm text-slate-600">
                      {c.about}
                    </p>
                  )}
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                  <span className="inline-flex items-center gap-1 text-slate-500">
                    <MapPin className="h-3.5 w-3.5" />
                    {c.location?.city || c.location?.country || 'Remote'}
                  </span>
                  <span className="font-semibold text-brand-600">
                    {c.openJobsCount ?? 0} open jobs →
                  </span>
                </div>
              </Link>
            ))}
          </div>
          <div className="mt-8">
            <Pagination
              page={page}
              totalPages={totalPages}
              total={total}
              onPageChange={setPage}
            />
          </div>
        </>
      )}
    </div>
  );
}
