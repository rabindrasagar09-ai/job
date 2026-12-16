'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { AuditLogDto } from '@job-portal/shared';
import { apiGetWithMeta } from '@/lib/api-client';
import { PageHeader } from '@/components/layout/public-layout';
import { FilterBar } from '@/components/ui/data-display';
import { LoadingSkeleton } from '@/components/ui/feedback';
import { Pagination } from '@/components/ui/pagination';
import { AuditLogTable } from '@/components/admin/admin-components';

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditLogDto[]>([]);
  const [action, setAction] = useState('');
  const [resource, setResource] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), limit: '25' });
      if (action.trim()) qs.set('action', action.trim());
      if (resource.trim()) qs.set('resource', resource.trim());
      const res = await apiGetWithMeta<AuditLogDto[]>(
        `/admin/audit-logs?${qs.toString()}`,
      );
      setLogs(res.data || []);
      setTotalPages(res.meta.totalPages ?? 1);
    } finally {
      setLoading(false);
    }
  }, [page, action, resource]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit Logs"
        description="Append-only security, moderation, role-change, and billing audit trail."
      />

      <FilterBar
        onClear={() => {
          setAction('');
          setResource('');
          setPage(1);
        }}
      >
        <input
          type="text"
          value={action}
          onChange={(e) => setAction(e.target.value)}
          placeholder="Action (e.g. admin.job_approve)"
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <input
          type="text"
          value={resource}
          onChange={(e) => setResource(e.target.value)}
          placeholder="Resource (e.g. Job, Company)"
          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </FilterBar>

      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : (
        <>
          <AuditLogTable logs={logs} />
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
