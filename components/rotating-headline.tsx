'use client';

import React, { useState, useEffect } from 'react';

const PHRASES = [
  'Direct with Doctor',
  'In Hindi & English',
  'On Google Meet',
  'Without The Wait',
  'Booked in Seconds',
  'With Maya AI Triage',
];

export default function RotatingHeroHeadline() {
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const interval = setInterval(() => {
      setVisible(false);
      setTimeout(() => {
        setIndex((prev) => (prev + 1) % PHRASES.length);
        setVisible(true);
      }, 180);
    }, 2500);

    return () => clearInterval(interval);
  }, []);

  return (
    <div className="w-full mx-auto flex flex-col justify-center items-center select-none mb-6">
      {/* Strictly locked layout: Line 1 + Line 2 with fixed height and width to prevent ANY layout shift */}
      <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight text-[#0f172a] leading-none text-center">
        <span className="block mb-2">Clinical Care,</span>
        <div className="h-[48px] sm:h-[60px] flex items-center justify-center overflow-hidden">
          <span
            className={`block text-[#2563eb] font-black transition-all duration-250 transform whitespace-nowrap ${
              visible ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 -translate-y-2 scale-98'
            }`}
          >
            {PHRASES[index]}
          </span>
        </div>
      </h1>
    </div>
  );
}
