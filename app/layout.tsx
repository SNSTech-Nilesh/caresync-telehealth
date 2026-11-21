import type { Metadata } from 'next';
import Link from 'next/link';
import AppHeader from '@/components/app-header';
import AuthModal from '@/components/auth-modal';
import './globals.css';

export const metadata: Metadata = {
  title: 'CareSync | Telehealth & Clinic Patient Portal',
  description:
    'Instant doctor appointment booking and multilingual AI clinical receptionist for Dr. Priya Sharma Clinic.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Roboto+Condensed:ital,wght@0,400;0,500;0,600;0,700;0,800;0,900;1,400;1,700&family=Outfit:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen flex flex-col text-[#0f172a] antialiased selection:bg-blue-500 selection:text-white">
        {/* Skip to Main Content Link for Accessibility */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:px-4 focus:py-2 focus:bg-[#0f172a] focus:text-white focus:rounded-md focus:text-sm font-semibold"
        >
          Skip to main content
        </a>

        {/* Global Dynamic Application Header */}
        <AppHeader />

        {/* Global Organic Living Glass Auth Modal (In-place Toggle for Sign In / Create Account) */}
        <AuthModal />

        {/* Main Content Area */}
        <main id="main-content" className="flex-1">
          {children}
        </main>

        {/* Footer - Organic Living Glass Frosted Finish */}
        <footer className="bg-white/50 backdrop-blur-xl border-t border-white/80 py-10 text-xs text-slate-600">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <span className="font-black text-[#0f172a] tracking-tight">CareSync</span>
              <span>•</span>
              <span>Patient Telehealth & Clinic Portal</span>
            </div>
            <div className="flex items-center gap-4 text-[11px] font-medium text-slate-600">
              <Link href="/login?role=patient" className="hover:text-[#0f172a] transition-colors">
                Patient Access
              </Link>
              <span>•</span>
              <Link href="/login?role=doctor" className="hover:text-[#0f172a] transition-colors">
                Doctor Console
              </Link>
              <span>•</span>
              <span>Indiranagar Clinic, Bengaluru</span>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
