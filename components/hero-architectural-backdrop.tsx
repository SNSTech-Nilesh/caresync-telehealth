'use client';

import React from 'react';

/**
 * Authentic Neoclassical Halftone & Stipple Engraving Backdrop
 * Directly inspired by 18th-century architectural copperplate etchings (Piranesi / Durand)
 * as seen in modern elite tech aesthetics (Linear, TestZeus, Perplexity).
 */
export default function HeroArchitecturalBackdrop() {
  return (
    <div
      className="absolute inset-0 pointer-events-none overflow-hidden select-none bg-[#fafafa]"
      aria-hidden="true"
    >
      {/* Subtle off-white architectural ground tone */}
      <div className="absolute inset-0 bg-gradient-to-b from-[#f8fafc] via-[#f1f5f9]/60 to-[#ffffff]" />

      {/* Atmospheric Soft Blue Top Spotlight */}
      <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-[800px] h-[360px] bg-[radial-gradient(ellipse_at_center,rgba(37,99,235,0.07),rgba(255,255,255,0))] blur-3xl" />

      {/* 1. GLOBAL STIPPLE / HALFTONE DOT MATRIX PATTERN */}
      <svg className="absolute inset-0 w-full h-full opacity-60">
        <defs>
          <pattern
            id="hero-halftone-grid"
            x="0"
            y="0"
            width="24"
            height="24"
            patternUnits="userSpaceOnUse"
          >
            {/* Fine secondary stipple dot */}
            <circle cx="4" cy="4" r="0.9" fill="#64748b" opacity="0.35" />
            <circle cx="16" cy="4" r="0.75" fill="#64748b" opacity="0.25" />
            <circle cx="4" cy="16" r="0.75" fill="#64748b" opacity="0.25" />
            {/* Primary halftone anchor dot */}
            <circle cx="16" cy="16" r="1.35" fill="#334155" opacity="0.5" />
          </pattern>

          {/* Smooth fade-out towards bottom and center */}
          <linearGradient id="halftone-mask-grad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fff" stopOpacity="0.95" />
            <stop offset="70%" stopColor="#fff" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#fff" stopOpacity="0.3" />
          </linearGradient>
          <mask id="halftone-global-mask">
            <rect width="100%" height="100%" fill="url(#halftone-mask-grad)" />
          </mask>
        </defs>

        <rect width="100%" height="100%" fill="url(#hero-halftone-grid)" mask="url(#halftone-global-mask)" />
      </svg>

      {/* 2. NEOCLASSICAL TEMPLE ENGRAVING (Prominent Right-to-Center Facade) */}
      <svg
        className="absolute right-[-40px] sm:right-0 top-0 h-full w-[95vw] sm:w-[80vw] max-w-[1200px] opacity-75 transition-opacity duration-300"
        viewBox="0 0 1000 700"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        preserveAspectRatio="xMaxYMid meet"
        style={{
          maskImage: 'linear-gradient(to left, rgba(0,0,0,1) 45%, rgba(0,0,0,0.4) 75%, rgba(0,0,0,0) 100%)',
          WebkitMaskImage: 'linear-gradient(to left, rgba(0,0,0,1) 45%, rgba(0,0,0,0.4) 75%, rgba(0,0,0,0) 100%)',
        }}
      >
        <defs>
          {/* Stipple fill for pediment tympanum */}
          <pattern id="stipple-hatch" width="8" height="8" patternUnits="userSpaceOnUse">
            <line x1="0" y1="8" x2="8" y2="0" stroke="#334155" strokeWidth="0.8" strokeDasharray="1 2" opacity="0.6" />
          </pattern>
        </defs>

        <g stroke="#1e293b" strokeLinecap="round">
          {/* Triangular Pediment / Gable */}
          <polygon
            points="380,120 750,15 1120,120"
            fill="url(#stipple-hatch)"
            stroke="#1e293b"
            strokeWidth="2.2"
          />
          <polygon
            points="410,126 750,32 1090,126"
            fill="none"
            stroke="#334155"
            strokeWidth="1.2"
            strokeDasharray="2 3"
          />
          <polygon
            points="430,132 750,45 1070,132"
            fill="none"
            stroke="#475569"
            strokeWidth="0.9"
            strokeDasharray="1 3"
          />

          {/* Pediment Acroterion ornament at summit */}
          <circle cx="750" cy="12" r="5" fill="#334155" />
          <path d="M745 12 Q750 0 755 12" stroke="#1e293b" strokeWidth="1.5" fill="none" />

          {/* Entablature & Frieze horizontal beams */}
          <line x1="360" y1="120" x2="1140" y2="120" stroke="#0f172a" strokeWidth="3" />
          <line x1="360" y1="134" x2="1140" y2="134" stroke="#334155" strokeWidth="1.5" strokeDasharray="3 2" />
          <line x1="360" y1="146" x2="1140" y2="146" stroke="#475569" strokeWidth="1.2" />
          <line x1="360" y1="168" x2="1140" y2="168" stroke="#0f172a" strokeWidth="3.2" />

          {/* Dentils row (fine architectural teeth) */}
          {Array.from({ length: 42 }).map((_, i) => (
            <rect
              key={`dentil-${i}`}
              x={375 + i * 18}
              y="136"
              width="9"
              height="8"
              fill="#334155"
              opacity="0.6"
            />
          ))}

          {/* Metopes & Triglyphs detail */}
          {[410, 480, 550, 620, 690, 760, 830, 900, 970, 1040].map((x, i) => (
            <g key={`trig-${i}`}>
              <line x1={x} y1="147" x2={x} y2="168" stroke="#1e293b" strokeWidth="2" />
              <line x1={x + 5} y1="147" x2={x + 5} y2="168" stroke="#1e293b" strokeWidth="1.8" />
              <line x1={x + 10} y1="147" x2={x + 10} y2="168" stroke="#1e293b" strokeWidth="2" />
              {/* Stippled dot inside metope space */}
              <circle cx={x + 24} cy="157" r="2" fill="#475569" opacity="0.5" />
            </g>
          ))}

          {/* 5 Prominent Monumental Classical Columns */}
          {[
            { x: 440, w: 54 },
            { x: 570, w: 54 },
            { x: 700, w: 54 },
            { x: 830, w: 54 },
            { x: 960, w: 54 },
          ].map((col, idx) => (
            <g key={`col-${idx}`}>
              {/* Capital (Abacus & Echinus) */}
              <rect
                x={col.x - 10}
                y="168"
                width={col.w + 20}
                height="12"
                fill="#f1f5f9"
                stroke="#0f172a"
                strokeWidth="2"
              />
              {/* Ionic Volute Scrolls */}
              <circle cx={col.x - 6} cy="188" r="8" stroke="#1e293b" strokeWidth="1.8" />
              <circle cx={col.x - 6} cy="188" r="3.5" stroke="#334155" strokeWidth="1.2" />
              <circle cx={col.x + col.w + 6} cy="188" r="8" stroke="#1e293b" strokeWidth="1.8" />
              <circle cx={col.x + col.w + 6} cy="188" r="3.5" stroke="#334155" strokeWidth="1.2" />
              <line x1={col.x - 6} y1="180" x2={col.x + col.w + 6} y2="180" stroke="#1e293b" strokeWidth="1.5" />

              {/* Column Flutes (vertical stippled engraving lines) */}
              {/* Outer boundary lines */}
              <line x1={col.x} y1="196" x2={col.x} y2="620" stroke="#0f172a" strokeWidth="2.4" />
              <line x1={col.x + col.w} y1="196" x2={col.x + col.w} y2="620" stroke="#0f172a" strokeWidth="2.4" />

              {/* Internal Fluting with authentic variable stipple rhythm */}
              <line x1={col.x + 8} y1="196" x2={col.x + 8} y2="620" stroke="#334155" strokeWidth="1.4" strokeDasharray="3 3" />
              <line x1={col.x + 16} y1="196" x2={col.x + 16} y2="620" stroke="#1e293b" strokeWidth="1.6" />
              <line x1={col.x + 24} y1="196" x2={col.x + 24} y2="620" stroke="#475569" strokeWidth="1.2" strokeDasharray="1 2" />
              <line x1={col.x + 32} y1="196" x2={col.x + 32} y2="620" stroke="#334155" strokeWidth="1.4" strokeDasharray="4 2" />
              <line x1={col.x + 40} y1="196" x2={col.x + 40} y2="620" stroke="#1e293b" strokeWidth="1.6" />
              <line x1={col.x + 46} y1="196" x2={col.x + 46} y2="620" stroke="#334155" strokeWidth="1.4" strokeDasharray="2 3" />

              {/* Dither stipple shading between flutes */}
              {Array.from({ length: 18 }).map((_, dotIdx) => (
                <circle
                  key={`dot-${idx}-${dotIdx}`}
                  cx={col.x + 27}
                  cy={210 + dotIdx * 22}
                  r="1.2"
                  fill="#334155"
                  opacity="0.55"
                />
              ))}

              {/* Base torus plinth */}
              <rect x={col.x - 8} y="620" width={col.w + 16} height="12" fill="#f8fafc" stroke="#1e293b" strokeWidth="2" />
              <rect x={col.x - 12} y="632" width={col.w + 24} height="12" fill="#f1f5f9" stroke="#0f172a" strokeWidth="2.4" />
            </g>
          ))}

          {/* Stylobate / Crepidoma Steps (Monumental base) */}
          <line x1="320" y1="644" x2="1180" y2="644" stroke="#0f172a" strokeWidth="3.2" />
          <line x1="280" y1="660" x2="1200" y2="660" stroke="#1e293b" strokeWidth="3" />
          <line x1="240" y1="676" x2="1220" y2="676" stroke="#0f172a" strokeWidth="3.5" />
          <line x1="200" y1="692" x2="1240" y2="692" stroke="#334155" strokeWidth="2.5" strokeDasharray="3 3" />

          {/* Hatching under steps */}
          {Array.from({ length: 48 }).map((_, stepI) => (
            <line
              key={`stephatch-${stepI}`}
              x1={260 + stepI * 19}
              y1="646"
              x2={250 + stepI * 19}
              y2="676"
              stroke="#475569"
              strokeWidth="1"
              strokeDasharray="2 4"
              opacity="0.5"
            />
          ))}

          {/* Dithered hatching inside the pediment tympanum */}
          {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20].map((i) => (
            <line
              key={`tympanum-${i}`}
              x1={420 + i * 32}
              y1="126"
              x2={750}
              y2="38"
              stroke="#334155"
              strokeWidth="1.2"
              strokeDasharray="2 4"
              opacity="0.65"
            />
          ))}
        </g>
      </svg>
    </div>
  );
}
