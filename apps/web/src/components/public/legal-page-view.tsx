'use client';

import React, { useEffect, useState } from 'react';
import { LegalDocType } from '@job-portal/shared';
import { apiGet } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { PageHeader } from '@/components/layout/public-layout';
import { Alert } from '@/components/ui/alert';
import { LoadingSkeleton } from '@/components/ui/feedback';

interface LegalDocResponse {
  id: string;
  type: LegalDocType;
  title: string;
  contentMarkdown: string;
  version: number;
  disclaimerNote: string;
  updatedAt: string;
  versions: Array<{ version: number; title: string; updatedAt: string }>;
}

export function LegalPageView({
  docType,
  breadcrumbLabel,
}: {
  docType: LegalDocType;
  breadcrumbLabel: string;
}) {
  const [doc, setDoc] = useState<LegalDocResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void apiGet<LegalDocResponse>(`/public/legal/${docType}`)
      .then(setDoc)
      .finally(() => setLoading(false));
  }, [docType]);

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl p-8">
        <LoadingSkeleton rows={3} />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <PageHeader
        title={doc?.title || breadcrumbLabel}
        description={`Version ${doc?.version ?? 0} • Updated ${formatDateTime(doc?.updatedAt)}`}
        breadcrumbs={[
          { label: 'Home', href: '/' },
          { label: breadcrumbLabel },
        ]}
      />

      <Alert variant="info" className="mb-6">
        {doc?.disclaimerNote ||
          'Content must be reviewed by qualified counsel before launch.'}
      </Alert>

      <article className="whitespace-pre-line rounded-xl border border-slate-200 bg-white p-6 text-sm leading-relaxed text-slate-800 shadow-sm">
        {doc?.contentMarkdown}
      </article>

      {doc && doc.versions.length > 0 && (
        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-sm font-bold text-slate-900">Version History</h2>
          <ul className="mt-2 space-y-1 text-xs text-slate-600">
            {doc.versions.map((v) => (
              <li key={v.version}>
                v{v.version} — {v.title} ({formatDateTime(v.updatedAt)})
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
