import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '@/components/providers/auth-provider';
import { ToastProvider } from '@/components/ui/toast';
import { ErrorBoundary } from '@/components/ui/error-boundary';

const brandName =
  process.env.NEXT_PUBLIC_APP_NAME || '[Brand Name Placeholder]';

export const metadata: Metadata = {
  title: {
    default: `${brandName} — Multi-Company Job Portal`,
    template: `%s | ${brandName}`,
  },
  description:
    'Search jobs across verified employers, manage your professional profile, and track applications in one multi-company recruitment marketplace.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body className="min-h-screen bg-surface-muted text-slate-900 antialiased selection:bg-brand-100 selection:text-brand-900">
        <ErrorBoundary>
          <ToastProvider>
            <AuthProvider>{children}</AuthProvider>
          </ToastProvider>
        </ErrorBoundary>
      </body>
    </html>
  );
}
