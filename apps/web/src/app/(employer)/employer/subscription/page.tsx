'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { PlanDto, SubscriptionDto } from '@job-portal/shared';
import { apiGet, apiRequest, ApiClientError } from '@/lib/api-client';
import { formatDateOnly, formatMinorMoney } from '@/lib/format';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/public-layout';
import { Alert } from '@/components/ui/alert';
import { LoadingSkeleton } from '@/components/ui/feedback';
import { StatusBadge } from '@/components/ui/status-badge';

interface RazorpayInstance {
  open: () => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

function loadRazorpayScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function EmployerSubscriptionPage() {
  const { auth } = useAuth();
  const { pushToast } = useToast();
  const companyId = auth?.activeCompanyId;

  const [plans, setPlans] = useState<PlanDto[]>([]);
  const [current, setCurrent] = useState<SubscriptionDto | null>(null);
  const [couponCode, setCouponCode] = useState('');
  const [loading, setLoading] = useState(true);
  const [checkingOutPlanId, setCheckingOutPlanId] = useState<string | null>(
    null,
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [planList, sub] = await Promise.all([
        apiGet<PlanDto[]>('/plans'),
        companyId
          ? apiGet<SubscriptionDto | null>('/subscriptions/current', {
              companyId,
            })
          : Promise.resolve(null),
      ]);
      setPlans(planList || []);
      setCurrent(sub);
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    void load();
  }, [load]);

  const pollForSubscriptionActivation = async (
    previousSubId?: string | null,
  ) => {
    if (!companyId) return;
    pushToast({
      variant: 'info',
      title: 'Payment submitted',
      description: 'Confirming activation via verified server webhook...',
    });

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await new Promise((r) => setTimeout(r, 2000));
      try {
        const latest = await apiGet<SubscriptionDto | null>(
          '/subscriptions/current',
          { companyId },
        );
        if (
          latest &&
          latest.status === 'active' &&
          latest.id !== previousSubId
        ) {
          setCurrent(latest);
          pushToast({
            variant: 'success',
            title: 'Subscription verified & active',
          });
          return;
        }
      } catch {
        // Keep polling briefly while webhook settles
      }
    }

    await load();
    pushToast({
      variant: 'info',
      title: 'Awaiting webhook confirmation',
      description:
        'Your payment was submitted. Entitlements activate automatically as soon as the signed webhook settles.',
    });
  };

  const handleCheckout = async (planId: string) => {
    if (!companyId) return;
    try {
      setCheckingOutPlanId(planId);
      const res = await apiRequest<{
        status: string;
        checkoutMode?: string;
        providerOrderId?: string;
        keyId?: string;
        amountMinor?: number;
        currency?: string;
      }>('/subscriptions/checkout', {
        method: 'POST',
        companyId,
        body: {
          planId,
          couponCode: couponCode.trim() || undefined,
          idempotencyKey: `chk-${companyId}-${planId}-${Date.now()}`,
        },
      });
      if (res.data.status === 'succeeded') {
        pushToast({ variant: 'success', title: 'Subscription activated' });
        await load();
      } else if (
        res.data.checkoutMode === 'razorpay_sdk' &&
        res.data.keyId &&
        res.data.providerOrderId
      ) {
        const sdkLoaded = await loadRazorpayScript();
        if (sdkLoaded && window.Razorpay) {
          const previousId = current?.id ?? null;
          const rzp = new window.Razorpay({
            key: res.data.keyId,
            amount: res.data.amountMinor,
            currency: res.data.currency || 'INR',
            order_id: res.data.providerOrderId,
            name: 'Employer Subscription',
            description: 'Plan Upgrade Checkout',
            handler: () => {
              void pollForSubscriptionActivation(previousId);
            },
          });
          rzp.open();
        } else {
          pushToast({
            variant: 'error',
            title: 'Payment gateway script blocked',
            description: `Order ID: ${res.data.providerOrderId}. Allow checkout.razorpay.com to open hosted modal.`,
          });
        }
      } else {
        pushToast({
          variant: 'info',
          title: 'Checkout order created',
          description: `Order ID: ${res.data.providerOrderId || 'pending'}. Payment completes only via verified provider webhook.`,
        });
      }
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Checkout unavailable',
        description:
          err instanceof ApiClientError ? err.message : 'Check configuration.',
      });
    } finally {
      setCheckingOutPlanId(null);
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subscription & Quotas"
        description="Manage company plan entitlements, active job usage, and checkout."
      />

      <Alert variant="info">
        Plans marked as illustrative placeholders reflect configurable defaults
        awaiting final pricing/quota sign-off. Entitlements activate only on
        verified server-side payment or zero-cost plan confirmation.
      </Alert>

      {current ? (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Current Plan: {current.planName}
              </h2>
              <p className="text-xs text-slate-600">
                Valid {formatDateOnly(current.startsAt)} –{' '}
                {formatDateOnly(current.endsAt)}
              </p>
            </div>
            <StatusBadge status={current.status} />
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-3 text-sm">
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Active Jobs</p>
              <p className="mt-1 font-bold text-slate-900">
                {current.usage.activeJobsCount} /{' '}
                {current.entitlements.activeJobs}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Total Job Posts</p>
              <p className="mt-1 font-bold text-slate-900">
                {current.usage.totalJobPostsCount} /{' '}
                {current.entitlements.totalJobPosts}
              </p>
            </div>
            <div className="rounded-lg bg-slate-50 p-3">
              <p className="text-xs text-slate-500">Team Members</p>
              <p className="mt-1 font-bold text-slate-900">
                {current.usage.membersCount} /{' '}
                {current.entitlements.teamMembers}
              </p>
            </div>
          </div>
        </section>
      ) : (
        <Alert variant="warning">
          No active subscription plan found for this company. Select a plan
          below.
        </Alert>
      )}

      <div className="flex items-center gap-3">
        <input
          type="text"
          value={couponCode}
          onChange={(e) => setCouponCode(e.target.value)}
          placeholder="Optional coupon code"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        />
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {plans.map((p) => (
          <div
            key={p.id}
            className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-bold text-slate-900">{p.name}</h3>
                {p.isIllustrativePlaceholder && (
                  <span className="rounded bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                    Configurable placeholder
                  </span>
                )}
              </div>
              <p className="mt-2 text-2xl font-bold text-slate-900">
                {formatMinorMoney(p.priceMinor, p.currency)}
                <span className="text-xs font-normal text-slate-500">
                  {' '}
                  / {p.interval.replace(/_/g, ' ')}
                </span>
              </p>
              <p className="mt-2 text-xs text-slate-600">{p.description}</p>
              <ul className="mt-4 space-y-1.5 text-xs text-slate-700">
                <li>• Active jobs allowance: {p.limits.activeJobs}</li>
                <li>• Total posts allowance: {p.limits.totalJobPosts}</li>
                <li>• Team members: {p.limits.teamMembers}</li>
                {p.features.map((f) => (
                  <li key={f}>• {f}</li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              disabled={checkingOutPlanId === p.id}
              onClick={() => void handleCheckout(p.id)}
              className="mt-6 w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {checkingOutPlanId === p.id
                ? 'Creating checkout...'
                : p.priceMinor === 0
                  ? 'Activate Plan'
                  : 'Proceed to Checkout'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
