import React from 'react';
import { TaxonomyManager } from '@/components/admin/taxonomy-manager';

export default function AdminCategoriesPage() {
  return (
    <TaxonomyManager
      kind="categories"
      title="Career Categories"
      description="Create, edit, and deactivate authoritative job categories and SEO slugs."
    />
  );
}
