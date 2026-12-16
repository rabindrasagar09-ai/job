'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { PublicJobCardDto, TaxonomyItemDto } from '@job-portal/shared';
import { apiGet, apiGetWithMeta } from '@/lib/api-client';
import { PageHeader } from '@/components/layout/public-layout';
import { EmptyState, LoadingSkeleton } from '@/components/ui/feedback';
import { JobCard } from '@/components/recruitment/job-card';
import { Pagination } from '@/components/ui/pagination';

export default function CategoryListingPage() {
  const params = useParams<{ slug: string }>();
  const [category, setCategory] = useState<TaxonomyItemDto | null>(null);
  const [jobs, setJobs] = useState<PublicJobCardDto[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [notFound, setNotFound] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        setNotFound(false);
        const cat = await apiGet<TaxonomyItemDto>(
          `/public/categories/${params.slug}`,
        );
        setCategory(cat);
        const res = await apiGetWithMeta<PublicJobCardDto[]>(
          `/jobs?category=${encodeURIComponent(params.slug)}&page=${page}&limit=20`,
        );
        setJobs(res.data || []);
        setTotal(res.meta.total ?? res.data.length);
        setTotalPages(res.meta.totalPages ?? 1);
      } catch {
        setNotFound(true);
      } finally {
        setLoading(false);
      }
    })();
  }, [params.slug, page]);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl p-8">
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  if (notFound || !category) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <EmptyState
          title="Category not found or inactive"
          description="This career category is either unavailable or has been deactivated."
          action={
            <Link
              href="/jobs"
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Browse all jobs
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <PageHeader
        title={`${category.name} Jobs`}
        description={category.description || undefined}
        breadcrumbs={[
          { label: 'Home', href: '/' },
          { label: 'Jobs', href: '/jobs' },
          { label: category.name },
        ]}
        actions={
          <Link
            href={`/jobs?category=${encodeURIComponent(category.slug)}`}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            Open with full search filters
          </Link>
        }
      />

      {jobs.length === 0 ? (
        <EmptyState
          title={`No open ${category.name} jobs right now`}
          description="Check back soon or browse all published vacancies."
          action={
            <Link
              href="/jobs"
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Explore all jobs
            </Link>
          }
        />
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {jobs.map((job) => (
              <JobCard key={job.id} job={job} />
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
