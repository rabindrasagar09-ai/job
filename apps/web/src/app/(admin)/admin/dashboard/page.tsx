'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiGet } from '@/lib/api-client';
import { PageHeader } from '@/components/layout/public-layout';
import { StatCard } from '@/components/ui/data-display';
import { LoadingSkeleton } from '@/components/ui/feedback';

interface AdminDashboardMetrics {
  totalUsers: number;
  totalCompanies: number;
  pendingVerifications: number;
  pendingJobs: number;
  publishedJobs: number;
  openReports: number;
  totalApplications: number;
  succeededPaymentsCount: number;
}

export default function AdminDashboardPage() {
  const [metrics, setMetrics] = useState<AdminDashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiGet<AdminDashboardMetrics>('/admin/dashboard')
      .then(setMetrics)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingSkeleton rows={4} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Admin Overview"
        description="Real-time queues for verification, moderation, trust/safety reports, and marketplace metrics."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/admin/companies"
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Review Pending Items
            </Link>
            <Link
              href="/admin/reports"
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              Open Reports
            </Link>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Pending Verifications"
          value={metrics?.pendingVerifications ?? 0}
          hint={`Total companies: ${metrics?.totalCompanies ?? 0}`}
        />
        <StatCard
          label="Jobs Pending Moderation"
          value={metrics?.pendingJobs ?? 0}
          hint={`Published jobs: ${metrics?.publishedJobs ?? 0}`}
        />
        <StatCard
          label="Open Job Reports"
          value={metrics?.openReports ?? 0}
        />
        <StatCard
          label="Total Users"
          value={metrics?.totalUsers ?? 0}
          hint={`Applications: ${metrics?.totalApplications ?? 0}`}
        />
      </div>
    </div>
  );
}
