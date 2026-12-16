'use client';

import React from 'react';
import {
  Bell,
  Briefcase,
  Building2,
  Calendar,
  CreditCard,
  LayoutDashboard,
  PlusCircle,
  Receipt,
  Settings,
  Users,
} from 'lucide-react';
import { PlatformRole } from '@job-portal/shared';
import { DashboardShell, NavItem } from '@/components/layout/dashboard-shell';

const EMPLOYER_NAV: NavItem[] = [
  {
    label: 'Dashboard',
    href: '/employer/dashboard',
    icon: <LayoutDashboard className="h-4 w-4" />,
  },
  {
    label: 'Company Profile',
    href: '/employer/company',
    icon: <Building2 className="h-4 w-4" />,
  },
  {
    label: 'Team Members',
    href: '/employer/members',
    icon: <Users className="h-4 w-4" />,
  },
  {
    label: 'Jobs',
    href: '/employer/jobs',
    icon: <Briefcase className="h-4 w-4" />,
  },
  {
    label: 'Post a Job',
    href: '/employer/jobs/create',
    icon: <PlusCircle className="h-4 w-4" />,
  },
  {
    label: 'Interviews',
    href: '/employer/interviews',
    icon: <Calendar className="h-4 w-4" />,
  },
  {
    label: 'Subscription',
    href: '/employer/subscription',
    icon: <CreditCard className="h-4 w-4" />,
  },
  {
    label: 'Payments',
    href: '/employer/payments',
    icon: <Receipt className="h-4 w-4" />,
  },
  {
    label: 'Notifications',
    href: '/employer/notifications',
    icon: <Bell className="h-4 w-4" />,
  },
  {
    label: 'Settings',
    href: '/employer/settings',
    icon: <Settings className="h-4 w-4" />,
  },
];

export default function EmployerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <DashboardShell
      surfaceTitle="Employer Workspace"
      allowedRoles={[PlatformRole.EMPLOYER]}
      navItems={EMPLOYER_NAV}
      showCompanySwitcher
    >
      {children}
    </DashboardShell>
  );
}
