'use client';

import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { CandidateExperienceDto } from '@job-portal/shared';
import { apiGet, apiRequest, ApiClientError } from '@/lib/api-client';
import { formatDateOnly } from '@/lib/format';
import { useToast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/public-layout';
import { DatePicker, TextField } from '@/components/ui/forms';
import { EmptyState, LoadingSkeleton } from '@/components/ui/feedback';

export default function CandidateExperiencePage() {
  const { pushToast } = useToast();
  const [items, setItems] = useState<CandidateExperienceDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [employer, setEmployer] = useState('');
  const [designation, setDesignation] = useState('');
  const [location, setLocation] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isCurrent, setIsCurrent] = useState(false);
  const [summary, setSummary] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      setItems(await apiGet<CandidateExperienceDto[]>('/candidate/experience'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/candidate/experience', {
        method: 'POST',
        body: {
          employer,
          designation,
          location: location || null,
          startDate,
          endDate: isCurrent || !endDate ? null : endDate,
          isCurrent,
          summary: summary || null,
        },
      });
      setEmployer('');
      setDesignation('');
      setLocation('');
      setStartDate('');
      setEndDate('');
      setIsCurrent(false);
      setSummary('');
      await load();
      pushToast({ variant: 'success', title: 'Experience added' });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Save failed',
        description:
          err instanceof ApiClientError ? err.message : 'Check fields.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Work Experience"
        description="Manage your employment history and roles."
      />

      <form
        onSubmit={handleAdd}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 className="text-base font-bold text-slate-900">Add Role</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Employer"
            required
            value={employer}
            onChange={(e) => setEmployer(e.target.value)}
          />
          <TextField
            label="Designation / Job Title"
            required
            value={designation}
            onChange={(e) => setDesignation(e.target.value)}
          />
          <TextField
            label="Location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />
          <DatePicker
            label="Start Date"
            required
            value={startDate}
            onChange={setStartDate}
          />
          {!isCurrent && (
            <DatePicker
              label="End Date"
              value={endDate}
              onChange={setEndDate}
            />
          )}
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={isCurrent}
            onChange={(e) => setIsCurrent(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300"
          />
          I currently work here
        </label>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-800">
            Role Summary
          </label>
          <textarea
            rows={3}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700"
        >
          Add Experience
        </button>
      </form>

      {loading ? (
        <LoadingSkeleton rows={2} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No work experience added yet"
          description="Add your current or past employment details above."
        />
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex items-start justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div>
                <p className="font-semibold text-slate-900">
                  {item.designation}
                </p>
                <p className="text-sm text-slate-600">
                  {item.employer}
                  {item.location ? ` • ${item.location}` : ''}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {formatDateOnly(item.startDate)} –{' '}
                  {item.isCurrent ? 'Present' : formatDateOnly(item.endDate)}
                </p>
                {item.summary && (
                  <p className="mt-2 text-sm text-slate-700">{item.summary}</p>
                )}
              </div>
              <button
                type="button"
                aria-label="Delete experience"
                onClick={async () => {
                  await apiRequest(`/candidate/experience/${item.id}`, {
                    method: 'DELETE',
                  });
                  await load();
                }}
                className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
