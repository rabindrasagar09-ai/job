import React from 'react';
import { AccountSettingsView } from '@/components/shared/account-settings-view';

export default function EmployerSettingsPage() {
  return <AccountSettingsView includePrivacyControls={false} />;
}
