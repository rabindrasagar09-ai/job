import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { PayPeriod } from '@job-portal/shared';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

export function formatExperienceRange(
  minMonths: number,
  maxMonths: number,
): string {
  const fmt = (m: number) => {
    if (m === 0) return '0 yrs';
    const yrs = Math.floor(m / 12);
    const rem = m % 12;
    if (yrs > 0 && rem > 0) return `${yrs}y ${rem}m`;
    if (yrs > 0) return `${yrs} yr${yrs > 1 ? 's' : ''}`;
    return `${rem} mo`;
  };
  if (minMonths === maxMonths) return fmt(minMonths);
  return `${fmt(minMonths)} – ${fmt(maxMonths)}`;
}

export function formatMinorMoney(
  amountMinor: number,
  currency = 'INR',
): string {
  const major = amountMinor / 100;
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      maximumFractionDigits: major % 1 === 0 ? 0 : 2,
    }).format(major);
  } catch {
    return `${currency} ${major.toFixed(0)}`;
  }
}

export function formatSalaryRange(
  salary: {
    minMinor: number;
    maxMinor: number;
    currency: string;
    payPeriod: PayPeriod;
  } | null | undefined,
): string | null {
  if (!salary) return null;
  const minStr = formatMinorMoney(salary.minMinor, salary.currency);
  const maxStr = formatMinorMoney(salary.maxMinor, salary.currency);
  const periodLabel =
    salary.payPeriod === PayPeriod.YEARLY
      ? '/yr'
      : salary.payPeriod === PayPeriod.MONTHLY
        ? '/mo'
        : salary.payPeriod === PayPeriod.WEEKLY
          ? '/wk'
          : '/hr';
  return `${minStr} – ${maxStr} ${periodLabel}`;
}

export function formatDateTime(
  iso: string | null | undefined,
  timeZone?: string,
): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
    ...(timeZone ? { timeZone } : {}),
  }).format(d);
}

export function formatDateOnly(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(d);
}
