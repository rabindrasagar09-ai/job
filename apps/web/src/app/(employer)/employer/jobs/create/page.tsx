import React from 'react';
import { PageHeader } from '@/components/layout/public-layout';
import { JobWizard } from '@/components/recruitment/job-wizard';

export default function CreateJobPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Create Job Posting"
        description="Complete the eight-step job wizard. Drafts autosave without making the job public."
        breadcrumbs={[
          { label: 'Employer', href: '/employer/dashboard' },
          { label: 'Jobs', href: '/employer/jobs' },
          { label: 'Create' },
        ]}
      />
      <JobWizard />
    </div>
  );
}
