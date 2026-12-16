import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/layout/public-layout';

export const metadata: Metadata = {
  title: 'About',
  alternates: { canonical: '/about' },
};

export default function AboutPage() {
  const brandName =
    process.env.NEXT_PUBLIC_APP_NAME || '[Brand Name Placeholder]';

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <PageHeader
        title={`About ${brandName}`}
        description="Multi-tenant job discovery and hiring marketplace."
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'About' }]}
      />

      <div className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm text-sm leading-relaxed text-slate-700">
        <section>
          <h2 className="text-lg font-bold text-slate-900">Platform Purpose</h2>
          <p className="mt-2">
            {brandName} connects independent employers and job seekers in a
            structured, tenant-isolated recruitment marketplace. Companies
            register, submit verification evidence, collaborate with recruiters,
            and manage applicant pipelines. Candidates build a single profile,
            store private scanned resumes, and apply across companies.
          </p>
        </section>

        <section>
          <h2 className="text-lg font-bold text-slate-900">
            How Employer Tools Work
          </h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>
              <strong>Verification:</strong> Companies submit registration
              details and private verification documents for platform admin
              review.
            </li>
            <li>
              <strong>Role-Based Teams:</strong> Owners invite admins,
              recruiters, and read-only hiring manager viewers with optional
              job-level access boundaries.
            </li>
            <li>
              <strong>Moderation & Trust:</strong> Submitted jobs pass
              moderation checks before becoming publicly searchable.
            </li>
          </ul>
        </section>

        <div className="flex flex-wrap gap-3 pt-2">
          <Link
            href="/register?role=employer&next=/employer/company"
            className="rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
          >
            Create Employer Account
          </Link>
          <Link
            href="/jobs"
            className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            Browse Open Jobs
          </Link>
        </div>
      </div>
    </div>
  );
}
