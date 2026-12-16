'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Trash2 } from 'lucide-react';
import { apiGet, apiRequest } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { useToast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/public-layout';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState, LoadingSkeleton } from '@/components/ui/feedback';

interface SavedJobRow {
  id: string;
  jobId: string;
  jobSlug: string;
  jobTitle: string;
  companyName: string;
  status: string;
  isOpen: boolean;
  savedAt: string;
}

export default function CandidateSavedJobsPage() {
  const { pushToast } = useToast();
  const [items, setItems] = useState<SavedJobRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      setItems(await apiGet<SavedJobRow[]>('/candidate/saved-jobs'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Saved Jobs"
        description="Vacancies you bookmarked. Closed or expired roles are clearly flagged."
      />

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No saved jobs"
          description="Save interesting roles from job search to revisit them here."
          action={
            <Link
              href="/jobs"
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Browse Jobs
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div>
                <Link
                  href={`/jobs/${item.jobSlug}`}
                  className="font-semibold text-slate-900 hover:text-brand-600"
                >
                  {item.jobTitle}
                </Link>
                <p className="text-xs text-slate-600">
                  {item.companyName} • Saved {formatDateTime(item.savedAt)}
                </p>
                {!item.isOpen && (
                  <p className="mt-1 text-xs font-medium text-amber-700">
                    This vacancy is currently {item.status} and not accepting
                    applications.
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <StatusBadge status={item.status} />
                <button
                  type="button"
                  aria-label="Remove saved job"
                  onClick={async () => {
                    await apiRequest(`/candidate/saved-jobs/${item.jobId}`, {
                      method: 'DELETE',
                    });
                    pushToast({ variant: 'success', title: 'Removed saved job' });
                    await load();
                  }}
                  className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
