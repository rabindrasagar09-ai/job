import React from 'react';
import type { Metadata } from 'next';
import { LegalDocType } from '@job-portal/shared';
import { LegalPageView } from '@/components/public/legal-page-view';

export const metadata: Metadata = {
  title: 'Privacy Policy',
  alternates: { canonical: '/privacy' },
};

export default function PrivacyPage() {
  return (
    <LegalPageView
      docType={LegalDocType.PRIVACY}
      breadcrumbLabel="Privacy Policy"
    />
  );
}
