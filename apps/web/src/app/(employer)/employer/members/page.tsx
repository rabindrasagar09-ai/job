'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CompanyRole, EmployerJobDto } from '@job-portal/shared';
import { apiGet, apiGetWithMeta, apiRequest, ApiClientError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/public-layout';
import { SelectField, TextField } from '@/components/ui/forms';
import { StatusBadge } from '@/components/ui/status-badge';
import { LoadingSkeleton } from '@/components/ui/feedback';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';

interface MemberRow {
  id: string;
  userId: string;
  name: string;
  email: string;
  role: CompanyRole;
  assignedJobIds: string[];
  createdAt: string;
}

interface InvitationRow {
  id: string;
  email: string;
  role: CompanyRole;
  expiresAt: string;
  isExpired: boolean;
}

export default function EmployerMembersPage() {
  const { auth, refreshAuth } = useAuth();
  const { pushToast } = useToast();
  const companyId = auth?.activeCompanyId;

  const [members, setMembers] = useState<MemberRow[]>([]);
  const [invitations, setInvitations] = useState<InvitationRow[]>([]);
  const [jobs, setJobs] = useState<EmployerJobDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<CompanyRole>(
    CompanyRole.RECRUITER,
  );
  const [inviteAssignedJobIds, setInviteAssignedJobIds] = useState<string[]>([]);
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [memberJobDraft, setMemberJobDraft] = useState<string[]>([]);
  const [transferTarget, setTransferTarget] = useState('');
  const [removeTarget, setRemoveTarget] = useState<MemberRow | null>(null);

  const load = useCallback(async () => {
    if (!companyId) return;
    try {
      setLoading(true);
      const [mRes, jRes] = await Promise.all([
        apiGet<{ members: MemberRow[]; invitations: InvitationRow[] }>(
          `/companies/${companyId}/members`,
          { companyId },
        ),
        apiGetWithMeta<EmployerJobDto[]>('/employer/jobs?limit=50', {
          companyId,
        }),
      ]);
      setMembers(mRes.members || []);
      setInvitations(mRes.invitations || []);
      setJobs(jRes.data || []);
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyId) return;
    try {
      const includeJobs =
        inviteRole === CompanyRole.RECRUITER || inviteRole === CompanyRole.VIEWER;
      await apiRequest(`/companies/${companyId}/invitations`, {
        method: 'POST',
        companyId,
        body: {
          email: inviteEmail,
          role: inviteRole,
          ...(includeJobs && inviteAssignedJobIds.length > 0
            ? { assignedJobIds: inviteAssignedJobIds }
            : {}),
        },
      });
      setInviteEmail('');
      setInviteAssignedJobIds([]);
      await load();
      pushToast({ variant: 'success', title: 'Invitation dispatched' });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Invitation failed',
        description:
          err instanceof ApiClientError ? err.message : 'Check permissions.',
      });
    }
  };

  const handleSaveMemberJobs = async (member: MemberRow) => {
    if (!companyId) return;
    try {
      await apiRequest(`/companies/${companyId}/members/${member.id}`, {
        method: 'PATCH',
        companyId,
        body: { role: member.role, assignedJobIds: memberJobDraft },
      });
      setEditingMemberId(null);
      await load();
      pushToast({ variant: 'success', title: 'Job assignments updated' });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Assignment update failed',
        description:
          err instanceof ApiClientError ? err.message : 'Check constraints.',
      });
    }
  };

  const handleRoleChange = async (memberId: string, role: CompanyRole) => {
    if (!companyId) return;
    try {
      await apiRequest(`/companies/${companyId}/members/${memberId}`, {
        method: 'PATCH',
        companyId,
        body: { role },
      });
      await load();
      pushToast({ variant: 'success', title: 'Member role updated' });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Role update blocked',
        description:
          err instanceof ApiClientError ? err.message : 'Check constraints.',
      });
    }
  };

  const handleRemove = async () => {
    if (!companyId || !removeTarget) return;
    try {
      await apiRequest(`/companies/${companyId}/members/${removeTarget.id}`, {
        method: 'DELETE',
        companyId,
      });
      setRemoveTarget(null);
      await load();
      pushToast({ variant: 'success', title: 'Member removed' });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Cannot remove member',
        description:
          err instanceof ApiClientError ? err.message : 'Check constraints.',
      });
    }
  };

  const handleTransferOwnership = async () => {
    if (!companyId || !transferTarget) return;
    try {
      await apiRequest(`/companies/${companyId}/transfer-ownership`, {
        method: 'POST',
        companyId,
        body: { targetMemberId: transferTarget },
      });
      await refreshAuth();
      await load();
      pushToast({ variant: 'success', title: 'Ownership transferred' });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Transfer failed',
        description:
          err instanceof ApiClientError ? err.message : 'Try again.',
      });
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Team Members & Roles"
        description="Invite recruiters, admins, or read-only viewers with tenant-scoped job restrictions."
      />

      <form
        onSubmit={handleInvite}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="grid items-end gap-4 sm:grid-cols-3">
          <TextField
            label="Colleague Email"
            type="email"
            required
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
          />
          <SelectField
            label="Role"
            required
            value={inviteRole}
            onChange={(e) => setInviteRole(e.target.value as CompanyRole)}
            options={[
              { value: CompanyRole.COMPANY_ADMIN, label: 'Company Admin' },
              { value: CompanyRole.RECRUITER, label: 'Recruiter / HR' },
              { value: CompanyRole.VIEWER, label: 'Viewer / Hiring Manager' },
            ]}
          />
          <button
            type="submit"
            className="rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
          >
            Send Invite
          </button>
        </div>

        {(inviteRole === CompanyRole.RECRUITER ||
          inviteRole === CompanyRole.VIEWER) &&
          jobs.length > 0 && (
            <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
              <p className="text-xs font-semibold text-slate-700">
                Assign Jobs (Optional for Recruiters; required for Viewers to see specific jobs)
              </p>
              <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {jobs.map((job) => {
                  const checked = inviteAssignedJobIds.includes(job.id);
                  return (
                    <label
                      key={job.id}
                      className="flex items-center gap-2 text-xs text-slate-700"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          setInviteAssignedJobIds((prev) =>
                            e.target.checked
                              ? [...prev, job.id]
                              : prev.filter((id) => id !== job.id),
                          )
                        }
                      />
                      <span className="truncate">{job.title}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
      </form>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">
          Active Team ({members.length})
        </h2>
        <div className="mt-4 divide-y divide-slate-100">
          {members.map((m) => (
            <div key={m.id} className="py-3.5 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="font-semibold text-slate-900">{m.name}</p>
                  <p className="text-xs text-slate-500">
                    {m.email} • Assigned jobs:{' '}
                    {m.assignedJobIds.length === 0
                      ? m.role === CompanyRole.VIEWER
                        ? 'None (0 jobs visible)'
                        : 'All company jobs'
                      : `${m.assignedJobIds.length} job(s)`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {m.role === CompanyRole.OWNER ? (
                    <StatusBadge status="owner" />
                  ) : (
                    <>
                      <select
                        aria-label={`Change role for ${m.name}`}
                        value={m.role}
                        onChange={(e) =>
                          void handleRoleChange(
                            m.id,
                            e.target.value as CompanyRole,
                          )
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                      >
                        <option value={CompanyRole.COMPANY_ADMIN}>
                          Company Admin
                        </option>
                        <option value={CompanyRole.RECRUITER}>Recruiter</option>
                        <option value={CompanyRole.VIEWER}>Viewer</option>
                      </select>
                      {(m.role === CompanyRole.RECRUITER ||
                        m.role === CompanyRole.VIEWER) && (
                        <button
                          type="button"
                          onClick={() => {
                            if (editingMemberId === m.id) {
                              setEditingMemberId(null);
                            } else {
                              setEditingMemberId(m.id);
                              setMemberJobDraft(m.assignedJobIds);
                            }
                          }}
                          className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          {editingMemberId === m.id ? 'Close Jobs' : 'Assign Jobs'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setRemoveTarget(m)}
                        className="rounded-lg border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                      >
                        Remove
                      </button>
                    </>
                  )}
                </div>
              </div>

              {editingMemberId === m.id && (
                <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-xs font-semibold text-slate-700">
                    Select assigned jobs for {m.name}
                    {m.role === CompanyRole.RECRUITER
                      ? ' (leave empty to allow all company jobs)'
                      : ' (viewers only see selected jobs)'}
                  </p>
                  {jobs.length === 0 ? (
                    <p className="mt-1 text-xs text-slate-500">
                      No company jobs created yet.
                    </p>
                  ) : (
                    <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {jobs.map((job) => (
                        <label
                          key={job.id}
                          className="flex items-center gap-2 text-xs text-slate-700"
                        >
                          <input
                            type="checkbox"
                            checked={memberJobDraft.includes(job.id)}
                            onChange={(e) =>
                              setMemberJobDraft((prev) =>
                                e.target.checked
                                  ? [...prev, job.id]
                                  : prev.filter((id) => id !== job.id),
                              )
                            }
                          />
                          <span className="truncate">{job.title}</span>
                        </label>
                      ))}
                    </div>
                  )}
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSaveMemberJobs(m)}
                      className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
                    >
                      Save Assignments
                    </button>
                    <button
                      type="button"
                      onClick={() => setMemberJobDraft([])}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-700"
                    >
                      Clear All
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {invitations.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">
            Pending Invitations
          </h2>
          <div className="mt-3 divide-y divide-slate-100 text-sm">
            {invitations.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2.5"
              >
                <div>
                  <p className="font-medium text-slate-900">{inv.email}</p>
                  <p className="text-xs text-slate-500">
                    Role: {inv.role} • Expires {formatDateTime(inv.expiresAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <StatusBadge status={inv.isExpired ? 'expired' : 'pending'} />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!companyId) return;
                      await apiRequest(
                        `/companies/${companyId}/invitations/${inv.id}`,
                        { method: 'DELETE', companyId },
                      );
                      await load();
                    }}
                    className="rounded border border-slate-300 px-2.5 py-1 text-xs text-slate-700"
                  >
                    Revoke
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {members.some((m) => m.role !== CompanyRole.OWNER) && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-bold text-slate-900">
            Controlled Ownership Transfer
          </h2>
          <p className="mt-1 text-xs text-slate-600">
            Last-owner protection prevents removing the sole owner. Transfer
            ownership to an active member below ({jobs.length} active company
            job(s) remain intact).
          </p>
          <div className="mt-3 flex flex-wrap gap-3">
            <select
              value={transferTarget}
              onChange={(e) => setTransferTarget(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Select target member...</option>
              {members
                .filter((m) => m.role !== CompanyRole.OWNER)
                .map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.email})
                  </option>
                ))}
            </select>
            <button
              type="button"
              disabled={!transferTarget}
              onClick={() => void handleTransferOwnership()}
              className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-40"
            >
              Transfer Ownership
            </button>
          </div>
        </section>
      )}

      <ConfirmDialog
        open={Boolean(removeTarget)}
        title="Remove team member?"
        description={`Remove ${removeTarget?.name} from this company workspace?`}
        confirmLabel="Remove Member"
        destructive
        onConfirm={() => void handleRemove()}
        onCancel={() => setRemoveTarget(null)}
      />
    </div>
  );
}
