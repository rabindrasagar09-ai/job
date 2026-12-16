'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { NotificationDto } from '@job-portal/shared';
import { apiGetWithMeta, apiRequest } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { PageHeader } from '@/components/layout/public-layout';
import { EmptyState, LoadingSkeleton } from '@/components/ui/feedback';

export function NotificationsView() {
  const [items, setItems] = useState<NotificationDto[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiGetWithMeta<NotificationDto[]>('/notifications?limit=30');
      setItems(res.data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description="In-app activity updates and status alerts."
        actions={
          <button
            type="button"
            onClick={async () => {
              await apiRequest('/notifications/read-all', { method: 'POST' });
              await load();
            }}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Mark all read
          </button>
        }
      />

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No notifications yet"
          description="Updates on applications, interviews, and verification appear here."
        />
      ) : (
        <div className="space-y-2">
          {items.map((n) => (
            <div
              key={n.id}
              className={`flex flex-wrap items-start justify-between gap-3 rounded-xl border p-4 ${
                n.readAt
                  ? 'border-slate-200 bg-white'
                  : 'border-brand-200 bg-brand-50/40'
              }`}
            >
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  {n.title}
                </p>
                <p className="mt-0.5 text-sm text-slate-600">{n.message}</p>
                <p className="mt-1 text-xs text-slate-400">
                  {formatDateTime(n.createdAt)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {n.linkUrl && (
                  <Link
                    href={n.linkUrl}
                    className="text-xs font-semibold text-brand-600 hover:underline"
                  >
                    View →
                  </Link>
                )}
                {!n.readAt && (
                  <button
                    type="button"
                    onClick={async () => {
                      await apiRequest(`/notifications/${n.id}/read`, {
                        method: 'POST',
                      });
                      await load();
                    }}
                    className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                  >
                    Mark read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
