'use client';

import { useEffect, useRef, useState } from 'react';
import type { Street } from './street';

/** The moving street behind the headline. The 3D code loads after the page, and stops whenever nobody can see it. */
export default function ClinicStreet({ name, detail }: { name: string; detail: string }) {
  const host = useRef<HTMLDivElement>(null);
  const street = useRef<Street | null>(null);
  const inView = useRef(true);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');

  useEffect(() => {
    const el = host.current!;
    let gone = false;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (calm) {
      // Skip the heavy 3D WebGL scene (EffectComposer + bloom + shadows) when reduced motion is requested,
      // and show the static signboard instead so low-power devices and headless browsers stay responsive.
      queueMicrotask(() => {
        if (!gone) setState('failed');
      });
      return () => {
        gone = true;
      };
    }
    const sync = () => {
      if (inView.current && !document.hidden) street.current?.play();
      else street.current?.pause();
    };

    const size = new ResizeObserver(() => street.current?.resize(el.clientWidth, el.clientHeight));
    const seen = new IntersectionObserver(([e]) => {
      inView.current = e.isIntersecting;
      sync();
    });
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') street.current?.point((e.clientX / window.innerWidth) * 2 - 1, 1 - (e.clientY / window.innerHeight) * 2);
    };

    import('./street')
      .then(({ createStreet }) => createStreet(el, { name, detail, font: getComputedStyle(document.body).fontFamily }))
      .then((s) => {
        if (gone) return s.dispose();
        street.current = s;
        s.resize(el.clientWidth, el.clientHeight);
        setState('ready');
        size.observe(el);
        seen.observe(el);
        document.addEventListener('visibilitychange', sync);
        window.addEventListener('pointermove', move, { passive: true });
        sync();
      })
      .catch((e) => {
        console.error('The clinic street could not be drawn', e);
        if (!gone) setState('failed');
      });

    return () => {
      gone = true;
      size.disconnect();
      seen.disconnect();
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('pointermove', move);
      street.current?.dispose();
      street.current = null;
    };
  }, [name, detail]);

  return (
    <>
      <div ref={host} aria-hidden="true" className={`absolute inset-0 transition-opacity duration-1000 ${state === 'ready' ? 'opacity-100' : 'opacity-0'}`} />
      {state === 'failed' ? (
        <div className="signboard absolute inset-x-6 bottom-16 rounded-[14px] p-2 text-center text-white lg:left-auto lg:right-[6%] lg:w-[40%]">
          <div className="rounded-lg border-2 border-white/80 px-6 py-8">
            <p className="text-[32px] font-semibold leading-tight">{name}</p>
            <p className="mt-2">{detail}</p>
          </div>
        </div>
      ) : null}
    </>
  );
}
