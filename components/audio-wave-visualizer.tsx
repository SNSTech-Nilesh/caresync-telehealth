'use client';

import React from 'react';

interface AudioWaveVisualizerProps {
  active?: boolean;
  barCount?: number;
  color?: string;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

export default function AudioWaveVisualizer({
  active = false,
  barCount = 7,
  color = 'bg-emerald-500',
  className = '',
  size = 'md',
}: AudioWaveVisualizerProps) {
  // Height classes depending on size
  const heightClasses = {
    sm: 'h-4',
    md: 'h-6',
    lg: 'h-8',
  };

  const barWidthClasses = {
    sm: 'w-[2px]',
    md: 'w-[3px]',
    lg: 'w-[4px]',
  };

  const bars = Array.from({ length: barCount }, (_, i) => i);

  return (
    <div
      className={`inline-flex items-center gap-[3px] ${heightClasses[size]} ${className}`}
      aria-hidden="true"
    >
      {bars.map((barIndex) => {
        // Pseudo-random varying durations and max-heights for realistic organic speech frequency
        const delays = ['0ms', '140ms', '280ms', '90ms', '220ms', '50ms', '180ms'];
        const delay = delays[barIndex % delays.length];

        return (
          <span
            key={barIndex}
            className={`inline-block rounded-full transition-all duration-200 ${barWidthClasses[size]} ${
              active ? `${color} animate-audio-wave` : 'bg-[#cbd5e1] h-1.5'
            }`}
            style={
              active
                ? {
                    animationDelay: delay,
                  }
                : undefined
            }
          />
        );
      })}
    </div>
  );
}
