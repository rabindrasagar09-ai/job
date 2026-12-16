'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { Alert } from '@/components/ui/alert';
import { LoadingSkeleton } from '@/components/ui/feedback';

function VerifyEmailInner() {
  const sp = useSearchParams();
  const token = sp.get('token');
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>(
    'loading',
  );
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Verification token is missing.');
      return;
    }
    apiRequest('/auth/verify-email', {
      method: 'POST',
      body: { token },
    })
      .then(() => {
        setStatus('success');
        setMessage('Your email has been verified and your account is active.');
      })
      .catch((err) => {
        setStatus('error');
        setMessage(
          err instanceof ApiClientError
            ? err.message
            : 'Invalid or expired verification token.',
        );
      });
  }, [token]);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <h1 className="text-xl font-bold text-slate-900">Email Verification</h1>
      <div className="mt-4">
        {status === 'loading' && <LoadingSkeleton rows={2} />}
        {status === 'success' && <Alert variant="success">{message}</Alert>}
        {status === 'error' && <Alert variant="error">{message}</Alert>}
      </div>
      <div className="mt-6">
        <Link
          href="/login"
          className="inline-block rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
        >
          Go to Sign In
        </Link>
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyEmailInner />
    </Suspense>
  );
}
