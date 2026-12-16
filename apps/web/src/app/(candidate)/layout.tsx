'use client';

import React from 'react';
import {
  Bell,
  Bookmark,
  Briefcase,
  FileText,
  GraduationCap,
  LayoutDashboard,
  MailCheck,
  Settings,
  Sparkles,
  User,
} from 'lucide-react';
import { PlatformRole } from '@job-portal/shared';
import { DashboardShell, NavItem } from '@/components/layout/dashboard-shell';

const CANDIDATE_NAV: NavItem[] = [
  {
    label: 'Dashboard',
    href: '/candidate/dashboard',
    icon: <LayoutDashboard className="h-4 w-4" />,
  },
  {
    label: 'Profile',
    href: '/candidate/profile',
    icon: <User className="h-4 w-4" />,
  },
  {
    label: 'Resumes',
    href: '/candidate/resume',
    icon: <FileText className="h-4 w-4" />,
  },
  {
    label: 'Education',
    href: '/candidate/education',
    icon: <GraduationCap className="h-4 w-4" />,
  },
  {
    label: 'Experience',
    href: '/candidate/experience',
    icon: <Briefcase className="h-4 w-4" />,
  },
  {
    label: 'Skills',
    href: '/candidate/skills',
    icon: <Sparkles className="h-4 w-4" />,
  },
  {
    label: 'Applications',
    href: '/candidate/applications',
    icon: <MailCheck className="h-4 w-4" />,
  },
  {
    label: 'Saved Jobs',
    href: '/candidate/saved-jobs',
    icon: <Bookmark className="h-4 w-4" />,
  },
  {
    label: 'Job Alerts',
    href: '/candidate/job-alerts',
    icon: <Bell className="h-4 w-4" />,
  },
  {
    label: 'Notifications',
    href: '/candidate/notifications',
    icon: <Bell className="h-4 w-4" />,
  },
  {
    label: 'Settings',
    href: '/candidate/settings',
    icon: <Settings className="h-4 w-4" />,
  },
];

export default function CandidateLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <DashboardShell
      surfaceTitle="Candidate Workspace"
      allowedRoles={[PlatformRole.CANDIDATE]}
      navItems={CANDIDATE_NAV}
    >
      {children}
    </DashboardShell>
  );
}
