'use client';

import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { AlertFrequency, JobAlertDto, WorkMode } from '@job-portal/shared';
import { apiGet, apiRequest, ApiClientError } from '@/lib/api-client';
import { useToast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/public-layout';
import { SelectField, TextField } from '@/components/ui/forms';
import { EmptyState, LoadingSkeleton } from '@/components/ui/feedback';
import { StatusBadge } from '@/components/ui/status-badge';

export default function CandidateJobAlertsPage() {
  const { pushToast } = useToast();
  const [alerts, setAlerts] = useState<JobAlertDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [keyword, setKeyword] = useState('');
  const [location, setLocation] = useState('');
  const [workMode, setWorkMode] = useState('');
  const [frequency, setFrequency] = useState<AlertFrequency>(
    AlertFrequency.DAILY,
  );

  const load = async () => {
    setLoading(true);
    try {
      setAlerts(await apiGet<JobAlertDto[]>('/candidate/job-alerts'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/candidate/job-alerts', {
        method: 'POST',
        body: {
          name,
          keyword: keyword || undefined,
          location: location || undefined,
          workMode: workMode || undefined,
          frequency,
        },
      });
      setName('');
      setKeyword('');
      setLocation('');
      setWorkMode('');
      await load();
      pushToast({ variant: 'success', title: 'Job alert created' });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Could not create alert',
        description:
          err instanceof ApiClientError ? err.message : 'Check fields.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Job Alerts"
        description="Receive deduplicated alerts when matching published jobs appear."
      />

      <form
        onSubmit={handleCreate}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 className="text-base font-bold text-slate-900">Create Alert</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <TextField
            label="Alert Name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Bengaluru Backend Roles"
          />
          <TextField
            label="Keyword"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="e.g. NestJS, React"
          />
          <TextField
            label="City / Location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="e.g. Bengaluru"
          />
          <SelectField
            label="Work Mode"
            value={workMode}
            onChange={(e) => setWorkMode(e.target.value)}
            placeholder="Any mode"
            options={Object.values(WorkMode).map((w) => ({
              value: w,
              label: w,
            }))}
          />
          <SelectField
            label="Frequency"
            required
            value={frequency}
            onChange={(e) => setFrequency(e.target.value as AlertFrequency)}
            options={Object.values(AlertFrequency).map((f) => ({
              value: f,
              label: f,
            }))}
          />
        </div>
        <button
          type="submit"
          className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700"
        >
          Save Alert
        </button>
      </form>

      {loading ? (
        <LoadingSkeleton rows={2} />
      ) : alerts.length === 0 ? (
        <EmptyState
          title="No job alerts configured"
          description="Create an alert above to get notified of new matching vacancies."
        />
      ) : (
        <div className="space-y-3">
          {alerts.map((a) => (
            <div
              key={a.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-slate-900">{a.name}</p>
                  <StatusBadge status={a.active ? 'active' : 'paused'} />
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Keyword: {a.keyword || 'Any'} • Location:{' '}
                  {a.location || 'Any'} • Mode: {a.workMode || 'Any'} •
                  Frequency: {a.frequency}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/candidate/job-alerts/${a.id}`, {
                      method: 'PATCH',
                      body: { active: !a.active },
                    });
                    await load();
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {a.active ? 'Pause' : 'Enable'}
                </button>
                <button
                  type="button"
                  aria-label="Delete alert"
                  onClick={async () => {
                    await apiRequest(`/candidate/job-alerts/${a.id}`, {
                      method: 'DELETE',
                    });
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
