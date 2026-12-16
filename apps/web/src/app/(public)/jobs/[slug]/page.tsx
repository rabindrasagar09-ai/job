import type { Metadata } from 'next';
import { PublicJobCardDto, PublicJobDetailDto } from '@job-portal/shared';
import { apiGet } from '@/lib/api-client';
import { JobDetailClient } from '@/components/public/job-detail-client';

export const dynamic = 'force-dynamic';

interface JobDetailPayload {
  job: PublicJobDetailDto;
  similarJobs: PublicJobCardDto[];
  companyOtherJobs: PublicJobCardDto[];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  try {
    const data = await apiGet<JobDetailPayload>(`/jobs/slug/${slug}`, {
      cache: 'no-store',
    });
    const j = data.job;
    return {
      title: `${j.title} at ${j.company.name}`,
      description:
        j.descriptionPlain?.slice(0, 160) ||
        `Apply for ${j.title} at ${j.company.name}`,
      alternates: { canonical: `/jobs/${j.slug}` },
    };
  } catch {
    return {
      title: 'Job Detail',
      alternates: { canonical: `/jobs/${slug}` },
    };
  }
}

export default async function JobDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  let initialData: JobDetailPayload | null = null;

  try {
    initialData = await apiGet<JobDetailPayload>(`/jobs/slug/${slug}`, {
      cache: 'no-store',
    });
  } catch {
    initialData = null;
  }

  const structuredData = initialData?.job
    ? {
        '@context': 'https://schema.org',
        '@type': 'JobPosting',
        title: initialData.job.title,
        description:
          initialData.job.descriptionPlain || initialData.job.description,
        datePosted: initialData.job.publishedAt,
        ...(initialData.job.deadline
          ? { validThrough: initialData.job.deadline }
          : {}),
        employmentType: initialData.job.employmentType.toUpperCase(),
        hiringOrganization: {
          '@type': 'Organization',
          name: initialData.job.company.name,
        },
        jobLocationType:
          initialData.job.workMode === 'remote' ? 'TELECOMMUTE' : undefined,
        ...(initialData.job.location?.city
          ? {
              jobLocation: {
                '@type': 'Place',
                address: {
                  '@type': 'PostalAddress',
                  addressLocality: initialData.job.location.city,
                  addressRegion: initialData.job.location.state,
                  addressCountry: initialData.job.location.country || 'IN',
                },
              },
            }
          : {}),
        ...(initialData.job.isSalaryDisclosed && initialData.job.salary
          ? {
              baseSalary: {
                '@type': 'MonetaryAmount',
                currency: initialData.job.salary.currency,
                value: {
                  '@type': 'QuantitativeValue',
                  minValue: initialData.job.salary.minMinor / 100,
                  maxValue: initialData.job.salary.maxMinor / 100,
                  unitText: initialData.job.salary.payPeriod.toUpperCase(),
                },
              },
            }
          : {}),
      }
    : null;

  return (
    <>
      {structuredData && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
      )}
      <JobDetailClient initialData={initialData} />
    </>
  );
}
