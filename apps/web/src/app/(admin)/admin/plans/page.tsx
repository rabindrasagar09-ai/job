'use client';

import React, { useEffect, useState } from 'react';
import { BillingInterval, PlanDto } from '@job-portal/shared';
import { apiGet, apiRequest, ApiClientError } from '@/lib/api-client';
import { formatMinorMoney } from '@/lib/format';
import { useToast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/public-layout';
import { DataTable } from '@/components/ui/data-display';
import { SelectField, TextField } from '@/components/ui/forms';
import { StatusBadge } from '@/components/ui/status-badge';
import { Alert } from '@/components/ui/alert';

interface CouponRow {
  id: string;
  code: string;
  discountPercent: number;
  usedCount: number;
  maxUses?: number | null;
  active: boolean;
}

export default function AdminPlansPage() {
  const { pushToast } = useToast();
  const [plans, setPlans] = useState<PlanDto[]>([]);
  const [coupons, setCoupons] = useState<CouponRow[]>([]);

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [priceMajor, setPriceMajor] = useState('0');
  const [currency, setCurrency] = useState('INR');
  const [interval, setInterval] = useState<BillingInterval>(
    BillingInterval.MONTHLY,
  );
  const [activeJobs, setActiveJobs] = useState('5');
  const [totalJobPosts, setTotalJobPosts] = useState('10');

  const [couponCode, setCouponCode] = useState('');
  const [discountPercent, setDiscountPercent] = useState('20');

  const load = async () => {
    const [p, c] = await Promise.all([
      apiGet<PlanDto[]>('/admin/plans'),
      apiGet<CouponRow[]>('/admin/coupons'),
    ]);
    setPlans(p);
    setCoupons(c);
  };

  useEffect(() => {
    void load();
  }, []);

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/admin/plans', {
        method: 'POST',
        body: {
          code,
          name,
          description,
          priceMinor: Math.round(Number(priceMajor) * 100),
          currency,
          interval,
          activeJobs: Number(activeJobs),
          totalJobPosts: Number(totalJobPosts),
          featuredCredits: 0,
          teamMembers: 10,
          features: ['Standard support'],
          active: true,
        },
      });
      setCode('');
      setName('');
      setDescription('');
      await load();
      pushToast({ variant: 'success', title: 'Plan saved' });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Save failed',
        description:
          err instanceof ApiClientError ? err.message : 'Check fields.',
      });
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/admin/coupons', {
        method: 'POST',
        body: {
          code: couponCode,
          discountPercent: Number(discountPercent),
          active: true,
        },
      });
      setCouponCode('');
      await load();
      pushToast({ variant: 'success', title: 'Coupon created' });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Coupon failed',
        description:
          err instanceof ApiClientError ? err.message : 'Check fields.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Plans & Coupons"
        description="Configure subscription catalogue, quota allowances, and promotional coupons."
      />

      <Alert variant="info">
        Seeded plans are illustrative configuration placeholders until owner
        pricing, taxes, and quota policies are signed off in Admin Settings.
      </Alert>

      <form
        onSubmit={handleCreatePlan}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <h2 className="text-base font-bold text-slate-900">Add Plan</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            label="Plan Code"
            required
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="e.g. growth"
          />
          <TextField
            label="Plan Name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <TextField
            label="Price (Major units)"
            type="number"
            required
            min={0}
            value={priceMajor}
            onChange={(e) => setPriceMajor(e.target.value)}
          />
          <TextField
            label="Currency"
            required
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
          />
          <SelectField
            label="Interval"
            required
            value={interval}
            onChange={(e) => setInterval(e.target.value as BillingInterval)}
            options={Object.values(BillingInterval).map((i) => ({
              value: i,
              label: i.replace(/_/g, ' '),
            }))}
          />
          <TextField
            label="Active Jobs Limit"
            type="number"
            required
            min={0}
            value={activeJobs}
            onChange={(e) => setActiveJobs(e.target.value)}
          />
          <TextField
            label="Total Job Posts Limit"
            type="number"
            required
            min={0}
            value={totalJobPosts}
            onChange={(e) => setTotalJobPosts(e.target.value)}
          />
          <div className="sm:col-span-2">
            <TextField
              label="Description"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
        </div>
        <button
          type="submit"
          className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white"
        >
          Create Plan
        </button>
      </form>

      <DataTable
        rows={plans}
        rowKey={(p) => p.id}
        columns={[
          {
            key: 'name',
            header: 'Plan',
            render: (p) => (
              <div>
                <p className="font-semibold text-slate-900">{p.name}</p>
                <p className="font-mono text-xs text-slate-500">{p.code}</p>
              </div>
            ),
          },
          {
            key: 'price',
            header: 'Price',
            render: (p) => (
              <span className="font-semibold">
                {formatMinorMoney(p.priceMinor, p.currency)} / {p.interval}
              </span>
            ),
          },
          {
            key: 'limits',
            header: 'Allowances',
            render: (p) => (
              <span className="text-xs text-slate-600">
                Active: {p.limits.activeJobs} • Total: {p.limits.totalJobPosts}
              </span>
            ),
          },
          {
            key: 'status',
            header: 'Status',
            render: (p) => (
              <StatusBadge status={p.active ? 'active' : 'paused'} />
            ),
          },
        ]}
      />

      <form
        onSubmit={handleCreateCoupon}
        className="grid items-end gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:grid-cols-3"
      >
        <TextField
          label="Coupon Code"
          required
          value={couponCode}
          onChange={(e) => setCouponCode(e.target.value)}
        />
        <TextField
          label="Discount (%)"
          type="number"
          required
          min={1}
          max={100}
          value={discountPercent}
          onChange={(e) => setDiscountPercent(e.target.value)}
        />
        <button
          type="submit"
          className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white"
        >
          Add Coupon
        </button>
      </form>

      {coupons.length > 0 && (
        <DataTable
          rows={coupons}
          rowKey={(c) => c.id}
          columns={[
            {
              key: 'code',
              header: 'Code',
              render: (c) => <span className="font-mono font-bold">{c.code}</span>,
            },
            {
              key: 'discount',
              header: 'Discount',
              render: (c) => <span>{c.discountPercent}%</span>,
            },
            {
              key: 'used',
              header: 'Usage',
              render: (c) => <span>{c.usedCount}</span>,
            },
          ]}
        />
      )}
    </div>
  );
}
