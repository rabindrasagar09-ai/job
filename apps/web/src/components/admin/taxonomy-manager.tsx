'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { TaxonomyItemDto } from '@job-portal/shared';
import { apiGet, apiRequest, ApiClientError } from '@/lib/api-client';
import { useToast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/public-layout';
import { DataTable } from '@/components/ui/data-display';
import { StatusBadge } from '@/components/ui/status-badge';
import { TextField } from '@/components/ui/forms';
import { LoadingSkeleton } from '@/components/ui/feedback';

export function TaxonomyManager({
  kind,
  title,
  description,
}: {
  kind: 'categories' | 'industries' | 'skills';
  title: string;
  description: string;
}) {
  const { pushToast } = useToast();
  const [items, setItems] = useState<TaxonomyItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await apiGet<TaxonomyItemDto[]>(`/admin/taxonomy/${kind}`));
    } finally {
      setLoading(false);
    }
  }, [kind]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest(`/admin/taxonomy/${kind}`, {
        method: 'POST',
        body: { name, description: desc || undefined, active: true },
      });
      setName('');
      setDesc('');
      await load();
      pushToast({ variant: 'success', title: `${title} entry created` });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Save failed',
        description:
          err instanceof ApiClientError ? err.message : 'Check fields.',
      });
    }
  };

  const toggleActive = async (item: TaxonomyItemDto) => {
    await apiRequest(`/admin/taxonomy/${kind}/${item.id}`, {
      method: 'PATCH',
      body: {
        name: item.name,
        description: item.description || undefined,
        active: !item.active,
      },
    });
    await load();
  };

  return (
    <div className="space-y-6">
      <PageHeader title={title} description={description} />

      <form
        onSubmit={handleCreate}
        className="grid items-end gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:grid-cols-3"
      >
        <TextField
          label="Name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <TextField
          label="Description"
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
        />
        <button
          type="submit"
          className="rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
        >
          Add Entry
        </button>
      </form>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : (
        <DataTable
          rows={items}
          rowKey={(r) => r.id}
          columns={[
            {
              key: 'name',
              header: 'Name',
              render: (r) => (
                <span className="font-semibold text-slate-900">{r.name}</span>
              ),
            },
            {
              key: 'slug',
              header: 'Slug',
              render: (r) => (
                <span className="font-mono text-xs text-slate-600">
                  {r.slug}
                </span>
              ),
            },
            {
              key: 'status',
              header: 'Status',
              render: (r) => (
                <StatusBadge status={r.active ? 'active' : 'paused'} />
              ),
            },
            {
              key: 'actions',
              header: 'Actions',
              render: (r) => (
                <button
                  type="button"
                  onClick={() => void toggleActive(r)}
                  className="rounded border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {r.active ? 'Deactivate' : 'Activate'}
                </button>
              ),
            },
          ]}
        />
      )}
    </div>
  );
}
