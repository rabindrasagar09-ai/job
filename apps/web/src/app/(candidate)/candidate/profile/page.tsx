'use client';

import React, { useEffect, useState } from 'react';
import { CandidateProfileDto } from '@job-portal/shared';
import { apiGet, apiRequest, ApiClientError } from '@/lib/api-client';
import { useToast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/public-layout';
import { MultiSelect, TextField } from '@/components/ui/forms';
import { LoadingSkeleton } from '@/components/ui/feedback';
import { StatusBadge } from '@/components/ui/status-badge';

export default function CandidateProfilePage() {
  const { pushToast } = useToast();
  const [profile, setProfile] = useState<CandidateProfileDto | null>(null);
  const [fullName, setFullName] = useState('');
  const [headline, setHeadline] = useState('');
  const [summary, setSummary] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [country, setCountry] = useState('India');
  const [preferredRoles, setPreferredRoles] = useState<string[]>([]);
  const [preferredLocations, setPreferredLocations] = useState<string[]>([]);
  const [expectedSalaryMajor, setExpectedSalaryMajor] = useState('');
  const [noticePeriodDays, setNoticePeriodDays] = useState('');
  const [isProfilePublic, setIsProfilePublic] = useState(false);
  const [showContactBeforeApply, setShowContactBeforeApply] = useState(false);

  const [phoneInput, setPhoneInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [otpSent, setOtpSent] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void apiGet<CandidateProfileDto>('/candidate/profile')
      .then((p) => {
        setProfile(p);
        setFullName(p.fullName);
        setHeadline(p.headline || '');
        setSummary(p.summary || '');
        setCity(p.location?.city || '');
        setState(p.location?.state || '');
        setCountry(p.location?.country || 'India');
        setPreferredRoles(p.preferredRoles || []);
        setPreferredLocations(p.preferredLocations || []);
        setExpectedSalaryMajor(
          p.expectedSalaryMinor ? String(p.expectedSalaryMinor / 100) : '',
        );
        setNoticePeriodDays(
          p.noticePeriodDays !== null && p.noticePeriodDays !== undefined
            ? String(p.noticePeriodDays)
            : '',
        );
        setIsProfilePublic(p.isProfilePublic);
        setShowContactBeforeApply(p.showContactBeforeApply);
        setPhoneInput(p.phone || '');
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      const res = await apiRequest<CandidateProfileDto>('/candidate/profile', {
        method: 'PATCH',
        body: {
          fullName,
          headline: headline || null,
          summary: summary || null,
          location: { city, state, country },
          preferredRoles,
          preferredLocations,
          expectedSalaryMinor: expectedSalaryMajor
            ? Math.round(Number(expectedSalaryMajor) * 100)
            : null,
          noticePeriodDays: noticePeriodDays ? Number(noticePeriodDays) : null,
          isProfilePublic,
          showContactBeforeApply,
        },
      });
      setProfile(res.data);
      pushToast({ variant: 'success', title: 'Profile updated' });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Save failed',
        description:
          err instanceof ApiClientError ? err.message : 'Please try again.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSendOtp = async () => {
    try {
      await apiRequest('/auth/send-otp', {
        method: 'POST',
        body: { phone: phoneInput },
      });
      setOtpSent(true);
      pushToast({ variant: 'success', title: 'OTP dispatched' });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Failed to send OTP',
        description:
          err instanceof ApiClientError ? err.message : 'Check phone number.',
      });
    }
  };

  const handleVerifyOtp = async () => {
    try {
      await apiRequest('/auth/verify-otp', {
        method: 'POST',
        body: { phone: phoneInput, otp: otpInput },
      });
      const updated = await apiGet<CandidateProfileDto>('/candidate/profile');
      setProfile(updated);
      setOtpSent(false);
      setOtpInput('');
      pushToast({ variant: 'success', title: 'Phone number verified' });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Invalid OTP',
        description:
          err instanceof ApiClientError ? err.message : 'Try again.',
      });
    }
  };

  if (loading) return <LoadingSkeleton rows={5} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Candidate Profile"
        description={`Completeness: ${profile?.completenessScore ?? 0}% • Manage your public/private recruitment profile.`}
      />

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-base font-bold text-slate-900">
          Verified Contact Details
        </h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          <div>
            <p className="text-xs text-slate-500">Email</p>
            <div className="mt-1 flex items-center gap-2 text-sm font-medium">
              <span>{profile?.email}</span>
              <StatusBadge
                status={profile?.emailVerified ? 'verified' : 'pending'}
              />
            </div>
          </div>
          <div>
            <p className="text-xs text-slate-500">Phone Verification</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <input
                type="tel"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="+91 9876543210"
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
              />
              <button
                type="button"
                onClick={handleSendOtp}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold hover:bg-slate-50"
              >
                Send OTP
              </button>
              {profile?.phoneVerified && <StatusBadge status="verified" />}
            </div>
            {otpSent && (
              <div className="mt-2 flex items-center gap-2">
                <input
                  type="text"
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value)}
                  placeholder="6-digit OTP"
                  className="w-32 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                />
                <button
                  type="button"
                  onClick={handleVerifyOtp}
                  className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white"
                >
                  Verify OTP
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      <form
        onSubmit={handleSave}
        className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Full Name"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
          />
          <TextField
            label="Professional Headline"
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder="e.g. Senior Backend Engineer (Node.js / MongoDB)"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-800">
            Professional Summary
          </label>
          <textarea
            rows={4}
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <TextField
            label="City"
            value={city}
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
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Expected Annual Salary (INR)"
            type="number"
            min={0}
            value={expectedSalaryMajor}
            onChange={(e) => setExpectedSalaryMajor(e.target.value)}
          />
          <TextField
            label="Notice Period (Days)"
            type="number"
            min={0}
            value={noticePeriodDays}
            onChange={(e) => setNoticePeriodDays(e.target.value)}
          />
        </div>

        <MultiSelect
          label="Preferred Roles"
          options={['Software Engineer', 'Product Manager', 'Data Analyst']}
          selected={preferredRoles}
          onChange={setPreferredRoles}
        />

        <MultiSelect
          label="Preferred Locations"
          options={['Bengaluru', 'Mumbai', 'Hyderabad', 'Remote']}
          selected={preferredLocations}
          onChange={setPreferredLocations}
        />

        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
          <p className="font-semibold text-slate-900">Privacy Controls</p>
          <label className="flex items-center gap-2 text-slate-700">
            <input
              type="checkbox"
              checked={isProfilePublic}
              onChange={(e) => setIsProfilePublic(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            Allow verified employers to discover my profile summary
          </label>
          <label className="flex items-center gap-2 text-slate-700">
            <input
              type="checkbox"
              checked={showContactBeforeApply}
              onChange={(e) => setShowContactBeforeApply(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300"
            />
            Expose my contact details before I apply (disabled by default)
          </label>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-brand-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </form>
    </div>
  );
}
