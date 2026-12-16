'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { apiRequest, ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/components/providers/auth-provider';
import { Alert } from '@/components/ui/alert';

export default function AcceptInvitationPage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const { auth, refreshAuth } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleAccept = async () => {
    setError(null);
    try {
      setSubmitting(true);
      await apiRequest(`/invitations/${params.token}/accept`, {
        method: 'POST',
      });
      await refreshAuth();
      router.push('/employer/dashboard');
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : 'Could not accept invitation.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
      <h1 className="text-xl font-bold text-slate-900">Company Invitation</h1>
      <p className="mt-2 text-sm text-slate-600">
        Accept your team invitation using the exact email address it was sent
        to.
      </p>

      {error && (
        <Alert variant="error" className="mt-4">
          {error}
        </Alert>
      )}

      {!auth ? (
        <div className="mt-6 space-y-3">
          <Alert variant="info">
            Please sign in (or register) with the invited email address first.
          </Alert>
          <Link
            href={`/login?next=${encodeURIComponent(`/invitations/${params.token}`)}`}
            className="block rounded-lg bg-brand-600 px-4 py-2.5 text-center text-sm font-semibold text-white"
          >
            Sign In to Accept
          </Link>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          <p className="text-xs text-slate-600">
            Signed in as <strong>{auth.user.email}</strong>
          </p>
          <button
            type="button"
            disabled={submitting}
            onClick={handleAccept}
            className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            {submitting ? 'Accepting...' : 'Accept Invitation'}
          </button>
        </div>
      )}
    </div>
  );
}
