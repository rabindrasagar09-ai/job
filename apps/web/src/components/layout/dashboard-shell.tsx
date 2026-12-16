'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Briefcase, Building2, LogOut, Menu, X } from 'lucide-react';
import { PlatformRole } from '@job-portal/shared';
import { useAuth } from '@/components/providers/auth-provider';
import { Alert } from '@/components/ui/alert';
import { LoadingSkeleton } from '@/components/ui/feedback';
import { cn } from '@/lib/format';

export interface NavItem {
  label: string;
  href: string;
  icon?: React.ReactNode;
}

export function Sidebar({
  title,
  items,
  onNavigate,
}: {
  title: string;
  items: NavItem[];
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  return (
    <aside className="flex h-full flex-col">
      <div className="px-4 py-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          {title}
        </p>
      </div>
      <nav aria-label={title} className="flex-1 space-y-1 px-3 pb-6">
        {items.map((item) => {
          const active =
            pathname === item.href ||
            (item.href !== '/' && pathname.startsWith(`${item.href}/`));
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                active
                  ? 'bg-brand-50 text-brand-700'
                  : 'text-slate-700 hover:bg-slate-100',
              )}
            >
              {item.icon}
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}

export function DashboardShell({
  surfaceTitle,
  allowedRoles,
  navItems,
  showCompanySwitcher = false,
  children,
}: {
  surfaceTitle: string;
  allowedRoles: PlatformRole[];
  navItems: NavItem[];
  showCompanySwitcher?: boolean;
  children: React.ReactNode;
}) {
  const { auth, loading, switchCompany, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl p-8">
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  if (!auth) {
    return (
      <div className="mx-auto max-w-lg p-8">
        <Alert variant="warning" title="Sign in required">
          <p>Please sign in to access this workspace.</p>
          <Link
            href={`/login?next=${encodeURIComponent(pathname)}`}
            className="mt-3 inline-block rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
          >
            Go to Sign In
          </Link>
        </Alert>
      </div>
    );
  }

  if (!allowedRoles.includes(auth.user.platformRole)) {
    return (
      <div className="mx-auto max-w-lg p-8">
        <Alert variant="error" title="Permission denied">
          <p>
            Your account role ({auth.user.platformRole}) does not have access to
            this workspace.
          </p>
          <Link
            href="/"
            className="mt-3 inline-block rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800"
          >
            Return home
          </Link>
        </Alert>
      </div>
    );
  }

  const activeMembership = auth.memberships.find(
    (m) => m.companyId === auth.activeCompanyId,
  );

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Open workspace sidebar"
              onClick={() => setMobileOpen((v) => !v)}
              className="rounded-lg border border-slate-200 p-1.5 text-slate-700 lg:hidden"
            >
              {mobileOpen ? (
                <X className="h-5 w-5" />
              ) : (
                <Menu className="h-5 w-5" />
              )}
            </button>
            <Link
              href="/"
              className="flex items-center gap-2 text-base font-bold text-slate-900"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
                <Briefcase className="h-4 w-4" />
              </span>
              <span className="hidden sm:inline">{surfaceTitle}</span>
            </Link>
          </div>

          <div className="flex items-center gap-3">
            {showCompanySwitcher && auth.memberships.length > 0 && (
              <div className="flex items-center gap-2">
                <Building2 className="hidden h-4 w-4 text-slate-500 sm:block" />
                <select
                  aria-label="Switch active company"
                  value={auth.activeCompanyId || ''}
                  onChange={(e) => void switchCompany(e.target.value)}
                  className="max-w-[200px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
                >
                  {auth.memberships.map((m) => (
                    <option key={m.companyId} value={m.companyId}>
                      {m.companyName} ({m.role})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <span className="hidden text-xs text-slate-600 md:inline">
              {auth.user.name}
            </span>

            <button
              type="button"
              onClick={async () => {
                await logout();
                router.push('/login');
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <div className="flex flex-1">
        <div className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block">
          <Sidebar title={surfaceTitle} items={navItems} />
        </div>

        {mobileOpen && (
          <div className="fixed inset-0 z-40 flex lg:hidden">
            <div className="w-64 bg-white shadow-xl">
              <Sidebar
                title={surfaceTitle}
                items={navItems}
                onNavigate={() => setMobileOpen(false)}
              />
            </div>
            <button
              type="button"
              aria-label="Close sidebar"
              onClick={() => setMobileOpen(false)}
              className="flex-1 bg-slate-900/40"
            />
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          {!auth.user.emailVerified && (
            <Alert
              variant="warning"
              title="Email verification pending"
              className="mb-6"
            >
              Verify your email address to unlock gated actions. Check your
              inbox for the verification link.
            </Alert>
          )}
          {showCompanySwitcher &&
            auth.memberships.length > 0 &&
            activeMembership &&
            activeMembership.verificationStatus !== 'approved' && (
              <Alert
                variant="info"
                title={`Company verification: ${activeMembership.verificationStatus.replace(/_/g, ' ')}`}
                className="mb-6"
              >
                Complete your company verification profile under{' '}
                <Link href="/employer/company" className="font-semibold underline">
                  Company Profile
                </Link>
                .
              </Alert>
            )}
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
