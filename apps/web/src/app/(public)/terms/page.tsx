'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { LegalDocType } from '@job-portal/shared';
import { LegalPageView } from '@/components/public/legal-page-view';

function TermsInner() {
  const sp = useSearchParams();
  const docParam = sp.get('doc');
  const docType =
    docParam === LegalDocType.EMPLOYER_AGREEMENT
      ? LegalDocType.EMPLOYER_AGREEMENT
      : docParam === LegalDocType.CANDIDATE_AGREEMENT
        ? LegalDocType.CANDIDATE_AGREEMENT
        : LegalDocType.TERMS;

  const label =
    docType === LegalDocType.EMPLOYER_AGREEMENT
      ? 'Employer Agreement'
      : docType === LegalDocType.CANDIDATE_AGREEMENT
        ? 'Candidate Agreement'
        : 'Terms of Use';

  return <LegalPageView docType={docType} breadcrumbLabel={label} />;
}

export default function TermsPage() {
  return (
    <Suspense fallback={null}>
      <TermsInner />
    </Suspense>
  );
}
