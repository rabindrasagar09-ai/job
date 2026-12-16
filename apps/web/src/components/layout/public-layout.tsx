'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Briefcase, Menu, X } from 'lucide-react';
import { PlatformRole } from '@job-portal/shared';
import { useAuth } from '@/components/providers/auth-provider';

export function PublicHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { auth, logout } = useAuth();

  const brandName =
    process.env.NEXT_PUBLIC_APP_NAME || '[Brand Name Placeholder]';

  const dashboardHref =
    auth?.user.platformRole === PlatformRole.PLATFORM_ADMIN
      ? '/admin/dashboard'
      : auth?.user.platformRole === PlatformRole.EMPLOYER
        ? '/employer/dashboard'
        : '/candidate/dashboard';

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-white">
            <Briefcase className="h-5 w-5" />
          </span>
          <span>{brandName}</span>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-6 text-sm font-medium text-slate-700 md:flex"
        >
          <Link href="/jobs" className="hover:text-brand-600">
            Find Jobs
          </Link>
          <Link href="/companies" className="hover:text-brand-600">
            Companies
          </Link>
          <Link href="/jobs#categories" className="hover:text-brand-600">
            Categories
          </Link>
          <Link href="/about" className="hover:text-brand-600">
            About
          </Link>
          <Link href="/contact" className="hover:text-brand-600">
            Contact
          </Link>
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          {auth ? (
            <>
              <Link
                href={dashboardHref}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
              >
                Dashboard
              </Link>
              <button
                type="button"
                onClick={() => void logout()}
                className="rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
              >
                Sign out
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Sign In
            </Link>
          )}
          <Link
            href={
              auth?.user.platformRole === PlatformRole.EMPLOYER
                ? '/employer/jobs/create'
                : '/register?role=employer&next=/employer/company'
            }
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-700"
          >
            Post a Job
          </Link>
        </div>

        <button
          type="button"
          aria-label="Toggle navigation menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}
          className="rounded-lg border border-slate-200 p-2 text-slate-700 md:hidden"
        >
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {menuOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <nav className="flex flex-col gap-3 text-sm font-medium text-slate-700">
            <Link href="/jobs" onClick={() => setMenuOpen(false)}>
              Find Jobs
            </Link>
            <Link href="/companies" onClick={() => setMenuOpen(false)}>
              Companies
            </Link>
            <Link href="/jobs#categories" onClick={() => setMenuOpen(false)}>
              Categories
            </Link>
            <Link href="/about" onClick={() => setMenuOpen(false)}>
              About
            </Link>
            <Link href="/contact" onClick={() => setMenuOpen(false)}>
              Contact
            </Link>
            <hr className="border-slate-200" />
            {auth ? (
              <>
                <Link href={dashboardHref} onClick={() => setMenuOpen(false)}>
                  Dashboard
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    void logout();
                    setMenuOpen(false);
                  }}
                  className="text-left text-slate-600"
                >
                  Sign out
                </button>
              </>
            ) : (
              <Link href="/login" onClick={() => setMenuOpen(false)}>
                Sign In
              </Link>
            )}
            <Link
              href={
                auth?.user.platformRole === PlatformRole.EMPLOYER
                  ? '/employer/jobs/create'
                  : '/register?role=employer&next=/employer/company'
              }
              onClick={() => setMenuOpen(false)}
              className="mt-1 rounded-lg bg-brand-600 px-4 py-2.5 text-center font-semibold text-white"
            >
              Post a Job
            </Link>
          </nav>
        </div>
      )}
    </header>
  );
}

export function Footer() {
  const brandName =
    process.env.NEXT_PUBLIC_APP_NAME || '[Brand Name Placeholder]';

  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-base font-bold text-slate-900">{brandName}</p>
            <p className="mt-2 text-sm text-slate-600">
              Multi-company recruitment marketplace connecting verified employers
              and candidates.
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Marketplace
            </p>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li>
                <Link href="/jobs" className="hover:text-brand-600">
                  Find Jobs
                </Link>
              </li>
              <li>
                <Link href="/companies" className="hover:text-brand-600">
                  Companies
                </Link>
              </li>
              <li>
                <Link href="/jobs#categories" className="hover:text-brand-600">
                  Categories
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Platform
            </p>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li>
                <Link href="/about" className="hover:text-brand-600">
                  About
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-brand-600">
                  Contact & Support
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-brand-600">
                  Help / Grievance
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Legal & Policies
            </p>
            <ul className="mt-3 space-y-2 text-sm text-slate-600">
              <li>
                <Link href="/privacy" className="hover:text-brand-600">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="hover:text-brand-600">
                  Terms of Use
                </Link>
              </li>
              <li>
                <Link href="/cookies" className="hover:text-brand-600">
                  Cookies Policy
                </Link>
              </li>
              <li>
                <Link
                  href="/terms?doc=employer_agreement"
                  className="hover:text-brand-600"
                >
                  Employer Agreement
                </Link>
              </li>
              <li>
                <Link
                  href="/terms?doc=candidate_agreement"
                  className="hover:text-brand-600"
                >
                  Candidate Agreement
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="mt-10 border-t border-slate-200 pt-6 text-xs text-slate-500">
          © {new Date().getFullYear()} {brandName}. All owner-configured legal
          pages are subject to counsel review before launch.
        </div>
      </div>
    </footer>
  );
}

export function Breadcrumbs({
  items,
}: {
  items: Array<{ label: string; href?: string }>;
}) {
  return (
    <nav aria-label="Breadcrumb" className="mb-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
      {items.map((item, idx) => (
        <React.Fragment key={item.label}>
          {idx > 0 && <span aria-hidden="true">/</span>}
          {item.href ? (
            <Link href={item.href} className="hover:text-brand-600">
              {item.label}
            </Link>
          ) : (
            <span className="font-medium text-slate-700">{item.label}</span>
          )}
        </React.Fragment>
      ))}
    </nav>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  breadcrumbs,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  breadcrumbs?: Array<{ label: string; href?: string }>;
}) {
  return (
    <div className="mb-6">
      {breadcrumbs && <Breadcrumbs items={breadcrumbs} />}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {title}
          </h1>
          {description && (
            <p className="mt-1 text-sm text-slate-600">{description}</p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  );
}
