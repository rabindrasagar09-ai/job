'use client';

import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import {
  CandidateSkillDto,
  SkillProficiency,
  TaxonomyItemDto,
} from '@job-portal/shared';
import { apiGet, apiRequest, ApiClientError } from '@/lib/api-client';
import { useToast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/public-layout';
import { SelectField, TextField } from '@/components/ui/forms';
import { EmptyState, LoadingSkeleton } from '@/components/ui/feedback';

export default function CandidateSkillsPage() {
  const { pushToast } = useToast();
  const [skills, setSkills] = useState<CandidateSkillDto[]>([]);
  const [taxonomySkills, setTaxonomySkills] = useState<TaxonomyItemDto[]>([]);
  const [skillId, setSkillId] = useState('');
  const [proficiency, setProficiency] = useState<SkillProficiency>(
    SkillProficiency.INTERMEDIATE,
  );
  const [years, setYears] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [mine, tax] = await Promise.all([
        apiGet<CandidateSkillDto[]>('/candidate/skills'),
        apiGet<{ skills: TaxonomyItemDto[] }>('/public/taxonomy'),
      ]);
      setSkills(mine);
      setTaxonomySkills(tax.skills || []);
      if (tax.skills?.length && !skillId) setSkillId(tax.skills[0].id);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!skillId) return;
    try {
      await apiRequest('/candidate/skills', {
        method: 'POST',
        body: {
          skillId,
          proficiency,
          years: years ? Number(years) : null,
        },
      });
      setYears('');
      await load();
      pushToast({ variant: 'success', title: 'Skill saved' });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Failed to add skill',
        description:
          err instanceof ApiClientError ? err.message : 'Try again.',
      });
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Skills"
        description="Associate taxonomy skills with your proficiency and years of experience."
      />

      <form
        onSubmit={handleAdd}
        className="grid items-end gap-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:grid-cols-4"
      >
        <SelectField
          label="Skill"
          required
          value={skillId}
          onChange={(e) => setSkillId(e.target.value)}
          options={taxonomySkills.map((s) => ({ value: s.id, label: s.name }))}
        />
        <SelectField
          label="Proficiency"
          required
          value={proficiency}
          onChange={(e) => setProficiency(e.target.value as SkillProficiency)}
          options={Object.values(SkillProficiency).map((p) => ({
            value: p,
            label: p,
          }))}
        />
        <TextField
          label="Years"
          type="number"
          min={0}
          max={60}
          value={years}
          onChange={(e) => setYears(e.target.value)}
        />
        <button
          type="submit"
          className="rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
        >
          Add Skill
        </button>
      </form>

      {loading ? (
        <LoadingSkeleton rows={2} />
      ) : skills.length === 0 ? (
        <EmptyState
          title="No skills associated yet"
          description="Select skills from the platform taxonomy above."
        />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {skills.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div>
                <p className="font-semibold text-slate-900">{s.skillName}</p>
                <p className="text-xs capitalize text-slate-500">
                  {s.proficiency}
                  {s.years !== null && s.years !== undefined
                    ? ` • ${s.years} yr(s)`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                aria-label={`Remove ${s.skillName}`}
                onClick={async () => {
                  await apiRequest(`/candidate/skills/${s.id}`, {
                    method: 'DELETE',
                  });
                  await load();
                }}
                className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
