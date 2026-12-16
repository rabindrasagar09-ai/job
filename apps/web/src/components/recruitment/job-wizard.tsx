'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  EmployerJobDto,
  EmploymentType,
  JobQuestionType,
  PayPeriod,
  SubscriptionDto,
  TaxonomyItemDto,
  WorkMode,
} from '@job-portal/shared';
import { apiGet, apiRequest, ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/ui/toast';
import {
  DatePicker,
  MultiSelect,
  RichTextEditor,
  SalaryRange,
  SelectField,
  TextField,
} from '@/components/ui/forms';
import { Alert } from '@/components/ui/alert';
import { JobPreview } from '@/components/recruitment/job-card';

const STEPS = [
  '1. Basic Details',
  '2. Work Arrangement',
  '3. Compensation',
  '4. Experience & Education',
  '5. Skills & Requirements',
  '6. Working Conditions',
  '7. Application Settings',
  '8. Preview & Submit',
];

interface WizardQuestion {
  prompt: string;
  type: JobQuestionType;
  options: string[];
  required: boolean;
}

export function JobWizard({ existingJob }: { existingJob?: EmployerJobDto }) {
  const router = useRouter();
  const { auth } = useAuth();
  const { pushToast } = useToast();
  const companyId = auth?.activeCompanyId;

  const [step, setStep] = useState(
    existingJob?.wizardStepCompleted
      ? Math.min(8, Math.max(1, existingJob.wizardStepCompleted))
      : 1,
  );
  const [draftId, setDraftId] = useState<string | null>(
    existingJob?.id ?? null,
  );
  const [categories, setCategories] = useState<TaxonomyItemDto[]>([]);
  const [industries, setIndustries] = useState<TaxonomyItemDto[]>([]);
  const [skillNames, setSkillNames] = useState<string[]>([]);
  const [subscription, setSubscription] = useState<SubscriptionDto | null>(
    null,
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [autosaveStatus, setAutosaveStatus] = useState<string>('');

  // Form state across all 8 steps
  const [title, setTitle] = useState(existingJob?.title || '');
  const [categoryId, setCategoryId] = useState(existingJob?.categoryId || '');
  const [industryId, setIndustryId] = useState(existingJob?.industryId || '');
  const [department, setDepartment] = useState(existingJob?.department || '');
  const [description, setDescription] = useState(
    existingJob?.description || '',
  );
  const [vacancies, setVacancies] = useState(
    String(existingJob?.vacancies ?? 1),
  );

  const [employmentType, setEmploymentType] = useState<EmploymentType>(
    existingJob?.employmentType ?? EmploymentType.FULL_TIME,
  );
  const [workMode, setWorkMode] = useState<WorkMode>(
    existingJob?.workMode ?? WorkMode.HYBRID,
  );
  const [city, setCity] = useState(existingJob?.location?.city || '');
  const [state, setState] = useState(existingJob?.location?.state || '');
  const [country, setCountry] = useState(
    existingJob?.location?.country || 'India',
  );
  const [eligibleRegion, setEligibleRegion] = useState(
    existingJob?.location?.eligibleRegion || '',
  );

  const [salaryMinMajor, setSalaryMinMajor] = useState(
    existingJob?.salary?.minMinor !== undefined
      ? String(existingJob.salary.minMinor / 100)
      : '',
  );
  const [salaryMaxMajor, setSalaryMaxMajor] = useState(
    existingJob?.salary?.maxMinor !== undefined
      ? String(existingJob.salary.maxMinor / 100)
      : '',
  );
  const [salaryCurrency, setSalaryCurrency] = useState(
    existingJob?.salary?.currency || 'INR',
  );
  const [payPeriod, setPayPeriod] = useState<PayPeriod>(
    existingJob?.salary?.payPeriod ?? PayPeriod.YEARLY,
  );
  const [isSalaryHidden, setIsSalaryHidden] = useState(
    existingJob?.isSalaryHidden ?? true,
  );
  const [isSalaryNegotiable, setIsSalaryNegotiable] = useState(
    existingJob?.salary?.negotiable ?? false,
  );

  const [expMinMonths, setExpMinMonths] = useState(
    String(existingJob?.experienceMinMonths ?? 0),
  );
  const [expMaxMonths, setExpMaxMonths] = useState(
    String(existingJob?.experienceMaxMonths ?? 24),
  );
  const [educationRequirement, setEducationRequirement] = useState(
    existingJob?.educationRequirement || '',
  );

  const [responsibilities, setResponsibilities] = useState(
    existingJob?.responsibilities || '',
  );
  const [requirements, setRequirements] = useState(
    existingJob?.requirements || '',
  );
  const [requiredSkills, setRequiredSkills] = useState<string[]>(
    existingJob?.requiredSkills || existingJob?.skills || [],
  );
  const [preferredSkills, setPreferredSkills] = useState<string[]>(
    existingJob?.preferredSkills || [],
  );

  const [benefits, setBenefits] = useState(existingJob?.benefits || '');
  const [shifts, setShifts] = useState(
    existingJob?.workingConditions?.shifts || '',
  );
  const [hoursPerWeek, setHoursPerWeek] = useState(
    existingJob?.workingConditions?.hoursPerWeek
      ? String(existingJob.workingConditions.hoursPerWeek)
      : '',
  );
  const [timezone, setTimezone] = useState(
    existingJob?.workingConditions?.timezone || 'Asia/Kolkata',
  );
  const [probationPeriod, setProbationPeriod] = useState(
    existingJob?.workingConditions?.probationPeriod || '',
  );
  const [joiningDate, setJoiningDate] = useState(
    existingJob?.workingConditions?.joiningDate || '',
  );
  const [travelRequirement, setTravelRequirement] = useState(
    existingJob?.workingConditions?.travelRequirement || '',
  );

  const [deadline, setDeadline] = useState(
    existingJob?.deadline ? existingJob.deadline.slice(0, 10) : '',
  );
  const [deadlineTimezone, setDeadlineTimezone] = useState(
    existingJob?.deadlineTimezone || 'Asia/Kolkata',
  );
  const [requireResume, setRequireResume] = useState(
    existingJob?.applicationSettings?.requireResume ?? true,
  );
  const [requirePortfolio, setRequirePortfolio] = useState(
    existingJob?.applicationSettings?.requirePortfolio ?? false,
  );
  const [requireCertificates, setRequireCertificates] = useState(
    existingJob?.applicationSettings?.requireCertificates ?? false,
  );
  const [externalApplyUrl, setExternalApplyUrl] = useState(
    existingJob?.applicationSettings?.externalApplyUrl || '',
  );
  const [questions, setQuestions] = useState<WizardQuestion[]>(
    existingJob?.questions?.map((q) => ({
      prompt: q.prompt,
      type: q.type,
      options: q.options || [],
      required: q.required,
    })) || [],
  );

  useEffect(() => {
    void apiGet<{
      categories: TaxonomyItemDto[];
      industries: TaxonomyItemDto[];
      skills: TaxonomyItemDto[];
    }>('/public/taxonomy').then((t) => {
      setCategories(t.categories || []);
      setIndustries(t.industries || []);
      setSkillNames((t.skills || []).map((s) => s.name));
      if (!categoryId && t.categories?.length) {
        setCategoryId(t.categories[0].id);
      }
    });
    if (companyId) {
      void apiGet<SubscriptionDto | null>('/subscriptions/current', {
        companyId,
      })
        .then(setSubscription)
        .catch(() => undefined);
    }
  }, [categoryId, companyId]);

  const buildPayload = (stepNumber: number) => ({
    title: title.trim() || 'Untitled Draft',
    categoryId,
    industryId: industryId || undefined,
    department: department || undefined,
    description,
    responsibilities: responsibilities || undefined,
    requirements: requirements || undefined,
    vacancies: Math.max(1, Number(vacancies) || 1),
    employmentType,
    workMode,
    location: {
      city: city || undefined,
      state: state || undefined,
      country: country || undefined,
      eligibleRegion: eligibleRegion || undefined,
    },
    salary: {
      minMinor: salaryMinMajor
        ? Math.round(Number(salaryMinMajor) * 100)
        : undefined,
      maxMinor: salaryMaxMajor
        ? Math.round(Number(salaryMaxMajor) * 100)
        : undefined,
      currency: salaryCurrency,
      payPeriod,
      negotiable: isSalaryNegotiable,
    },
    isSalaryHidden,
    experienceMinMonths: Math.max(0, Number(expMinMonths) || 0),
    experienceMaxMonths: Math.max(0, Number(expMaxMonths) || 0),
    educationRequirement: educationRequirement || undefined,
    requiredSkills,
    preferredSkills,
    benefits: benefits || undefined,
    workingConditions: {
      shifts: shifts || undefined,
      hoursPerWeek: hoursPerWeek ? Number(hoursPerWeek) : undefined,
      timezone: timezone || undefined,
      probationPeriod: probationPeriod || undefined,
      joiningDate: joiningDate || undefined,
      travelRequirement: travelRequirement || undefined,
    },
    deadline: deadline ? new Date(`${deadline}T23:59:59Z`).toISOString() : null,
    deadlineTimezone,
    applicationSettings: {
      requireResume,
      requirePortfolio,
      requireCertificates,
      externalApplyUrl: externalApplyUrl || null,
    },
    questions,
    wizardStepCompleted: stepNumber,
  });

  const validateStep = (targetStep: number): boolean => {
    const nextErrors: Record<string, string> = {};
    if (targetStep >= 1) {
      if (title.trim().length < 2)
        nextErrors.title = 'Job title must be at least 2 characters.';
      if (!categoryId) nextErrors.categoryId = 'Select a category.';
      if (description.trim().length < 20)
        nextErrors.description =
          'Job description must be at least 20 characters.';
    }
    if (targetStep >= 2) {
      if (
        (workMode === WorkMode.OFFICE || workMode === WorkMode.HYBRID) &&
        !city.trim()
      ) {
        nextErrors.city = 'City is required for office and hybrid roles.';
      }
    }
    if (
      salaryMinMajor &&
      salaryMaxMajor &&
      Number(salaryMinMajor) > Number(salaryMaxMajor)
    ) {
      nextErrors.salary = 'Minimum salary cannot exceed maximum salary.';
    }
    if (Number(expMinMonths) > Number(expMaxMonths)) {
      nextErrors.experience = 'Min experience months cannot exceed max.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const saveDraft = async (silent = false): Promise<string | null> => {
    if (!companyId || !categoryId || !title.trim()) return draftId;
    try {
      setSaving(true);
      const payload = buildPayload(step);
      if (!draftId) {
        const res = await apiRequest<EmployerJobDto>('/jobs', {
          method: 'POST',
          companyId,
          body: payload,
        });
        setDraftId(res.data.id);
        setAutosaveStatus('Draft saved');
        if (!silent) pushToast({ variant: 'success', title: 'Draft created' });
        return res.data.id;
      } else {
        await apiRequest<EmployerJobDto>(`/jobs/${draftId}`, {
          method: 'PATCH',
          companyId,
          body: payload,
        });
        setAutosaveStatus(
          `Saved at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
        );
        if (!silent) pushToast({ variant: 'success', title: 'Draft saved' });
        return draftId;
      }
    } catch (err) {
      if (!silent) {
        pushToast({
          variant: 'error',
          title: 'Save failed',
          description:
            err instanceof ApiClientError ? err.message : 'Check fields.',
        });
      }
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleNextStep = async () => {
    if (!validateStep(step)) return;
    await saveDraft(true);
    setStep((s) => Math.min(8, s + 1));
  };

  const handleSubmitModeration = async () => {
    if (!validateStep(8)) return;
    try {
      setSubmitting(true);
      const id = await saveDraft(true);
      if (!id || !companyId) return;
      const res = await apiRequest<EmployerJobDto>(`/jobs/${id}/submit`, {
        method: 'POST',
        companyId,
      });
      pushToast({
        variant: 'success',
        title: `Job ${res.data.status}`,
        description:
          res.data.status === 'published'
            ? 'Job is live and searchable.'
            : 'Job submitted to moderation queue.',
      });
      router.push('/employer/jobs');
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Submission blocked',
        description:
          err instanceof ApiClientError ? err.message : 'Check required fields.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {existingJob?.moderationReason && (
        <Alert variant="warning" title="Moderation Outcome / Feedback">
          {existingJob.moderationReason}
        </Alert>
      )}

      {/* Progress stepper */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <span className="text-xs font-semibold text-slate-500">
            Step {step} of 8
          </span>
          {autosaveStatus && (
            <span className="text-xs text-emerald-700">{autosaveStatus}</span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 lg:grid-cols-8">
          {STEPS.map((label, idx) => {
            const num = idx + 1;
            const active = step === num;
            return (
              <button
                key={label}
                type="button"
                onClick={() => setStep(num)}
                className={`rounded-lg px-2 py-2 text-left text-[11px] font-medium transition ${
                  active
                    ? 'bg-brand-600 text-white'
                    : num < step
                      ? 'bg-brand-50 text-brand-700'
                      : 'bg-slate-100 text-slate-600'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {Object.keys(errors).length > 0 && (
        <Alert variant="error" title="Please fix the highlighted fields">
          <ul className="list-disc pl-4">
            {Object.values(errors).map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </Alert>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900">
              1. Basic Details
            </h2>
            <TextField
              label="Job Title"
              required
              value={title}
              error={errors.title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Staff Backend Engineer"
            />
            <div className="grid gap-4 sm:grid-cols-3">
              <SelectField
                label="Category"
                required
                value={categoryId}
                error={errors.categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                options={categories.map((c) => ({
                  value: c.id,
                  label: c.name,
                }))}
              />
              <SelectField
                label="Industry"
                value={industryId}
                onChange={(e) => setIndustryId(e.target.value)}
                placeholder="Select industry"
                options={industries.map((i) => ({
                  value: i.id,
                  label: i.name,
                }))}
              />
              <TextField
                label="Department"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="e.g. Engineering"
              />
            </div>
            <TextField
              label="Vacancies"
              type="number"
              required
              min={1}
              max={5000}
              value={vacancies}
              onChange={(e) => setVacancies(e.target.value)}
            />
            <RichTextEditor
              label="Job Description"
              required
              value={description}
              error={errors.description}
              onChange={setDescription}
              placeholder="Describe the role, team, and scope..."
            />
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900">
              2. Work Arrangement
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField
                label="Employment Type"
                required
                value={employmentType}
                onChange={(e) =>
                  setEmploymentType(e.target.value as EmploymentType)
                }
                options={Object.values(EmploymentType).map((t) => ({
                  value: t,
                  label: t.replace(/_/g, ' '),
                }))}
              />
              <SelectField
                label="Work Mode"
                required
                value={workMode}
                onChange={(e) => setWorkMode(e.target.value as WorkMode)}
                options={Object.values(WorkMode).map((m) => ({
                  value: m,
                  label: m,
                }))}
              />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="City"
                required={workMode !== WorkMode.REMOTE}
                value={city}
                error={errors.city}
                onChange={(e) => setCity(e.target.value)}
              />
              <TextField
                label="State"
                value={state}
                onChange={(e) => setState(e.target.value)}
              />
              <TextField
                label="Country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
              />
              <TextField
                label="Eligible Remote Region"
                value={eligibleRegion}
                onChange={(e) => setEligibleRegion(e.target.value)}
                placeholder="e.g. India (IST overlap)"
              />
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900">3. Compensation</h2>
            <SalaryRange
              minMajor={salaryMinMajor}
              maxMajor={salaryMaxMajor}
              currency={salaryCurrency}
              payPeriod={payPeriod}
              isHidden={isSalaryHidden}
              onChange={(next) => {
                setSalaryMinMajor(next.minMajor);
                setSalaryMaxMajor(next.maxMajor);
                setSalaryCurrency(next.currency);
                setPayPeriod(next.payPeriod as PayPeriod);
                setIsSalaryHidden(next.isHidden);
              }}
            />
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={isSalaryNegotiable}
                onChange={(e) => setIsSalaryNegotiable(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              Salary is negotiable
            </label>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900">
              4. Experience & Education
            </h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Minimum Experience (Months)"
                type="number"
                required
                min={0}
                max={600}
                value={expMinMonths}
                onChange={(e) => setExpMinMonths(e.target.value)}
              />
              <TextField
                label="Maximum Experience (Months)"
                type="number"
                required
                min={0}
                max={600}
                value={expMaxMonths}
                onChange={(e) => setExpMaxMonths(e.target.value)}
              />
            </div>
            <TextField
              label="Education / Qualification"
              value={educationRequirement}
              onChange={(e) => setEducationRequirement(e.target.value)}
              placeholder="e.g. Bachelor's degree or equivalent practical experience"
            />
          </div>
        )}

        {step === 5 && (
          <div className="space-y-5">
            <h2 className="text-lg font-bold text-slate-900">
              5. Skills & Requirements
            </h2>
            <MultiSelect
              label="Required Skills"
              options={skillNames}
              selected={requiredSkills}
              onChange={setRequiredSkills}
            />
            <MultiSelect
              label="Preferred Skills"
              options={skillNames}
              selected={preferredSkills}
              onChange={setPreferredSkills}
            />
            <RichTextEditor
              label="Responsibilities"
              value={responsibilities}
              onChange={setResponsibilities}
            />
            <RichTextEditor
              label="Qualifications & Requirements"
              value={requirements}
              onChange={setRequirements}
            />
          </div>
        )}

        {step === 6 && (
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-slate-900">
              6. Working Conditions & Benefits
            </h2>
            <RichTextEditor
              label="Benefits & Perks"
              value={benefits}
              onChange={setBenefits}
              rows={4}
            />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <TextField
                label="Shifts"
                value={shifts}
                onChange={(e) => setShifts(e.target.value)}
                placeholder="e.g. Day shift"
              />
              <TextField
                label="Hours per Week"
                type="number"
                min={1}
                max={168}
                value={hoursPerWeek}
                onChange={(e) => setHoursPerWeek(e.target.value)}
              />
              <TextField
                label="Time Zone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              />
              <TextField
                label="Probation Period"
                value={probationPeriod}
                onChange={(e) => setProbationPeriod(e.target.value)}
              />
              <TextField
                label="Target Joining Date"
                value={joiningDate}
                onChange={(e) => setJoiningDate(e.target.value)}
              />
              <TextField
                label="Travel Requirement"
                value={travelRequirement}
                onChange={(e) => setTravelRequirement(e.target.value)}
              />
            </div>
          </div>
        )}

        {step === 7 && (
          <div className="space-y-5">
            <h2 className="text-lg font-bold text-slate-900">
              7. Application Settings & Screening Questions
            </h2>
            <div className="grid gap-4 sm:grid-cols-3">
              <DatePicker
                label="Application Deadline"
                value={deadline}
                onChange={setDeadline}
              />
              <TextField
                label="Deadline Time Zone"
                value={deadlineTimezone}
                onChange={(e) => setDeadlineTimezone(e.target.value)}
                placeholder="e.g. Asia/Kolkata"
              />
              <TextField
                label="External Apply URL (HTTPS)"
                type="url"
                value={externalApplyUrl}
                onChange={(e) => setExternalApplyUrl(e.target.value)}
                placeholder="https://..."
              />
            </div>
            <div className="flex flex-wrap gap-6 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={requireResume}
                  onChange={(e) => setRequireResume(e.target.checked)}
                />
                Require scanned resume
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={requirePortfolio}
                  onChange={(e) => setRequirePortfolio(e.target.checked)}
                />
                Request portfolio link
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={requireCertificates}
                  onChange={(e) => setRequireCertificates(e.target.checked)}
                />
                Request certificates
              </label>
            </div>

            <div className="space-y-3 border-t border-slate-200 pt-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  Custom Screening Questions ({questions.length})
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    setQuestions([
                      ...questions,
                      {
                        prompt: '',
                        type: JobQuestionType.TEXT,
                        options: [],
                        required: true,
                      },
                    ])
                  }
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50"
                >
                  + Add Question
                </button>
              </div>

              {questions.map((q, idx) => (
                <div
                  key={idx}
                  className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:grid-cols-4"
                >
                  <div className="sm:col-span-2">
                    <input
                      type="text"
                      value={q.prompt}
                      onChange={(e) => {
                        const copy = [...questions];
                        copy[idx].prompt = e.target.value;
                        setQuestions(copy);
                      }}
                      placeholder="Question prompt..."
                      className="w-full rounded border border-slate-300 bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                  <select
                    value={q.type}
                    onChange={(e) => {
                      const copy = [...questions];
                      copy[idx].type = e.target.value as JobQuestionType;
                      setQuestions(copy);
                    }}
                    className="rounded border border-slate-300 bg-white px-2 py-1.5 text-sm"
                  >
                    <option value={JobQuestionType.TEXT}>Short Text</option>
                    <option value={JobQuestionType.TEXTAREA}>Long Text</option>
                    <option value={JobQuestionType.SELECT}>Single Select</option>
                    <option value={JobQuestionType.BOOLEAN}>Yes / No</option>
                    <option value={JobQuestionType.NUMBER}>Number</option>
                  </select>
                  {q.type === JobQuestionType.SELECT && (
                    <div className="sm:col-span-4">
                      <input
                        type="text"
                        value={(q.options || []).join(', ')}
                        onChange={(e) => {
                          const copy = [...questions];
                          copy[idx].options = e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean);
                          setQuestions(copy);
                        }}
                        placeholder="Comma-separated options (e.g. Immediate, 30 days, 60 days)"
                        className="w-full rounded border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-1 text-xs">
                      <input
                        type="checkbox"
                        checked={q.required}
                        onChange={(e) => {
                          const copy = [...questions];
                          copy[idx].required = e.target.checked;
                          setQuestions(copy);
                        }}
                      />
                      Required
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setQuestions(questions.filter((_, i) => i !== idx))
                      }
                      className="text-xs font-medium text-red-600"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 8 && (
          <div className="space-y-6">
            <h2 className="text-lg font-bold text-slate-900">
              8. Preview & Submit for Moderation
            </h2>

            {subscription ? (
              <Alert variant="info" title={`Plan: ${subscription.planName}`}>
                Active jobs used: {subscription.usage.activeJobsCount} /{' '}
                {subscription.entitlements.activeJobs}.
              </Alert>
            ) : (
              <Alert variant="info" title="Plan entitlement status">
                No paid subscription active; submission follows platform
                owner-decision quota settings.
              </Alert>
            )}

            <JobPreview
              job={{
                title,
                workMode,
                employmentType,
                location: { city, state, country, eligibleRegion },
                description,
                responsibilities,
                requirements,
                isSalaryHidden,
                isSalaryDisclosed: !isSalaryHidden,
                salary:
                  !isSalaryHidden && salaryMinMajor && salaryMaxMajor
                    ? {
                        minMinor: Math.round(Number(salaryMinMajor) * 100),
                        maxMinor: Math.round(Number(salaryMaxMajor) * 100),
                        currency: salaryCurrency,
                        payPeriod,
                      }
                    : null,
                status: existingJob?.status,
              }}
            />
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5">
          <div className="flex gap-2">
            {step > 1 && (
              <button
                type="button"
                onClick={() => setStep((s) => s - 1)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Previous
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveDraft(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {saving ? 'Saving...' : 'Save Draft'}
            </button>
          </div>

          {step < 8 ? (
            <button
              type="button"
              onClick={() => void handleNextStep()}
              className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Save & Next →
            </button>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSubmitModeration()}
              className="rounded-lg bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit for Moderation'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
