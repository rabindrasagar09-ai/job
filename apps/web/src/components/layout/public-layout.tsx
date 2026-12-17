'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Briefcase, ChevronRight, Menu, X } from 'lucide-react';
import { PlatformRole } from '@job-portal/shared';
import { useAuth } from '@/components/providers/auth-provider';
import { cn } from '@/lib/format';

export function PublicHeader() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { auth, logout } = useAuth();
  const pathname = usePathname();

  const brandName =
    process.env.NEXT_PUBLIC_APP_NAME || '[Brand Name Placeholder]';

  const dashboardHref =
    auth?.user.platformRole === PlatformRole.PLATFORM_ADMIN
      ? '/admin/dashboard'
      : auth?.user.platformRole === PlatformRole.EMPLOYER
        ? '/employer/dashboard'
        : '/candidate/dashboard';

  const navLinks = [
    { href: '/jobs', label: 'Find Jobs' },
    { href: '/companies', label: 'Companies' },
    { href: '/jobs#categories', label: 'Categories' },
    { href: '/about', label: 'About' },
    { href: '/contact', label: 'Contact' },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="group flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-sm transition group-hover:scale-105">
            <Briefcase className="h-4 w-4" />
          </span>
          <span>{brandName}</span>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 text-sm font-medium text-slate-600 md:flex"
        >
          {navLinks.map((link) => {
            const isActive =
              link.href !== '/jobs#categories' &&
              (pathname === link.href || pathname.startsWith(`${link.href}/`));
            return (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  'rounded-lg px-3 py-1.5 transition-colors',
                  isActive
                    ? 'bg-brand-50 font-semibold text-brand-700'
                    : 'hover:bg-slate-100/80 hover:text-slate-900',
                )}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          {auth ? (
            <>
              <Link
                href={dashboardHref}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 shadow-sm transition hover:border-slate-300 hover:bg-slate-50"
              >
                Dashboard
              </Link>
              <button
                type="button"
                onClick={() => void logout()}
                className="rounded-xl px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
              >
                Sign out
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="rounded-xl px-3.5 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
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
            className="inline-flex items-center gap-1 rounded-xl bg-gradient-to-r from-brand-600 to-brand-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:from-brand-700 hover:to-brand-800"
          >
            Post a Job
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>

        <button
          type="button"
          aria-label="Toggle navigation menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((v) => !v)}
          className="rounded-xl border border-slate-200 p-2 text-slate-700 transition hover:bg-slate-50 md:hidden"
        >
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {menuOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 shadow-lg md:hidden">
          <nav className="flex flex-col gap-1.5 text-sm font-medium text-slate-700">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
                className="rounded-lg px-3 py-2 hover:bg-slate-50"
              >
                {link.label}
              </Link>
            ))}
            <hr className="my-2 border-slate-200" />
            {auth ? (
              <>
                <Link
                  href={dashboardHref}
                  onClick={() => setMenuOpen(false)}
                  className="rounded-lg px-3 py-2 font-semibold text-slate-900 hover:bg-slate-50"
                >
                  Dashboard
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    void logout();
                    setMenuOpen(false);
                  }}
                  className="rounded-lg px-3 py-2 text-left text-slate-600 hover:bg-slate-50"
                >
                  Sign out
                </button>
              </>
            ) : (
              <Link
                href="/login"
                onClick={() => setMenuOpen(false)}
                className="rounded-lg px-3 py-2 font-semibold text-slate-900 hover:bg-slate-50"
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
              onClick={() => setMenuOpen(false)}
              className="mt-2 rounded-xl bg-brand-600 px-4 py-2.5 text-center font-semibold text-white"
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
    <footer className="border-t border-slate-800 bg-slate-950 text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
                <Briefcase className="h-4 w-4" />
              </span>
              <p className="text-base font-bold text-white">{brandName}</p>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-400">
              Multi-company recruitment marketplace connecting verified employers
              and candidates with tenant-isolated workspaces.
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Marketplace
            </p>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-300">
              <li>
                <Link href="/jobs" className="transition hover:text-white">
                  Find Jobs
                </Link>
              </li>
              <li>
                <Link href="/companies" className="transition hover:text-white">
                  Companies
                </Link>
              </li>
              <li>
                <Link href="/jobs#categories" className="transition hover:text-white">
                  Categories
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Platform
            </p>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-300">
              <li>
                <Link href="/about" className="transition hover:text-white">
                  About
                </Link>
              </li>
              <li>
                <Link href="/contact" className="transition hover:text-white">
                  Contact & Support
                </Link>
              </li>
              <li>
                <Link href="/contact" className="transition hover:text-white">
                  Help / Grievance
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Legal & Policies
            </p>
            <ul className="mt-3 space-y-2.5 text-sm text-slate-300">
              <li>
                <Link href="/privacy" className="transition hover:text-white">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/terms" className="transition hover:text-white">
                  Terms of Use
                </Link>
              </li>
              <li>
                <Link href="/cookies" className="transition hover:text-white">
                  Cookies Policy
                </Link>
              </li>
              <li>
                <Link
                  href="/terms?doc=employer_agreement"
                  className="transition hover:text-white"
                >
                  Employer Agreement
                </Link>
              </li>
              <li>
                <Link
                  href="/terms?doc=candidate_agreement"
                  className="transition hover:text-white"
                >
                  Candidate Agreement
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-slate-800/80 pt-6 text-xs text-slate-500">
          <span>
            © {new Date().getFullYear()} {brandName}. All owner-configured
            legal pages are subject to counsel review before launch.
          </span>
          <span className="rounded-full border border-slate-800 bg-slate-900 px-3 py-1 text-slate-400">
            Verified Employers • Encrypted Storage
          </span>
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
    <div className="mb-6 border-b border-slate-200/80 pb-5">
      {breadcrumbs && <Breadcrumbs items={breadcrumbs} />}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {title}
          </h1>
          {description && (
            <p className="mt-1.5 text-sm text-slate-600">{description}</p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
      </div>
    </div>
  );
}
