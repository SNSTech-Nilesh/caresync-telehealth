import Link from 'next/link';
import SiteHeader from '@/components/site-header';
import AuthDialog from '@/components/auth-dialog';

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-card focus:px-4 focus:py-2">
        Skip to content
      </a>
      <SiteHeader />
      <AuthDialog />
      <main id="main" className="flex-1">
        {children}
      </main>
      <footer className="bg-ink text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-10 text-[15px] text-white/75">
          <span className="font-medium text-white">CareSync Clinic</span>
          <nav className="flex flex-wrap gap-x-6 gap-y-2" aria-label="Footer">
            <Link href="/#book" className="hover:text-white">
              Book a visit
            </Link>
            <Link href="/#questions" className="hover:text-white">
              Questions
            </Link>
            <Link href="/doctor" className="hover:text-white">
              Doctor sign in
            </Link>
            <Link href="/reception" className="hover:text-white">
              Reception sign in
            </Link>
            <Link href="/chemist" className="hover:text-white">
              Chemist sign in
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
