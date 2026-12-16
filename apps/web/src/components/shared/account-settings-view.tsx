'use client';

import React, { useEffect, useState } from 'react';
import { apiGet, apiRequest, ApiClientError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { useToast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/public-layout';
import { TextField } from '@/components/ui/forms';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

interface SessionRow {
  id: string;
  userAgent?: string | null;
  ipAddress?: string | null;
  isCurrent: boolean;
  createdAt: string;
}

interface ConsentRow {
  consentType: string;
  version: string;
  acceptedAt: string;
  withdrawnAt?: string | null;
}

export function AccountSettingsView({
  includePrivacyControls = true,
}: {
  includePrivacyControls?: boolean;
}) {
  const { pushToast } = useToast();
  const [inApp, setInApp] = useState(true);
  const [email, setEmail] = useState(true);
  const [sms, setSms] = useState(false);
  const [jobAlertsEnabled, setJobAlertsEnabled] = useState(true);

  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [consents, setConsents] = useState<ConsentRow[]>([]);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');

  const load = async () => {
    const [pref, sess, cons] = await Promise.all([
      apiGet<{
        channelPreferences: { inApp: boolean; email: boolean; sms: boolean };
        digestSettings: { jobAlertsEnabled: boolean };
      }>('/notifications/preferences'),
      apiGet<SessionRow[]>('/users/sessions'),
      apiGet<ConsentRow[]>('/users/consents'),
    ]);
    setInApp(pref.channelPreferences.inApp);
    setEmail(pref.channelPreferences.email);
    setSms(pref.channelPreferences.sms);
    setJobAlertsEnabled(pref.digestSettings.jobAlertsEnabled);
    setSessions(sess);
    setConsents(cons);
  };

  useEffect(() => {
    void load();
  }, []);

  const savePrefs = async () => {
    await apiRequest('/notifications/preferences', {
      method: 'PATCH',
      body: {
        channelPreferences: { inApp, email, sms },
        digestSettings: { jobAlertsEnabled },
      },
    });
    pushToast({ variant: 'success', title: 'Preferences saved' });
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/users/password', {
        method: 'PATCH',
        body: { currentPassword, newPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      pushToast({
        variant: 'success',
        title: 'Password updated',
        description: 'Other active sessions were revoked.',
      });
      await load();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Password update failed',
        description:
          err instanceof ApiClientError ? err.message : 'Check current password.',
      });
    }
  };

  const handleDeletionRequest = async () => {
    try {
      await apiRequest('/users/deletion-request', {
        method: 'POST',
        body: { reason: deleteReason || 'User requested account erasure' },
      });
      setDeleteOpen(false);
      pushToast({
        variant: 'info',
        title: 'Account deletion requested',
        description: 'Retention and erasure workflow initiated.',
      });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Request failed',
        description:
          err instanceof ApiClientError ? err.message : 'Try again.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Account & Notification Settings"
        description="Manage notification channels, password, active sessions, and privacy controls."
      />

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">
          Notification Preferences
        </h2>
        <div className="mt-4 space-y-2.5 text-sm text-slate-700">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={inApp}
              onChange={(e) => setInApp(e.target.checked)}
            />
            In-app notifications
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={email}
              onChange={(e) => setEmail(e.target.checked)}
            />
            Email updates
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={sms}
              onChange={(e) => setSms(e.target.checked)}
            />
            SMS notifications (when provider configured)
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={jobAlertsEnabled}
              onChange={(e) => setJobAlertsEnabled(e.target.checked)}
            />
            Job alert digests
          </label>
        </div>
        <button
          type="button"
          onClick={() => void savePrefs()}
          className="mt-4 rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
        >
          Save Preferences
        </button>
      </section>

      <form
        onSubmit={handlePasswordChange}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 className="text-base font-bold text-slate-900">Change Password</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Current Password"
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />
          <TextField
            label="New Password"
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
        </div>
        <button
          type="submit"
          className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
        >
          Update Password
        </button>
      </form>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">Active Sessions</h2>
        <div className="mt-3 divide-y divide-slate-100 text-sm">
          {sessions.map((s) => (
            <div
              key={s.id}
              className="flex flex-wrap items-center justify-between gap-2 py-2.5"
            >
              <div>
                <p className="font-medium text-slate-900">
                  {s.userAgent || 'Browser session'}{' '}
                  {s.isCurrent && (
                    <span className="ml-1 rounded bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700">
                      Current
                    </span>
                  )}
                </p>
                <p className="text-xs text-slate-500">
                  IP: {s.ipAddress || '—'} • Started{' '}
                  {formatDateTime(s.createdAt)}
                </p>
              </div>
              {!s.isCurrent && (
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/users/sessions/${s.id}`, {
                      method: 'DELETE',
                    });
                    await load();
                  }}
                  className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Revoke
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      {includePrivacyControls && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">
            Consent History & Account Erasure
          </h2>
          {consents.length > 0 && (
            <ul className="mt-3 space-y-1.5 text-xs text-slate-600">
              {consents.map((c, idx) => (
                <li key={idx}>
                  {c.consentType} (v{c.version}) — Accepted{' '}
                  {formatDateTime(c.acceptedAt)}
                  {c.withdrawnAt
                    ? ` • Withdrawn ${formatDateTime(c.withdrawnAt)}`
                    : ''}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-4 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              className="rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100"
            >
              Request Account Deletion
            </button>
          </div>
        </section>
      )}

      <ConfirmDialog
        open={deleteOpen}
        title="Request Account Deletion?"
        description="Your account will enter deletion_requested state per platform retention policy."
        confirmLabel="Confirm Deletion Request"
        destructive
        onConfirm={() => void handleDeletionRequest()}
        onCancel={() => setDeleteOpen(false)}
      >
        <TextField
          label="Reason"
          required
          value={deleteReason}
          onChange={(e) => setDeleteReason(e.target.value)}
          placeholder="Optional reason for erasure request"
        />
      </ConfirmDialog>
    </div>
  );
}
