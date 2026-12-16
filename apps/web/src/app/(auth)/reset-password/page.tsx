'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { Alert } from '@/components/ui/alert';
import { TextField } from '@/components/ui/forms';

function ResetPasswordInner() {
  const sp = useSearchParams();
  const token = sp.get('token') || '';
  const [newPassword, setNewPassword] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      setLoading(true);
      await apiRequest('/auth/reset-password', {
        method: 'POST',
        body: { token, newPassword },
      });
      setDone(true);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to reset password.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <h1 className="text-xl font-bold text-slate-900">Set New Password</h1>
      {error && (
        <Alert variant="error" className="mt-4">
          {error}
        </Alert>
      )}
      {done ? (
        <div className="mt-4 space-y-4">
          <Alert variant="success">
            Password updated and existing sessions revoked. You may now sign in.
          </Alert>
          <Link
            href="/login"
            className="block rounded-lg bg-brand-600 px-4 py-2.5 text-center text-sm font-semibold text-white"
          >
            Sign In
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <TextField
            label="New Password"
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          <button
            type="submit"
            disabled={loading || !token}
            className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            {loading ? 'Updating...' : 'Reset Password'}
          </button>
        </form>
      )}
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordInner />
    </Suspense>
  );
}
