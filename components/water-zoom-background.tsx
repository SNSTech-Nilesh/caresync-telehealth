'use client';

import React from 'react';
import ClinicalHeroBackdrop from '@/components/clinical-hero-backdrop';

interface WaterZoomBackgroundProps {
  id?: string;
  className?: string;
  children?: React.ReactNode;
}

/**
 * Modern Clinical Hero Wrapper
 * Clean, serene clinical backdrop without gimmicky zoom lens or water distortion.
 */
export default function WaterZoomBackground({
  id,
  className = '',
  children,
}: WaterZoomBackgroundProps) {
  return (
    <div id={id} className={`relative isolate overflow-hidden ${className}`}>
      {/* Pristine Clinical Telehealth & Vitals Background */}
      <div className="absolute inset-0 pointer-events-none z-0" aria-hidden="true">
        <ClinicalHeroBackdrop />
      </div>

      {/* Hero Content Wrapper */}
      <div className="relative z-10 w-full min-h-[calc(100vh-64px)] flex flex-col justify-between">
        {children}
      </div>
    </div>
  );
}
