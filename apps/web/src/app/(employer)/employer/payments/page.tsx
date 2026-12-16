'use client';

import React, { useEffect, useState } from 'react';
import { PaymentDto } from '@job-portal/shared';
import { apiGet } from '@/lib/api-client';
import { formatDateTime, formatMinorMoney } from '@/lib/format';
import { useAuth } from '@/components/providers/auth-provider';
import { PageHeader } from '@/components/layout/public-layout';
import { DataTable } from '@/components/ui/data-display';
import { StatusBadge } from '@/components/ui/status-badge';
import { LoadingSkeleton } from '@/components/ui/feedback';

export default function EmployerPaymentsPage() {
  const { auth } = useAuth();
  const companyId = auth?.activeCompanyId;
  const [payments, setPayments] = useState<PaymentDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!companyId) return;
    apiGet<PaymentDto[]>('/billing/payments', { companyId })
      .then(setPayments)
      .finally(() => setLoading(false));
  }, [companyId]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments & Invoices"
        description="Verified payment history, invoice references, and reconciliation statuses."
      />
      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : (
        <DataTable
          rows={payments}
          rowKey={(p) => p.id}
          emptyTitle="No payment records"
          emptyDescription="Completed and pending subscription transactions appear here."
          columns={[
            {
              key: 'date',
              header: 'Date',
              render: (p) => (
                <span className="text-xs text-slate-600">
                  {formatDateTime(p.createdAt)}
                </span>
              ),
            },
            {
              key: 'amount',
              header: 'Amount',
              render: (p) => (
                <span className="font-semibold text-slate-900">
                  {formatMinorMoney(p.amountMinor, p.currency)}
                </span>
              ),
            },
            {
              key: 'provider',
              header: 'Provider / Order ID',
              render: (p) => (
                <span className="font-mono text-xs text-slate-600">
                  {p.provider} • {p.providerOrderId || p.id.slice(-8)}
                </span>
              ),
            },
            {
              key: 'invoice',
              header: 'Invoice',
              render: (p) => (
                <span className="font-mono text-xs text-slate-700">
                  {p.invoiceNumber || '—'}
                </span>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              render: (p) => <StatusBadge status={p.status} />,
            },
          ]}
        />
      )}
    </div>
  );
}
