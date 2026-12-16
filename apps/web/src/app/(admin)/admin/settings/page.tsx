'use client';

import React, { useEffect, useState } from 'react';
import {
  LegalDocType,
  OwnerDecisionSettingItem,
} from '@job-portal/shared';
import { apiGet, apiRequest, ApiClientError } from '@/lib/api-client';
import { useToast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/public-layout';
import { SelectField, TextField } from '@/components/ui/forms';
import { LoadingSkeleton } from '@/components/ui/feedback';
import { Alert } from '@/components/ui/alert';

export default function AdminSettingsPage() {
  const { pushToast } = useToast();
  const [settings, setSettings] = useState<OwnerDecisionSettingItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [legalType, setLegalType] = useState<LegalDocType>(LegalDocType.PRIVACY);
  const [legalTitle, setLegalTitle] = useState('');
  const [legalBody, setLegalBody] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      setSettings(await apiGet<OwnerDecisionSettingItem[]>('/admin/settings'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const updateSetting = async (
    item: OwnerDecisionSettingItem,
    nextVal: unknown,
    signedOff: boolean,
  ) => {
    try {
      await apiRequest(`/admin/settings/${encodeURIComponent(item.key)}`, {
        method: 'PATCH',
        body: { currentValue: nextVal, ownerSignedOff: signedOff },
      });
      await load();
      pushToast({ variant: 'success', title: `Updated ${item.label}` });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Update failed',
        description:
          err instanceof ApiClientError ? err.message : 'Check value.',
      });
    }
  };

  const publishLegal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest(`/admin/legal/${legalType}`, {
        method: 'POST',
        body: { title: legalTitle, contentMarkdown: legalBody },
      });
      setLegalTitle('');
      setLegalBody('');
      pushToast({
        variant: 'success',
        title: 'New legal document version published',
      });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Publish failed',
        description:
          err instanceof ApiClientError ? err.message : 'Check fields.',
      });
    }
  };

  if (loading) return <LoadingSkeleton rows={5} />;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Platform Settings, Owner Decisions & Legal Pages"
        description="Configure unresolved owner decisions and publish versioned legal documents."
      />

      <Alert variant="warning" title="Owner Decisions Sign-Off Checklist">
        Items below represent open product/legal/quota decisions from the
        specification. Review and sign off each configuration before launch.
      </Alert>

      <section className="space-y-3">
        {settings.map((s) => (
          <div
            key={s.key}
            className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <div className="max-w-xl">
              <p className="text-xs font-semibold uppercase text-slate-400">
                {s.category} • {s.key}
              </p>
              <p className="font-semibold text-slate-900">{s.label}</p>
              <p className="text-xs text-slate-600">{s.notes}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {typeof s.currentValue === 'boolean' ? (
                <button
                  type="button"
                  onClick={() =>
                    void updateSetting(s, !s.currentValue, s.ownerSignedOff)
                  }
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    s.currentValue
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {s.currentValue ? 'Enabled' : 'Disabled'}
                </button>
              ) : (
                <input
                  type="text"
                  defaultValue={String(s.currentValue ?? '')}
                  onBlur={(e) => {
                    if (e.target.value !== String(s.currentValue ?? '')) {
                      void updateSetting(s, e.target.value, s.ownerSignedOff);
                    }
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              )}

              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={s.ownerSignedOff}
                  onChange={(e) =>
                    void updateSetting(s, s.currentValue, e.target.checked)
                  }
                />
                Signed off
              </label>
            </div>
          </div>
        ))}
      </section>

      <form
        onSubmit={publishLegal}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 className="text-base font-bold text-slate-900">
          Publish Versioned Legal Document
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <SelectField
            label="Document Type"
            required
            value={legalType}
            onChange={(e) => setLegalType(e.target.value as LegalDocType)}
            options={Object.values(LegalDocType).map((t) => ({
              value: t,
              label: t.replace(/_/g, ' '),
            }))}
          />
          <TextField
            label="Document Title"
            required
            value={legalTitle}
            onChange={(e) => setLegalTitle(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-800">
            Content (Counsel-Reviewed) <span className="text-red-600">*</span>
          </label>
          <textarea
            required
            minLength={20}
            rows={6}
            value={legalBody}
            onChange={(e) => setLegalBody(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          className="rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white"
        >
          Publish New Version
        </button>
      </form>
    </div>
  );
}
