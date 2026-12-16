'use client';

import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { CandidateEducationDto } from '@job-portal/shared';
import { apiGet, apiRequest, ApiClientError } from '@/lib/api-client';
import { formatDateOnly } from '@/lib/format';
import { useToast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/public-layout';
import { DatePicker, TextField } from '@/components/ui/forms';
import { EmptyState, LoadingSkeleton } from '@/components/ui/feedback';

export default function CandidateEducationPage() {
  const { pushToast } = useToast();
  const [items, setItems] = useState<CandidateEducationDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [institution, setInstitution] = useState('');
  const [qualification, setQualification] = useState('');
  const [fieldOfStudy, setFieldOfStudy] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isCurrent, setIsCurrent] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      setItems(await apiGet<CandidateEducationDto[]>('/candidate/education'));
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
      await apiRequest('/candidate/education', {
        method: 'POST',
        body: {
          institution,
          qualification,
          fieldOfStudy: fieldOfStudy || null,
          startDate,
          endDate: isCurrent || !endDate ? null : endDate,
          isCurrent,
        },
      });
      setInstitution('');
      setQualification('');
      setFieldOfStudy('');
      setStartDate('');
      setEndDate('');
      setIsCurrent(false);
      await load();
      pushToast({ variant: 'success', title: 'Education record added' });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Failed to save',
        description:
          err instanceof ApiClientError ? err.message : 'Check fields.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Education"
        description="Add academic qualifications and institutions."
      />

      <form
        onSubmit={handleAdd}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 className="text-base font-bold text-slate-900">Add Education</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Institution"
            required
            value={institution}
            onChange={(e) => setInstitution(e.target.value)}
          />
          <TextField
            label="Qualification / Degree"
            required
            value={qualification}
            onChange={(e) => setQualification(e.target.value)}
          />
          <TextField
            label="Field of Study"
            value={fieldOfStudy}
            onChange={(e) => setFieldOfStudy(e.target.value)}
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
          Currently studying here
        </label>
        <button
          type="submit"
          className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700"
        >
          Add Education
        </button>
      </form>

      {loading ? (
        <LoadingSkeleton rows={2} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No education records yet"
          description="Add your degrees or certifications above."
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
                  {item.qualification}
                  {item.fieldOfStudy ? ` in ${item.fieldOfStudy}` : ''}
                </p>
                <p className="text-sm text-slate-600">{item.institution}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {formatDateOnly(item.startDate)} –{' '}
                  {item.isCurrent ? 'Present' : formatDateOnly(item.endDate)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Delete education record"
                onClick={async () => {
                  await apiRequest(`/candidate/education/${item.id}`, {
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
