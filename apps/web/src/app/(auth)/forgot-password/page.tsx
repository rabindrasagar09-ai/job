'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { Alert } from '@/components/ui/alert';
import { TextField } from '@/components/ui/forms';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      setLoading(true);
      await apiRequest('/auth/forgot-password', {
        method: 'POST',
        body: { email },
      });
      setDone(true);
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : 'Unable to send reset link.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <h1 className="text-xl font-bold text-slate-900">Forgot Password</h1>
      <p className="mt-1 text-sm text-slate-600">
        Enter your registered email to receive a one-time password reset link.
      </p>

      {error && (
        <Alert variant="error" className="mt-4">
          {error}
        </Alert>
      )}
      {done ? (
        <Alert variant="success" className="mt-4">
          If an account exists for that email, a reset link has been queued.
        </Alert>
      ) : (
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <TextField
            label="Email Address"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
          >
            {loading ? 'Sending...' : 'Send Reset Link'}
          </button>
        </form>
      )}

      <p className="mt-5 text-center text-sm">
        <Link href="/login" className="text-brand-600 hover:underline">
          Back to Sign In
        </Link>
      </p>
    </div>
  );
}
