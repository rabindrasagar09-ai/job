'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { PlatformRole } from '@job-portal/shared';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { Alert } from '@/components/ui/alert';
import { TextField } from '@/components/ui/forms';

function RegisterInner() {
  const sp = useSearchParams();
  const initialRole =
    sp.get('role') === 'employer'
      ? PlatformRole.EMPLOYER
      : PlatformRole.CANDIDATE;
  const nextUrl = sp.get('next');

  const [accountType, setAccountType] = useState<
    PlatformRole.CANDIDATE | PlatformRole.EMPLOYER
  >(initialRole);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!acceptedTerms) {
      setError('You must accept the Terms of Use and Privacy Policy.');
      return;
    }
    try {
      setSubmitting(true);
      const res = await apiRequest<{ email: string }>('/auth/register', {
        method: 'POST',
        body: { name, email, password, accountType, acceptedTerms },
      });
      setRegisteredEmail(res.data.email);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Registration failed. Check your details.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (registeredEmail) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <Alert variant="success" title="Account created — verify your email">
          <p>
            We dispatched a one-time verification link to{' '}
            <strong>{registeredEmail}</strong>. Verify your email before
            signing in to{' '}
            {accountType === PlatformRole.EMPLOYER
              ? 'create your company workspace.'
              : 'build your profile and apply for jobs.'}
          </p>
        </Alert>
        <div className="mt-6 flex flex-col gap-3">
          <Link
            href={
              nextUrl
                ? `/login?next=${encodeURIComponent(nextUrl)}`
                : '/login'
            }
            className="rounded-lg bg-brand-600 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-brand-700"
          >
            Continue to Sign In
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <h1 className="text-2xl font-bold text-slate-900">Create Account</h1>
      <p className="mt-1 text-sm text-slate-600">
        Choose your registration path below.
      </p>

      <div className="mt-5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
        <button
          type="button"
          onClick={() => setAccountType(PlatformRole.CANDIDATE)}
          className={`rounded-lg py-2 text-xs font-semibold transition ${
            accountType === PlatformRole.CANDIDATE
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600'
          }`}
        >
          Candidate
        </button>
        <button
          type="button"
          onClick={() => setAccountType(PlatformRole.EMPLOYER)}
          className={`rounded-lg py-2 text-xs font-semibold transition ${
            accountType === PlatformRole.EMPLOYER
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600'
          }`}
        >
          Employer / Recruiter
        </button>
      </div>

      {error && (
        <Alert variant="error" className="mt-4">
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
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
          label="Password"
          type="password"
          required
          minLength={8}
          hint="Minimum 8 characters."
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <label className="flex items-start gap-2.5 text-xs text-slate-600">
          <input
            type="checkbox"
            checked={acceptedTerms}
            onChange={(e) => setAcceptedTerms(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300"
          />
          <span>
            I agree to the{' '}
            <Link href="/terms" className="text-brand-600 underline">
              Terms of Use
            </Link>{' '}
            and{' '}
            <Link href="/privacy" className="text-brand-600 underline">
              Privacy Policy
            </Link>
            .
          </span>
        </label>
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {submitting
            ? 'Creating account...'
            : accountType === PlatformRole.EMPLOYER
              ? 'Create Employer Account'
              : 'Create Candidate Account'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600">
        Already have an account?{' '}
        <Link
          href="/login"
          className="font-semibold text-brand-600 hover:underline"
        >
          Sign In
        </Link>
      </p>
    </div>
  );
}

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterInner />
    </Suspense>
  );
}
