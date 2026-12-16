'use client';

import React, { useEffect, useState } from 'react';
import { apiGetWithMeta } from '@/lib/api-client';
import { formatDateTime, formatMinorMoney } from '@/lib/format';
import { PageHeader } from '@/components/layout/public-layout';
import { DataTable } from '@/components/ui/data-display';
import { StatusBadge } from '@/components/ui/status-badge';
import { LoadingSkeleton } from '@/components/ui/feedback';
import { Pagination } from '@/components/ui/pagination';

interface AdminPaymentRow {
  id: string;
  companyName: string;
  provider: string;
  providerOrderId?: string | null;
  providerPaymentId?: string | null;
  amountMinor: number;
  currency: string;
  status: string;
  createdAt: string;
}

export default function AdminPaymentsPage() {
  const [items, setItems] = useState<AdminPaymentRow[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiGetWithMeta<AdminPaymentRow[]>(`/admin/payments?page=${page}&limit=20`)
      .then((res) => {
        setItems(res.data || []);
        setTotalPages(res.meta.totalPages ?? 1);
      })
      .finally(() => setLoading(false));
  }, [page]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Payments & Reconciliation"
        description="Platform-wide payment ledger, provider IDs, and settlement statuses."
      />
      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <>
          <DataTable
            rows={items}
            rowKey={(p) => p.id}
            columns={[
              {
                key: 'company',
                header: 'Company',
                render: (p) => (
                  <span className="font-semibold text-slate-900">
                    {p.companyName}
                  </span>
                ),
              },
              {
                key: 'amount',
                header: 'Amount',
                render: (p) => (
                  <span>{formatMinorMoney(p.amountMinor, p.currency)}</span>
                ),
              },
              {
                key: 'ids',
                header: 'Provider Order / Payment',
                render: (p) => (
                  <span className="font-mono text-xs text-slate-600">
                    {p.providerOrderId || '—'} / {p.providerPaymentId || '—'}
                  </span>
                ),
              },
              {
                key: 'status',
                header: 'Status',
                render: (p) => <StatusBadge status={p.status} />,
              },
              {
                key: 'date',
                header: 'Created',
                render: (p) => (
                  <span className="text-xs text-slate-500">
                    {formatDateTime(p.createdAt)}
                  </span>
                ),
              },
            ]}
          />
          <Pagination
            page={page}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        </>
      )}
    </div>
  );
}
