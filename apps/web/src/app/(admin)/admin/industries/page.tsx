import React from 'react';
import { TaxonomyManager } from '@/components/admin/taxonomy-manager';

export default function AdminIndustriesPage() {
  return (
    <TaxonomyManager
      kind="industries"
      title="Industries"
      description="Manage employer and job industry classifications."
    />
  );
}
