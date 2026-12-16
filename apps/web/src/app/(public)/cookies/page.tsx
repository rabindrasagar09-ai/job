import React from 'react';
import type { Metadata } from 'next';
import { LegalDocType } from '@job-portal/shared';
import { LegalPageView } from '@/components/public/legal-page-view';

export const metadata: Metadata = {
  title: 'Cookies Policy',
  alternates: { canonical: '/cookies' },
};

export default function CookiesPage() {
  return (
    <LegalPageView
      docType={LegalDocType.COOKIES}
      breadcrumbLabel="Cookies Policy"
    />
  );
}
