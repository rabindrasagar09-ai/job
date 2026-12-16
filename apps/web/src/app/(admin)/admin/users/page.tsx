'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AccountStatus } from '@job-portal/shared';
import { apiGetWithMeta, apiRequest, ApiClientError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { useToast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/public-layout';
import { DataTable, FilterBar } from '@/components/ui/data-display';
import { StatusBadge } from '@/components/ui/status-badge';
import { LoadingSkeleton } from '@/components/ui/feedback';
import { Pagination } from '@/components/ui/pagination';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { TextField } from '@/components/ui/forms';

interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  platformRole: string;
  status: AccountStatus;
  emailVerified: boolean;
  statusReason?: string | null;
  createdAt: string;
}

export default function AdminUsersPage() {
  const { pushToast } = useToast();
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [targetUser, setTargetUser] = useState<AdminUserRow | null>(null);
  const [targetStatus, setTargetStatus] = useState<AccountStatus>(
    AccountStatus.SUSPENDED,
  );
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: '20' });
      if (q.trim()) qs.set('q', q.trim());
      if (statusFilter) qs.set('status', statusFilter);
      const res = await apiGetWithMeta<AdminUserRow[]>(
        `/admin/users?${qs.toString()}`,
      );
      setUsers(res.data || []);
      setTotalPages(res.meta.totalPages ?? 1);
    } finally {
      setLoading(false);
    }
  }, [page, q, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleConfirmStatus = async () => {
    if (!targetUser) return;
    try {
      await apiRequest(`/admin/users/${targetUser.id}/status`, {
        method: 'PATCH',
        body: { status: targetStatus, reason },
      });
      setTargetUser(null);
      setReason('');
      await load();
      pushToast({
        variant: 'success',
        title: 'User status updated',
        description:
          targetStatus !== AccountStatus.ACTIVE
            ? 'Active sessions have been revoked.'
            : undefined,
      });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Failed to update status',
        description:
          err instanceof ApiClientError ? err.message : 'Provide a valid reason.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="User Management"
        description="Search accounts, enforce suspension with session revocation, and review audit reasons."
      />

      <FilterBar
        onClear={() => {
          setQ('');
          setStatusFilter('');
          setPage(1);
        }}
      >
        <input
          type="text"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name or email..."
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="">All statuses</option>
          {Object.values(AccountStatus).map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </FilterBar>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : (
        <>
          <DataTable
            rows={users}
            rowKey={(u) => u.id}
            columns={[
              {
                key: 'user',
                header: 'User',
                render: (u) => (
                  <div>
                    <p className="font-semibold text-slate-900">{u.name}</p>
                    <p className="text-xs text-slate-500">{u.email}</p>
                  </div>
                ),
              },
              {
                key: 'role',
                header: 'Platform Role',
                render: (u) => <StatusBadge status={u.platformRole} />,
              },
              {
                key: 'status',
                header: 'Account Status',
                render: (u) => <StatusBadge status={u.status} />,
              },
              {
                key: 'created',
                header: 'Created',
                render: (u) => (
                  <span className="text-xs text-slate-600">
                    {formatDateTime(u.createdAt)}
                  </span>
                ),
              },
              {
                key: 'actions',
                header: 'Actions',
                render: (u) => (
                  <div className="flex gap-2">
                    {u.status !== AccountStatus.SUSPENDED ? (
                      <button
                        type="button"
                        onClick={() => {
                          setTargetUser(u);
                          setTargetStatus(AccountStatus.SUSPENDED);
                        }}
                        className="rounded border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700"
                      >
                        Suspend
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setTargetUser(u);
                          setTargetStatus(AccountStatus.ACTIVE);
                        }}
                        className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700"
                      >
                        Reactivate
                      </button>
                    )}
                  </div>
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

      <ConfirmDialog
        open={Boolean(targetUser)}
        title={`${targetStatus === AccountStatus.SUSPENDED ? 'Suspend' : 'Reactivate'} User?`}
        description="This action is audited and requires a reason. Suspensions immediately revoke all active sessions."
        confirmLabel="Confirm"
        destructive={targetStatus === AccountStatus.SUSPENDED}
        onConfirm={() => void handleConfirmStatus()}
        onCancel={() => setTargetUser(null)}
      >
        <TextField
          label="Audit Reason"
          required
          minLength={4}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </ConfirmDialog>
    </div>
  );
}
