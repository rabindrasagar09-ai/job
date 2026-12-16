import React from 'react';
import { TaxonomyManager } from '@/components/admin/taxonomy-manager';

export default function AdminSkillsPage() {
  return (
    <TaxonomyManager
      kind="skills"
      title="Skills Taxonomy"
      description="Maintain master skills normalized for candidate profiles and job requirements."
    />
  );
}
