'use client';

import React, { useEffect, useState, useRef } from 'react';

interface AnimatedCounterProps {
  value: number;
  durationMs?: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  className?: string;
}

export default function AnimatedCounter({
  value,
  durationMs = 1200,
  decimals = 0,
  prefix = '',
  suffix = '',
  className = '',
}: AnimatedCounterProps) {
  const [currentValue, setCurrentValue] = useState(0);
  const containerRef = useRef<HTMLSpanElement>(null);
  const hasAnimatedRef = useRef(false);

  useEffect(() => {
    // Check if element is in viewport or trigger on mount
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && !hasAnimatedRef.current) {
            hasAnimatedRef.current = true;
            animate();
          }
        });
      },
      { threshold: 0.1 }
    );

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    const animate = () => {
      const startTime = performance.now();
      const startVal = 0;
      const endVal = value;

      const easeExpo = (t: number): number => {
        return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      };

      const step = (now: number) => {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / durationMs, 1);
        const eased = easeExpo(progress);
        const val = startVal + (endVal - startVal) * eased;

        setCurrentValue(val);

        if (progress < 1) {
          requestAnimationFrame(step);
        } else {
          setCurrentValue(endVal);
        }
      };

      requestAnimationFrame(step);
    };

    return () => {
      observer.disconnect();
    };
  }, [value, durationMs]);

  const formatted =
    decimals > 0
      ? currentValue.toFixed(decimals)
      : Math.floor(currentValue).toLocaleString('en-US');

  return (
    <span ref={containerRef} className={`tabular-nums font-variant-numeric ${className}`}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}
