import type { Metadata } from 'next';
import {
  PublicCompanyDto,
  PublicJobCardDto,
  TaxonomyItemDto,
} from '@job-portal/shared';
import { apiGet } from '@/lib/api-client';
import { HomeClient } from '@/components/public/home-client';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Home — Discover Verified Jobs & Employers',
  alternates: { canonical: '/' },
};

export default async function HomePage() {
  let categories: TaxonomyItemDto[] = [];
  let jobs: PublicJobCardDto[] = [];
  let companies: PublicCompanyDto[] = [];
  let loadError: string | null = null;

  try {
    const [tax, jobList, companyList] = await Promise.all([
      apiGet<{ categories: TaxonomyItemDto[] }>('/public/taxonomy', {
        cache: 'no-store',
      }),
      apiGet<PublicJobCardDto[]>('/jobs?limit=6&sort=newest', {
        cache: 'no-store',
      }),
      apiGet<PublicCompanyDto[]>('/companies?limit=6', { cache: 'no-store' }),
    ]);
    categories = tax.categories ?? [];
    jobs = jobList ?? [];
    companies = companyList ?? [];
  } catch {
    loadError = null; // HomeClient falls back to client-side fetch if SSR cannot reach API
  }

  return (
    <HomeClient
      initialCategories={categories}
      initialJobs={jobs}
      initialCompanies={companies}
      initialLoadError={loadError}
    />
  );
}
