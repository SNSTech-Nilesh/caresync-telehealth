'use client';

import React from 'react';

/**
 * Authentic Clinical Telehealth & Medical Practice Backdrop
 * - Warm, soothing medical atmospheric aura with deep slate, cyan & sage mist
 * - Precision medical millimeter grid
 * - Smooth sinus rhythm ECG heartbeat line with green vital ball running along the waveform
 */
export default function ClinicalHeroBackdrop() {
  const ecgPath =
    'M 0 70 L 120 70 Q 135 62, 145 70 L 165 70 L 172 75 L 182 18 L 194 105 L 202 70 L 225 70 Q 245 55, 260 70 L 420 70 Q 435 62, 445 70 L 465 70 L 472 75 L 482 18 L 494 105 L 502 70 L 525 70 Q 545 55, 560 70 L 720 70 Q 735 62, 745 70 L 765 70 L 772 75 L 782 18 L 794 105 L 802 70 L 825 70 Q 845 55, 860 70 L 1020 70 Q 1035 62, 1045 70 L 1065 70 L 1072 75 L 1082 18 L 1094 105 L 1102 70 L 1125 70 Q 1145 55, 1160 70 L 1440 70';

  return (
    <div
      className="absolute inset-0 pointer-events-none overflow-hidden select-none bg-gradient-to-b from-[#e2ebf5] via-[#e9f0f7] via-[#e5eff8] to-[#edf3f8]"
      aria-hidden="true"
    >
      {/* 1. Organic Living Glass Fluid Mesh Auras (Apple Health / Oura) */}
      {/* Floating Orb 1: Radiant Cerulean Healthcare Glow */}
      <div className="absolute -top-32 left-1/4 w-[850px] h-[580px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(56,189,248,0.30),rgba(37,99,235,0.16),transparent_70%)] blur-3xl animate-float-orb-1" />

      {/* Floating Orb 2: Restorative Mint / Sage Wellness Aura */}
      <div className="absolute top-10 -right-20 w-[720px] h-[540px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(52,211,153,0.26),rgba(16,185,129,0.14),transparent_65%)] blur-3xl animate-float-orb-2" />

      {/* Floating Orb 3: Calming Periwinkle Vitality Glow */}
      <div className="absolute bottom-10 -left-16 w-[640px] h-[500px] rounded-full bg-[radial-gradient(ellipse_at_center,rgba(129,140,248,0.24),rgba(99,102,241,0.12),transparent_65%)] blur-3xl animate-float-orb-3" />

      {/* 2. Precision Clinical Vitals Millimeter Grid */}
      <svg className="absolute inset-0 w-full h-full opacity-45">
        <defs>
          <pattern
            id="clinical-fine-grid"
            width="20"
            height="20"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 20 0 L 0 0 0 20"
              fill="none"
              stroke="#cbd5e1"
              strokeWidth="0.5"
              strokeDasharray="1 3"
            />
          </pattern>

          <pattern
            id="clinical-major-grid"
            width="100"
            height="100"
            patternUnits="userSpaceOnUse"
          >
            <rect width="100" height="100" fill="url(#clinical-fine-grid)" />
            <path
              d="M 100 0 L 0 0 0 100"
              fill="none"
              stroke="#94a3b8"
              strokeWidth="0.75"
            />
            {/* Precision Crosshair (+) at intersection */}
            <path
              d="M -3 0 L 3 0 M 0 -3 L 0 3"
              stroke="#64748b"
              strokeWidth="1.2"
            />
          </pattern>

          {/* Smooth vertical mask fading towards the center and bottom */}
          <linearGradient id="clinical-grid-mask" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fff" stopOpacity="0.8" />
            <stop offset="60%" stopColor="#fff" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#fff" stopOpacity="0.1" />
          </linearGradient>
          <mask id="grid-fade">
            <rect width="100%" height="100%" fill="url(#clinical-grid-mask)" />
          </mask>
        </defs>

        <rect width="100%" height="100%" fill="url(#clinical-major-grid)" mask="url(#grid-fade)" />
      </svg>

      {/* 3. Electrocardiogram (ECG) with Green Vital Pulse Ball Running Along the Heartbeat */}
      <svg
        className="absolute left-0 bottom-6 sm:bottom-10 w-full h-32 sm:h-36 opacity-75"
        viewBox="0 0 1440 140"
        fill="none"
        preserveAspectRatio="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <linearGradient id="ecg-line-grad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.1" />
            <stop offset="20%" stopColor="#10b981" stopOpacity="0.45" />
            <stop offset="50%" stopColor="#059669" stopOpacity="0.85" />
            <stop offset="80%" stopColor="#10b981" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.1" />
          </linearGradient>

          {/* Luminous Glow Filter for Green Heartbeat Ball */}
          <filter id="vital-pulse-glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* Sinus Rhythm ECG Pulse Waveform Trace */}
        <path
          d={ecgPath}
          stroke="url(#ecg-line-grad)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* THE GREEN VITAL PULSE BALL - Travels smoothly through the heartbeat waveform */}
        <g filter="url(#vital-pulse-glow)">
          {/* Outer glowing halo */}
          <circle r="7" fill="#10b981" opacity="0.45">
            <animateMotion path={ecgPath} dur="6.5s" repeatCount="indefinite" />
          </circle>

          {/* Primary Emerald Green Ball */}
          <circle r="4.5" fill="#10b981">
            <animateMotion path={ecgPath} dur="6.5s" repeatCount="indefinite" />
          </circle>

          {/* Crisp Specular White Core for High-Tech Medical Telemetry Look */}
          <circle r="2" fill="#ffffff">
            <animateMotion path={ecgPath} dur="6.5s" repeatCount="indefinite" />
          </circle>
        </g>
      </svg>
    </div>
  );
}
