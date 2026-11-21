---
version: 1.0.0
name: CareSync-Telehealth-Design-System
description: >
  CareSync Telehealth design system synthesized from Cal.com (awesome-design-md/design-md/cal),
  Linear (awesome-design-md/design-md/linear.app), anti-slop art direction (taste-skill),
  and Vercel Web Interface Guidelines.

colors:
  primary: "#111111"
  primary-hover: "#242424"
  primary-active: "#000000"
  primary-disabled: "#e5e7eb"
  ink: "#111111"
  body: "#374151"
  muted: "#6b7280"
  muted-soft: "#898989"
  hairline: "#e5e7eb"
  hairline-soft: "#f3f4f6"
  canvas: "#ffffff"
  surface-soft: "#f8f9fa"
  surface-card: "#f5f5f5"
  surface-strong: "#e5e7eb"
  surface-dark: "#101010"
  surface-dark-elevated: "#18181b"
  on-primary: "#ffffff"
  on-dark: "#ffffff"
  on-dark-soft: "#a1a1aa"
  brand-accent: "#0284c7"
  brand-accent-soft: "#f0f9ff"
  success: "#10b981"
  success-soft: "#ecfdf5"
  warning: "#f59e0b"
  warning-soft: "#fffbeb"
  error: "#ef4444"
  error-soft: "#fef2f2"
  badge-emerald: "#059669"
  badge-sky: "#0284c7"
  badge-purple: "#7c3aed"

typography:
  display-xl:
    fontSize: 56px
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: -0.035em
  display-lg:
    fontSize: 40px
    fontWeight: 700
    lineHeight: 1.12
    letterSpacing: -0.03em
  display-md:
    fontSize: 32px
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: -0.025em
  display-sm:
    fontSize: 24px
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: -0.02em
  title-lg:
    fontSize: 20px
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: -0.015em
  title-md:
    fontSize: 16px
    fontWeight: 600
    lineHeight: 1.4
    letterSpacing: -0.01em
  body-md:
    fontSize: 15px
    fontWeight: 400
    lineHeight: 1.55
  body-sm:
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.5
  caption:
    fontSize: 12px
    fontWeight: 500
    lineHeight: 1.4
  button:
    fontSize: 14px
    fontWeight: 600
    lineHeight: 1
  mono:
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.5

rounded:
  xs: 4px
  sm: 6px
  md: 8px
  lg: 12px
  xl: 16px
  pill: 9999px
  full: 9999px

spacing:
  xxs: 4px
  xs: 8px
  sm: 12px
  md: 16px
  lg: 24px
  xl: 32px
  xxl: 48px
  section: 80px

rules:
  - No generic AI slop: no purple/cyan gradient cards, no three-line centered headline cliches.
  - Buttons are solid black (#111111) with white text and 8px corners (rounded-lg).
  - Slots follow the Cal.com matrix pattern: selectable pills, selected = solid dark ink (#111111), unavailable = strike-through and light tone.
  - Footer is deep solid dark (#101010) with muted light gray text (#a1a1aa).
  - Web accessibility compliance: visible focus rings, aria-labels for icon buttons, semantic buttons and links, tabular numbers.
---
