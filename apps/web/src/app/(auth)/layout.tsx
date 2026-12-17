import React from 'react';
import { Footer, PublicHeader } from '@/components/layout/public-layout';

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <PublicHeader />
      <main className="bg-hero-grid flex flex-1 items-center justify-center px-4 py-14 sm:px-6">
        <div className="w-full max-w-md">{children}</div>
      </main>
      <Footer />
    </div>
  );
}
