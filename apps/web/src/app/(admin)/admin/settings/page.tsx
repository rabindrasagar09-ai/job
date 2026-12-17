'use client';

import React, { useEffect, useState } from 'react';
import {
  LegalDocType,
  NotificationChannel,
  OwnerDecisionSettingItem,
} from '@job-portal/shared';
import { apiGet, apiRequest, ApiClientError } from '@/lib/api-client';
import { useToast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/public-layout';
import { SelectField, TextField } from '@/components/ui/forms';
import { LoadingSkeleton } from '@/components/ui/feedback';
import { Alert } from '@/components/ui/alert';

interface NotificationTemplateItem {
  _id: string;
  key: string;
  channel: NotificationChannel;
  subjectTemplate: string;
  bodyTemplate: string;
  version: number;
  active: boolean;
}

export default function AdminSettingsPage() {
  const { pushToast } = useToast();
  const [settings, setSettings] = useState<OwnerDecisionSettingItem[]>([]);
  const [templates, setTemplates] = useState<NotificationTemplateItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [legalType, setLegalType] = useState<LegalDocType>(LegalDocType.PRIVACY);
  const [legalTitle, setLegalTitle] = useState('');
  const [legalBody, setLegalBody] = useState('');

  const [tplKey, setTplKey] = useState('application.status_changed');
  const [tplChannel, setTplChannel] = useState<NotificationChannel>(
    NotificationChannel.EMAIL,
  );
  const [tplSubject, setTplSubject] = useState('');
  const [tplBody, setTplBody] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const [settingsRes, templatesRes] = await Promise.all([
        apiGet<OwnerDecisionSettingItem[]>('/admin/settings'),
        apiGet<NotificationTemplateItem[]>('/admin/templates'),
      ]);
      setSettings(settingsRes);
      setTemplates(templatesRes);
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

  const publishTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/admin/templates', {
        method: 'POST',
        body: {
          key: tplKey,
          channel: tplChannel,
          subjectTemplate: tplSubject,
          bodyTemplate: tplBody,
        },
      });
      await load();
      pushToast({
        variant: 'success',
        title: 'Notification template version published',
      });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Template publish failed',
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

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Versioned Notification Templates
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Active templates override default outbox/notification copy using{' '}
            <code>{'{{variable}}'}</code> placeholders (e.g.{' '}
            <code>{'{{jobTitle}}'}</code>, <code>{'{{newStatus}}'}</code>,{' '}
            <code>{'{{companyName}}'}</code>, <code>{'{{verifyUrl}}'}</code>).
          </p>
        </div>

        <form onSubmit={publishTemplate} className="space-y-4 border-b border-slate-100 pb-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Template Key"
              required
              value={tplKey}
              onChange={(e) => setTplKey(e.target.value)}
              placeholder="e.g. application.status_changed"
            />
            <SelectField
              label="Channel"
              required
              value={tplChannel}
              onChange={(e) =>
                setTplChannel(e.target.value as NotificationChannel)
              }
              options={Object.values(NotificationChannel).map((ch) => ({
                value: ch,
                label: ch.replace(/_/g, ' ').toUpperCase(),
              }))}
            />
          </div>
          <TextField
            label="Subject / Title Template"
            required
            value={tplSubject}
            onChange={(e) => setTplSubject(e.target.value)}
            placeholder="Application status updated: {{jobTitle}}"
          />
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-800">
              Body Template <span className="text-red-600">*</span>
            </label>
            <textarea
              required
              minLength={5}
              rows={4}
              value={tplBody}
              onChange={(e) => setTplBody(e.target.value)}
              placeholder="Your application status for {{jobTitle}} is now {{newStatus}}."
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white"
          >
            Publish Template Version
          </button>
        </form>

        <div className="divide-y divide-slate-100 text-sm">
          {templates.length === 0 ? (
            <p className="py-2 text-xs text-slate-500">
              No custom templates published yet; built-in defaults are active.
            </p>
          ) : (
            templates.map((tpl) => (
              <div
                key={tpl._id}
                className="flex flex-wrap items-start justify-between gap-3 py-3"
              >
                <div className="max-w-2xl">
                  <p className="font-semibold text-slate-900">
                    {tpl.key} • {tpl.channel} (v{tpl.version}){' '}
                    {tpl.active ? (
                      <span className="ml-1 rounded bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                        Active
                      </span>
                    ) : (
                      <span className="ml-1 rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-500">
                        Archived
                      </span>
                    )}
                  </p>
                  <p className="text-xs font-medium text-slate-700">
                    Subject: {tpl.subjectTemplate}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {tpl.bodyTemplate}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setTplKey(tpl.key);
                    setTplChannel(tpl.channel);
                    setTplSubject(tpl.subjectTemplate);
                    setTplBody(tpl.bodyTemplate);
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Load into Editor
                </button>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}
