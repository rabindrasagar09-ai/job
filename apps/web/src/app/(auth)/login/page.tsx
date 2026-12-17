'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { AuthContextDto, PlatformRole } from '@job-portal/shared';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/ui/toast';
import { Alert } from '@/components/ui/alert';
import { TextField } from '@/components/ui/forms';

function LoginInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const nextUrl = sp.get('next');
  const { setAuth } = useAuth();
  const { pushToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      setSubmitting(true);
      const res = await apiRequest<AuthContextDto>('/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      setAuth(res.data);
      if (res.data.activeCompanyId) {
        window.localStorage.setItem(
          'jp_active_company_id',
          res.data.activeCompanyId,
        );
      }
      pushToast({ variant: 'success', title: 'Signed in successfully' });

      if (nextUrl && nextUrl.startsWith('/')) {
        router.push(nextUrl);
        return;
      }
      if (res.data.user.platformRole === PlatformRole.PLATFORM_ADMIN) {
        router.push('/admin/dashboard');
      } else if (res.data.user.platformRole === PlatformRole.EMPLOYER) {
        router.push(
          res.data.memberships.length === 0
            ? '/employer/company'
            : '/employer/dashboard',
        );
      } else {
        router.push('/candidate/dashboard');
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Unable to sign in. Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-elevated sm:p-8">
      <div className="mb-1 inline-flex rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-brand-700">
        Secure Workspace Access
      </div>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
        Sign In
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        Access your candidate, employer, or platform console.
      </p>

      {error && (
        <Alert variant="error" className="mt-4">
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="mt-6 space-y-4">
        <TextField
          label="Email address"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <TextField
          label="Password"
          type="password"
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <div className="flex justify-end">
          <Link
            href="/forgot-password"
            className="text-xs font-semibold text-brand-600 hover:text-brand-700 hover:underline"
          >
            Forgot password?
          </Link>
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-gradient-to-r from-brand-600 to-brand-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:from-brand-700 hover:to-brand-800 disabled:opacity-50"
        >
          {submitting ? 'Signing in...' : 'Sign In'}
        </button>
      </form>

      <p className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-600">
        New here?{' '}
        <Link
          href={
            nextUrl
              ? `/register?next=${encodeURIComponent(nextUrl)}`
              : '/register'
          }
          className="font-semibold text-brand-600 hover:text-brand-700 hover:underline"
        >
          Create an account
        </Link>
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginInner />
    </Suspense>
  );
}
