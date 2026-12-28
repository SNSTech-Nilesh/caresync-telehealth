'use client';

import { Bricolage_Grotesque } from 'next/font/google';
import { useAuth } from '@/lib/hooks/use-auth';

const display = Bricolage_Grotesque({ subsets: ['latin', 'latin-ext'], weight: '800' });

/** Letters that fit on one line at full size. Longer names get smaller. */
const FITS = 9;

/**
 * The headline. Someone signed in is greeted by name in its place.
 * Both are two lines and a short one, so nothing moves when the name appears.
 */
export default function Greeting({ where }: { where: string }) {
  const { user } = useAuth();
  const [first = '', second = ''] = (user?.name ?? '').trim().split(/\s+/);
  const name = /^dr\.?$/i.test(first) ? `${first} ${second}`.trim() : first;
  return (
    <>
      {/* Warm like the lit sign, with a soft dark edge so it holds over the sky. */}
      <h1
        key={name}
        className={`${display.className} ${name ? 'rise' : ''} text-[clamp(46px,14.8vw,84px)] leading-[1.04] tracking-[-0.03em] text-[#ffe9bd] [text-shadow:0_2px_24px_rgb(12_20_45/0.45)] lg:text-[clamp(64px,6.3vw,104px)]`}
      >
        {name ? 'Hi,' : 'Expert care'}{' '}
        <span className="block whitespace-nowrap pt-[0.14em]">
          {name ? <span style={{ fontSize: `${Math.max(0.4, Math.min(1.15, FITS / name.length))}em`, lineHeight: 0 }}>{name}</span> : 'near you'}
        </span>
      </h1>
      <p className="mt-7 text-xl lg:mt-9 font-medium leading-7 lg:text-2xl lg:leading-8">{name ? 'Expert care near you' : where}</p>
    </>
  );
}
