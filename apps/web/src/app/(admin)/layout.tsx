'use client';

import React from 'react';
import {
  Briefcase,
  Building2,
  CreditCard,
  FileText,
  Flag,
  FolderTree,
  LayoutDashboard,
  Receipt,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { PlatformRole } from '@job-portal/shared';
import { DashboardShell, NavItem } from '@/components/layout/dashboard-shell';

const ADMIN_NAV: NavItem[] = [
  {
    label: 'Dashboard',
    href: '/admin/dashboard',
    icon: <LayoutDashboard className="h-4 w-4" />,
  },
  {
    label: 'Users',
    href: '/admin/users',
    icon: <Users className="h-4 w-4" />,
  },
  {
    label: 'Company Verification',
    href: '/admin/companies',
    icon: <Building2 className="h-4 w-4" />,
  },
  {
    label: 'Job Moderation',
    href: '/admin/jobs',
    icon: <Briefcase className="h-4 w-4" />,
  },
  {
    label: 'Categories',
    href: '/admin/categories',
    icon: <FolderTree className="h-4 w-4" />,
  },
  {
    label: 'Industries',
    href: '/admin/industries',
    icon: <FileText className="h-4 w-4" />,
  },
  {
    label: 'Skills',
    href: '/admin/skills',
    icon: <Sparkles className="h-4 w-4" />,
  },
  {
    label: 'Plans & Coupons',
    href: '/admin/plans',
    icon: <CreditCard className="h-4 w-4" />,
  },
  {
    label: 'Payments',
    href: '/admin/payments',
    icon: <Receipt className="h-4 w-4" />,
  },
  {
    label: 'Reports & Trust',
    href: '/admin/reports',
    icon: <Flag className="h-4 w-4" />,
  },
  {
    label: 'Settings & Legal',
    href: '/admin/settings',
    icon: <Settings className="h-4 w-4" />,
  },
  {
    label: 'Audit Logs',
    href: '/admin/audit-logs',
    icon: <ShieldCheck className="h-4 w-4" />,
  },
];

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <DashboardShell
      surfaceTitle="Platform Admin Console"
      allowedRoles={[PlatformRole.PLATFORM_ADMIN]}
      navItems={ADMIN_NAV}
    >
      {children}
    </DashboardShell>
  );
}
