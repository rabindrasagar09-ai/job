'use client';

import React, { useEffect, useState } from 'react';
import { apiGet, apiRequest, ApiClientError } from '@/lib/api-client';
import { PageHeader } from '@/components/layout/public-layout';
import { Alert } from '@/components/ui/alert';
import { TextField } from '@/components/ui/forms';
import { useToast } from '@/components/ui/toast';

interface PublicConfigDto {
  brandName: string;
  domain: string;
  supportEmail: string;
  grievanceOfficerName: string;
}

export default function ContactPage() {
  const { pushToast } = useToast();
  const [config, setConfig] = useState<PublicConfigDto | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    void apiGet<PublicConfigDto>('/public/config')
      .then(setConfig)
      .catch(() => undefined);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSubmitting(true);
      await apiRequest('/public/contact', {
        method: 'POST',
        body: { name, email, subject, message },
      });
      setSubmitted(true);
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
      pushToast({
        variant: 'success',
        title: 'Message submitted',
        description: 'Your support/grievance message has been queued.',
      });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Unable to send message',
        description:
          err instanceof ApiClientError ? err.message : 'Check your inputs.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const hasConfiguredContact = Boolean(config?.supportEmail);

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <PageHeader
        title="Contact, Support & Grievance"
        description="Reach the platform support or DPDP grievance team."
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: 'Contact' }]}
      />

      <div className="grid gap-8 md:grid-cols-5">
        <div className="space-y-4 md:col-span-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-bold text-slate-900">
              Configured Support Details
            </h2>
            {hasConfiguredContact ? (
              <dl className="mt-3 space-y-2 text-sm text-slate-700">
                <div>
                  <dt className="text-xs text-slate-500">Support Email</dt>
                  <dd className="font-medium">{config?.supportEmail}</dd>
                </div>
                {config?.grievanceOfficerName && (
                  <div>
                    <dt className="text-xs text-slate-500">
                      Grievance Officer
                    </dt>
                    <dd className="font-medium">
                      {config.grievanceOfficerName}
                    </dd>
                  </div>
                )}
              </dl>
            ) : (
              <Alert variant="warning" className="mt-3">
                <strong>Setup Placeholder:</strong> No production support or
                grievance email is configured yet. Administrators can set{' '}
                <code>support.contactEmail</code> and{' '}
                <code>support.grievanceOfficerName</code> in Admin Settings.
              </Alert>
            )}
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm md:col-span-3"
        >
          <h2 className="text-base font-bold text-slate-900">Send a Message</h2>
          {submitted && (
            <Alert variant="success">
              Thank you. Your inquiry has been recorded for review.
            </Alert>
          )}
          <TextField
            label="Full Name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <TextField
            label="Email Address"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <TextField
            label="Subject"
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
          />
          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-800">
              Message <span className="text-red-600">*</span>
            </label>
            <textarea
              required
              minLength={10}
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            {submitting ? 'Sending...' : 'Submit Inquiry'}
          </button>
        </form>
      </div>
    </div>
  );
}
