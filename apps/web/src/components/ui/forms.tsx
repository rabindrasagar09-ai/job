'use client';

import React, { useId, useRef, useState } from 'react';
import { cn } from '@/lib/format';

export function TextField({
  label,
  required,
  error,
  hint,
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  required?: boolean;
  error?: string;
  hint?: string;
}) {
  const id = useId();
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="block text-sm font-medium text-slate-800">
        {label}
        {required ? (
          <span className="ml-1 text-red-600" aria-hidden="true">
            *
          </span>
        ) : (
          <span className="ml-1.5 text-xs font-normal text-slate-400">
            (Optional)
          </span>
        )}
      </label>
      <input
        id={id}
        required={required}
        aria-invalid={Boolean(error)}
        className={cn(
          'w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm transition placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15',
          error ? 'border-red-400 focus:border-red-500 focus:ring-red-500/15' : 'border-slate-300',
        )}
        {...props}
      />
      {hint && !error && <p className="text-xs text-slate-500">{hint}</p>}
      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}

export function SelectField({
  label,
  required,
  error,
  options,
  placeholder,
  className,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement> & {
  label: string;
  required?: boolean;
  error?: string;
  placeholder?: string;
  options: Array<{ value: string; label: string }>;
}) {
  const id = useId();
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="block text-sm font-medium text-slate-800">
        {label}
        {required ? (
          <span className="ml-1 text-red-600" aria-hidden="true">
            *
          </span>
        ) : (
          <span className="ml-1.5 text-xs font-normal text-slate-400">
            (Optional)
          </span>
        )}
      </label>
      <select
        id={id}
        required={required}
        aria-invalid={Boolean(error)}
        className={cn(
          'w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/15',
          error ? 'border-red-400 focus:border-red-500 focus:ring-red-500/15' : 'border-slate-300',
        )}
        {...props}
      >
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}

export function MultiSelect({
  label,
  options,
  selected,
  onChange,
  placeholder = 'Type or select...',
  required,
}: {
  label: string;
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  required?: boolean;
}) {
  const [customInput, setCustomInput] = React.useState('');

  const addItem = (val: string) => {
    const trimmed = val.trim();
    if (!trimmed) return;
    if (!selected.includes(trimmed)) {
      onChange([...selected, trimmed]);
    }
    setCustomInput('');
  };

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-slate-800">
        {label}
        {required ? (
          <span className="ml-1 text-red-600">*</span>
        ) : (
          <span className="ml-1.5 text-xs font-normal text-slate-400">
            (Optional)
          </span>
        )}
      </label>
      <div className="flex flex-wrap gap-1.5">
        {selected.map((item) => (
          <span
            key={item}
            className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-1 text-xs font-medium text-brand-700"
          >
            {item}
            <button
              type="button"
              aria-label={`Remove ${item}`}
              onClick={() => onChange(selected.filter((x) => x !== item))}
              className="rounded-full px-1 hover:bg-brand-100"
            >
              ×
            </button>
          </span>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          type="text"
          value={customInput}
          onChange={(e) => setCustomInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addItem(customInput);
            }
          }}
          placeholder={placeholder}
          className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
        />
        <button
          type="button"
          onClick={() => addItem(customInput)}
          className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
        >
          Add
        </button>
      </div>
      {options.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {options
            .filter((o) => !selected.includes(o))
            .slice(0, 12)
            .map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => addItem(opt)}
                className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs text-slate-600 hover:border-brand-400 hover:text-brand-700"
              >
                + {opt}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

function sanitizePreviewHtml(rawHtml: string): string {
  if (!rawHtml.trim()) return '';
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return rawHtml
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(rawHtml, 'text/html');
  const allowedTags = new Set([
    'P',
    'BR',
    'STRONG',
    'B',
    'EM',
    'I',
    'U',
    'H2',
    'H3',
    'H4',
    'UL',
    'OL',
    'LI',
    'A',
  ]);
  const cleanNode = (node: Element) => {
    for (const child of Array.from(node.children)) {
      if (!allowedTags.has(child.tagName)) {
        child.replaceWith(doc.createTextNode(child.textContent ?? ''));
        continue;
      }
      for (const attr of Array.from(child.attributes)) {
        const attrName = attr.name.toLowerCase();
        if (
          child.tagName === 'A' &&
          attrName === 'href' &&
          /^https?:\/\//i.test(attr.value)
        ) {
          continue;
        }
        child.removeAttribute(attr.name);
      }
      if (child.tagName === 'A') {
        child.setAttribute('rel', 'noopener noreferrer');
        child.setAttribute('target', '_blank');
      }
      cleanNode(child);
    }
  };
  cleanNode(doc.body);
  return doc.body.innerHTML;
}

export function RichTextEditor({
  label,
  value,
  onChange,
  required,
  error,
  placeholder,
  rows = 6,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  required?: boolean;
  error?: string;
  placeholder?: string;
  rows?: number;
}) {
  const id = useId();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [previewMode, setPreviewMode] = useState(false);

  const applyMarkup = (prefix: string, suffix: string, fallbackText: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${prefix}${fallbackText}${suffix}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || fallbackText;
    const next = `${value.slice(0, start)}${prefix}${selected}${suffix}${value.slice(end)}`;
    onChange(next);
    setTimeout(() => {
      el.focus();
      const cursorEnd = start + prefix.length + selected.length;
      el.setSelectionRange(start + prefix.length, cursorEnd);
    }, 0);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="block text-sm font-medium text-slate-800">
          {label}
          {required ? (
            <span className="ml-1 text-red-600">*</span>
          ) : (
            <span className="ml-1.5 text-xs font-normal text-slate-400">
              (Optional)
            </span>
          )}
        </label>
        <div className="flex flex-wrap items-center gap-1">
          {!previewMode && (
            <>
              <button
                type="button"
                onClick={() => applyMarkup('<strong>', '</strong>', 'bold text')}
                className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
                title="Bold"
              >
                B
              </button>
              <button
                type="button"
                onClick={() => applyMarkup('<em>', '</em>', 'italic text')}
                className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs italic text-slate-700 hover:bg-slate-100"
                title="Italic"
              >
                I
              </button>
              <button
                type="button"
                onClick={() => applyMarkup('<h3>', '</h3>\n', 'Section Heading')}
                className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                title="Heading"
              >
                H3
              </button>
              <button
                type="button"
                onClick={() => applyMarkup('<ul>\n  <li>', '</li>\n</ul>', 'List item')}
                className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-700 hover:bg-slate-100"
                title="Bullet List"
              >
                • List
              </button>
              <button
                type="button"
                onClick={() => applyMarkup('<ol>\n  <li>', '</li>\n</ol>', 'Step 1')}
                className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-700 hover:bg-slate-100"
                title="Numbered List"
              >
                1. List
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setPreviewMode((prev) => !prev)}
            className="ml-1 rounded border border-brand-200 bg-brand-50 px-2.5 py-0.5 text-xs font-semibold text-brand-700 hover:bg-brand-100"
          >
            {previewMode ? 'Edit' : 'Preview'}
          </button>
        </div>
      </div>
      {previewMode ? (
        <div
          className="prose prose-sm min-h-[140px] max-w-none rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-800"
          dangerouslySetInnerHTML={{
            __html:
              sanitizePreviewHtml(value) ||
              '<p class="text-slate-400">Nothing to preview yet.</p>',
          }}
        />
      ) : (
        <textarea
          ref={textareaRef}
          id={id}
          rows={rows}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={cn(
            'w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400',
            error ? 'border-red-400' : 'border-slate-300',
          )}
        />
      )}
      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}

export function DatePicker({
  label,
  value,
  onChange,
  required,
  error,
  includeTime = false,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  required?: boolean;
  error?: string;
  includeTime?: boolean;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-slate-800">
        {label}
        {required ? (
          <span className="ml-1 text-red-600">*</span>
        ) : (
          <span className="ml-1.5 text-xs font-normal text-slate-400">
            (Optional)
          </span>
        )}
      </label>
      <input
        id={id}
        type={includeTime ? 'datetime-local' : 'date'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          'w-full rounded-lg border bg-white px-3.5 py-2 text-sm text-slate-900',
          error ? 'border-red-400' : 'border-slate-300',
        )}
      />
      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
}

export function SalaryRange({
  minMajor,
  maxMajor,
  currency,
  payPeriod,
  isHidden,
  onChange,
}: {
  minMajor: string;
  maxMajor: string;
  currency: string;
  payPeriod: string;
  isHidden: boolean;
  onChange: (next: {
    minMajor: string;
    maxMajor: string;
    currency: string;
    payPeriod: string;
    isHidden: boolean;
  }) => void;
}) {
  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium text-slate-800">
          Compensation range
        </span>
        <label className="inline-flex items-center gap-2 text-sm text-slate-700">
          <input
            type="checkbox"
            checked={isHidden}
            onChange={(e) =>
              onChange({
                minMajor,
                maxMajor,
                currency,
                payPeriod,
                isHidden: e.target.checked,
              })
            }
            className="h-4 w-4 rounded border-slate-300"
          />
          Hide salary on public listing
        </label>
      </div>
      <div className="grid gap-3 sm:grid-cols-4">
        <TextField
          label="Min"
          type="number"
          min={0}
          value={minMajor}
          onChange={(e) =>
            onChange({
              minMajor: e.target.value,
              maxMajor,
              currency,
              payPeriod,
              isHidden,
            })
          }
          placeholder="e.g. 600000"
        />
        <TextField
          label="Max"
          type="number"
          min={0}
          value={maxMajor}
          onChange={(e) =>
            onChange({
              minMajor,
              maxMajor: e.target.value,
              currency,
              payPeriod,
              isHidden,
            })
          }
          placeholder="e.g. 1200000"
        />
        <SelectField
          label="Currency"
          value={currency}
          onChange={(e) =>
            onChange({
              minMajor,
              maxMajor,
              currency: e.target.value,
              payPeriod,
              isHidden,
            })
          }
          options={[
            { value: 'INR', label: 'INR (₹)' },
            { value: 'USD', label: 'USD ($)' },
            { value: 'EUR', label: 'EUR (€)' },
            { value: 'GBP', label: 'GBP (£)' },
          ]}
        />
        <SelectField
          label="Pay period"
          value={payPeriod}
          onChange={(e) =>
            onChange({
              minMajor,
              maxMajor,
              currency,
              payPeriod: e.target.value,
              isHidden,
            })
          }
          options={[
            { value: 'yearly', label: 'Yearly' },
            { value: 'monthly', label: 'Monthly' },
            { value: 'weekly', label: 'Weekly' },
            { value: 'hourly', label: 'Hourly' },
          ]}
        />
      </div>
    </div>
  );
}

export function FileUploader({
  label,
  accept,
  hint,
  uploading = false,
  onFileSelected,
}: {
  label: string;
  accept: string;
  hint?: string;
  uploading?: boolean;
  onFileSelected: (file: File) => void;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-slate-800">
        {label}
      </label>
      <div className="flex flex-col items-start gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-medium text-slate-700">
            {uploading ? 'Uploading securely...' : 'Select a file to upload'}
          </p>
          {hint && <p className="text-xs text-slate-500">{hint}</p>}
        </div>
        <input
          id={id}
          type="file"
          accept={accept}
          disabled={uploading}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onFileSelected(file);
            e.target.value = '';
          }}
          className="text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-600 file:px-3.5 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-brand-700"
        />
      </div>
    </div>
  );
}
