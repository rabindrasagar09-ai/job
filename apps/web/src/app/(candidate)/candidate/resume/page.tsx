'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Download, Star, Trash2 } from 'lucide-react';
import { ALLOWED_RESUME_MIMES, FIELD_LIMITS, ResumeDto } from '@job-portal/shared';
import { apiGet, apiRequest, ApiClientError } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { useToast } from '@/components/ui/toast';
import { PageHeader } from '@/components/layout/public-layout';
import { FileUploader } from '@/components/ui/forms';
import { StatusBadge } from '@/components/ui/status-badge';
import { EmptyState, LoadingSkeleton } from '@/components/ui/feedback';
import { Alert } from '@/components/ui/alert';

export default function CandidateResumePage() {
  const { pushToast } = useToast();
  const [resumes, setResumes] = useState<ResumeDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const loadResumes = useCallback(async () => {
    try {
      setLoading(true);
      const list = await apiGet<ResumeDto[]>('/candidate/resumes');
      setResumes(list);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadResumes();
  }, [loadResumes]);

  const handleUpload = async (file: File) => {
    if (!(ALLOWED_RESUME_MIMES as readonly string[]).includes(file.type)) {
      pushToast({
        variant: 'error',
        title: 'Unsupported file type',
        description: 'Please upload a PDF, DOC, or DOCX file.',
      });
      return;
    }
    if (file.size > FIELD_LIMITS.RESUME_MAX_SIZE_BYTES) {
      pushToast({
        variant: 'error',
        title: 'File too large',
        description: 'Maximum allowed size is 5 MB.',
      });
      return;
    }

    try {
      setUploading(true);
      const presign = await apiRequest<{
        objectKey: string;
        uploadUrl: string;
      }>('/resumes/presign', {
        method: 'POST',
        body: { filename: file.name, mime: file.type, size: file.size },
      });

      const putRes = await fetch(presign.data.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type },
        body: file,
      });
      if (!putRes.ok) {
        throw new Error('Failed to upload file to private storage.');
      }

      await apiRequest('/resumes/complete', {
        method: 'POST',
        body: {
          objectKey: presign.data.objectKey,
          filename: file.name,
          mime: file.type,
          size: file.size,
        },
      });

      pushToast({
        variant: 'success',
        title: 'Resume uploaded to quarantine',
        description: 'Security scan queued. Clean resumes become selectable.',
      });
      await loadResumes();
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Upload failed',
        description:
          err instanceof ApiClientError || err instanceof Error
            ? err.message
            : 'Check S3/MinIO storage configuration.',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleSetDefault = async (id: string) => {
    await apiRequest(`/candidate/resumes/${id}/default`, { method: 'PATCH' });
    await loadResumes();
    pushToast({ variant: 'success', title: 'Default resume updated' });
  };

  const handleDownload = async (id: string) => {
    try {
      const res = await apiGet<{ downloadUrl: string }>(
        `/candidate/resumes/${id}/download`,
      );
      window.open(res.downloadUrl, '_blank', 'noopener,noreferrer');
    } catch (err) {
      pushToast({
        variant: 'error',
        title: 'Download unavailable',
        description:
          err instanceof ApiClientError ? err.message : 'Please try again.',
      });
    }
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/candidate/resumes/${id}`, { method: 'DELETE' });
    await loadResumes();
    pushToast({ variant: 'success', title: 'Resume removed' });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Private Resume Library"
        description="Upload multiple resume versions, choose one default, and track security scan status."
      />

      <Alert variant="info">
        Resumes are stored in private object storage and quarantined until
        scanned clean. Employers only receive a short-lived signed download link
        after you apply.
      </Alert>

      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
        <FileUploader
          label="Upload New Resume"
          accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          hint="PDF, DOC, or DOCX up to 5 MB."
          uploading={uploading}
          onFileSelected={handleUpload}
        />
      </div>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : resumes.length === 0 ? (
        <EmptyState
          title="No resumes uploaded yet"
          description="Upload at least one clean resume before applying to vacancies."
        />
      ) : (
        <div className="space-y-3">
          {resumes.map((r) => (
            <div
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold text-slate-900">{r.filename}</p>
                  <StatusBadge status={r.scanStatus} />
                  {r.isDefault && (
                    <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700">
                      Default
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  {(r.size / 1024).toFixed(1)} KB • Uploaded{' '}
                  {formatDateTime(r.createdAt)}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!r.isDefault && (
                  <button
                    type="button"
                    onClick={() => void handleSetDefault(r.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Star className="h-3.5 w-3.5" />
                    Set Default
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void handleDownload(r.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </button>
                <button
                  type="button"
                  onClick={() => void handleDelete(r.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
