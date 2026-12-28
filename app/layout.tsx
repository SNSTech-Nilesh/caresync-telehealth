import type { Metadata } from 'next';
import { Instrument_Sans } from 'next/font/google';
import PdfViewer from '@/components/pdf-viewer';
import './globals.css';

const instrument = Instrument_Sans({ subsets: ['latin', 'latin-ext'], variable: '--font-instrument' });

export const metadata: Metadata = {
  title: { default: 'CareSync Clinic', template: '%s | CareSync Clinic' },
  description: 'Book a clinic or video visit, follow your token, and keep your prescriptions in one place.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-scroll-behavior="smooth" className={instrument.variable}>
      <body>
        {children}
        <PdfViewer />
      </body>
    </html>
  );
}
