'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  CompanySize,
  EmployerCompanyDto,
  TaxonomyItemDto,
} from '@job-portal/shared';
import { apiGet, apiRequest, ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/components/providers/auth-provider';
import { useToast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/public-layout';
import { FileUploader, SelectField, TextField } from '@/components/ui/forms';
import { StatusBadge } from '@/components/ui/status-badge';
import { Alert } from '@/components/ui/alert';
import { LoadingSkeleton } from '@/components/ui/feedback';

export default function EmployerCompanyPage() {
  const { auth, refreshAuth } = useAuth();
  const { pushToast } = useToast();

  const [company, setCompany] = useState<EmployerCompanyDto | null>(null);
  const [industries, setIndustries] = useState<TaxonomyItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingAsset, setUploadingAsset] = useState(false);

  const [name, setName] = useState('');
  const [officialEmail, setOfficialEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [website, setWebsite] = useState('');
  const [industryId, setIndustryId] = useState('');
  const [size, setSize] = useState<string>('');
  const [gstinOrCin, setGstinOrCin] = useState('');
  const [registrationNumber, setRegistrationNumber] = useState('');
  const [about, setAbout] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [country, setCountry] = useState('India');
  const [docLabel, setDocLabel] = useState('Company Registration Certificate');

  const activeCompanyId = auth?.activeCompanyId;

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const tax = await apiGet<{ industries: TaxonomyItemDto[] }>(
        '/public/taxonomy',
      );
      setIndustries(tax.industries || []);

      if (activeCompanyId) {
        const comp = await apiGet<EmployerCompanyDto>(
          `/companies/${activeCompanyId}`,
          { companyId: activeCompanyId },
        );
        setCompany(comp);
        setName(comp.name);
        setOfficialEmail(comp.officialEmail);
        setPhone(comp.phone || '');
        setWebsite(comp.website || '');
        setIndustryId(comp.industryId || '');
        setSize(comp.size || '');
        setGstinOrCin(comp.gstinOrCin || '');
        setRegistrationNumber(comp.registrationNumber || '');
        setAbout(comp.about || '');
        setCity(comp.address?.city || '');
        setState(comp.address?.state || '');
        setCountry(comp.address?.country || 'India');
      } else {
        setCompany(null);
      }
    } finally {
      setLoading(false);
    }
  }, [activeCompanyId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSaving(true);
      const payload = {
        name,
        officialEmail,
        phone: phone || undefined,
        website: website || undefined,
        industryId: industryId || undefined,
        size: (size as CompanySize) || undefined,
        gstinOrCin: gstinOrCin || undefined,
        registrationNumber: registrationNumber || undefined,
        about: about || undefined,
        address: { city, state, country },
      };

      if (!company) {
        await apiRequest<EmployerCompanyDto>('/companies', {
          method: 'POST',
          body: payload,
        });
        await refreshAuth();
        pushToast({
          variant: 'success',
          title: 'Company created',
          description:
            'Upload verification documents and submit for admin review.',
        });
      } else {
        const res = await apiRequest<EmployerCompanyDto>(
          `/companies/${company.id}`,
          {
            method: 'PATCH',
            companyId: company.id,
            body: payload,
          },
        );
        setCompany(res.data);
        pushToast({ variant: 'success', title: 'Company profile updated' });
      }
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Save failed',
        description:
          err instanceof ApiClientError ? err.message : 'Check form inputs.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAssetUpload = async (
    file: File,
    assetType: 'logo' | 'banner' | 'verification_doc',
  ) => {
    if (!company) return;
    try {
      setUploadingAsset(true);
      const presign = await apiRequest<{
        objectKey: string;
        uploadUrl: string;
      }>(`/companies/${company.id}/assets/presign`, {
        method: 'POST',
        companyId: company.id,
        body: {
          assetType,
          filename: file.name,
          mime: file.type,
          size: file.size,
        },
      });

      const putRes = await fetch(presign.data.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      if (!putRes.ok) throw new Error('Storage upload failed.');

      if (assetType === 'verification_doc') {
        await apiRequest(`/companies/${company.id}/verification-documents`, {
          method: 'POST',
          companyId: company.id,
          body: {
            label: docLabel || 'Verification Document',
            objectKey: presign.data.objectKey,
            filename: file.name,
            mime: file.type,
            size: file.size,
          },
        });
      } else {
        await apiRequest(`/companies/${company.id}/assets/attach`, {
          method: 'POST',
          companyId: company.id,
          body: { assetType, objectKey: presign.data.objectKey },
        });
      }

      pushToast({ variant: 'success', title: 'Document/asset attached' });
      await loadData();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Upload failed',
        description:
          err instanceof ApiClientError || err instanceof Error
            ? err.message
            : 'Check S3/MinIO storage.',
      });
    } finally {
      setUploadingAsset(false);
    }
  };

  const handleSubmitVerification = async () => {
    if (!company) return;
    try {
      const res = await apiRequest<EmployerCompanyDto>(
        `/companies/${company.id}/submit-verification`,
        {
          method: 'POST',
          companyId: company.id,
        },
      );
      setCompany(res.data);
      pushToast({
        variant: 'success',
        title: 'Verification submitted for admin review',
      });
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Submission failed',
        description:
          err instanceof ApiClientError ? err.message : 'Check requirements.',
      });
    }
  };

  if (loading) return <LoadingSkeleton rows={4} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={company ? 'Company Profile & Verification' : 'Create Your Company'}
        description="Maintain official company details, branding assets, and private legal verification documents."
        actions={
          company && <StatusBadge status={company.verificationStatus} />
        }
      />

      {company?.verificationNotes && (
        <Alert variant="warning" title="Admin Verification Note">
          {company.verificationNotes}
        </Alert>
      )}

      <form
        onSubmit={handleSave}
        className="space-y-5 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Company Name"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <TextField
            label="Official Email"
            type="email"
            required
            value={officialEmail}
            onChange={(e) => setOfficialEmail(e.target.value)}
          />
          <TextField
            label="Phone"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <TextField
            label="Website (HTTPS)"
            type="url"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            placeholder="https://company.example.com"
          />
          <SelectField
            label="Industry"
            value={industryId}
            onChange={(e) => setIndustryId(e.target.value)}
            placeholder="Select industry"
            options={industries.map((i) => ({ value: i.id, label: i.name }))}
          />
          <SelectField
            label="Company Size"
            value={size}
            onChange={(e) => setSize(e.target.value)}
            placeholder="Select size"
            options={Object.values(CompanySize).map((s) => ({
              value: s,
              label: s,
            }))}
          />
          <TextField
            label="GSTIN / CIN"
            value={gstinOrCin}
            onChange={(e) => setGstinOrCin(e.target.value)}
          />
          <TextField
            label="Registration Identifier"
            value={registrationNumber}
            onChange={(e) => setRegistrationNumber(e.target.value)}
          />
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

        <div className="space-y-1.5">
          <label className="block text-sm font-medium text-slate-800">
            About Company
          </label>
          <textarea
            rows={4}
            value={about}
            onChange={(e) => setAbout(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-brand-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
        >
          {saving
            ? 'Saving...'
            : company
              ? 'Save Company Profile'
              : 'Create Company'}
        </button>
      </form>

      {company && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">
              Branding Assets
            </h2>
            <FileUploader
              label="Company Logo"
              accept="image/png,image/jpeg,image/webp"
              hint="PNG, JPEG, or WebP up to 2 MB."
              uploading={uploadingAsset}
              onFileSelected={(f) => void handleAssetUpload(f, 'logo')}
            />
            <FileUploader
              label="Company Banner"
              accept="image/png,image/jpeg,image/webp"
              hint="PNG, JPEG, or WebP up to 2 MB."
              uploading={uploadingAsset}
              onFileSelected={(f) => void handleAssetUpload(f, 'banner')}
            />
          </div>

          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">
              Private Verification Documents
            </h2>
            <p className="text-xs text-slate-600">
              Verification files are stored privately and visible only to
              platform reviewers.
            </p>
            <TextField
              label="Document Label"
              value={docLabel}
              onChange={(e) => setDocLabel(e.target.value)}
            />
            <FileUploader
              label="Upload Verification Evidence"
              accept=".pdf,image/png,image/jpeg"
              hint="PDF, PNG, or JPEG up to 10 MB."
              uploading={uploadingAsset}
              onFileSelected={(f) =>
                void handleAssetUpload(f, 'verification_doc')
              }
            />

            {company.verificationDocuments.length > 0 && (
              <ul className="space-y-1.5 text-xs text-slate-700">
                {company.verificationDocuments.map((d) => (
                  <li
                    key={d.id}
                    className="rounded-lg border border-slate-200 px-3 py-2"
                  >
                    <strong>{d.label}</strong> — {d.filename}
                  </li>
                ))}
              </ul>
            )}

            <button
              type="button"
              onClick={() => void handleSubmitVerification()}
              className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              {company.verificationStatus === 'pending'
                ? 'Resubmit Verification'
                : 'Submit for Verification'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
